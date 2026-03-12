"use server";

import { adminDb } from "@/lib/db/db";
import { requireAdmin } from "@/lib/activity/org";
import { getCurrentUser } from "@/lib/activity/auth";
import { FieldValue } from "firebase-admin/firestore";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── Create Invite (Notification-based) ───────────────

export async function createInvite(
  orgId: string,
  email: string,
  role: "ORG_ADMIN" | "HIRING_MANAGER",
): Promise<ActionResult<{ inviteId: string }>> {
  try {
    const { uid: adminUid } = await requireAdmin(orgId);

    // Look up user by email
    const usersSnap = await adminDb
      .collection("users")
      .where("email", "==", email)
      .limit(1)
      .get();

    const targetUser = usersSnap.empty ? null : usersSnap.docs[0];
    const targetUid = targetUser?.id ?? null;

    // Check if already a member (only if they have an account)
    if (targetUid) {
      const memberDoc = await adminDb
        .doc(`organizations/${orgId}/members/${targetUid}`)
        .get();
      if (memberDoc.exists) {
        return { success: false, error: "User is already a member" };
      }
    }

    // Check for existing pending invite
    const existingInvite = await adminDb
      .collection(`organizations/${orgId}/invites`)
      .where("email", "==", email)
      .where("status", "==", "PENDING")
      .get();

    if (!existingInvite.empty) {
      return {
        success: false,
        error: "A pending invite already exists for this email",
      };
    }

    // Get org name for notification
    const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
    const orgName = orgDoc.data()?.name ?? "Organization";

    // Create invite doc
    const inviteRef = adminDb
      .collection(`organizations/${orgId}/invites`)
      .doc();
    await inviteRef.set({
      id: inviteRef.id,
      email,
      role,
      target_uid: targetUid,
      status: "PENDING",
      created_by: adminUid,
      created_at: FieldValue.serverTimestamp(),
      expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    });

    return { success: true, data: { inviteId: `${orgId}_${inviteRef.id}` } };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create invite";
    return { success: false, error: message };
  }
}

// ─── Get Invite Summary (Public) ─────────────────────

export interface InviteSummary {
  inviteId: string;
  orgId: string;
  orgName: string;
  email: string;
  role: string;
}

export async function getInviteSummary(
  inviteIdRaw: string,
): Promise<ActionResult<InviteSummary>> {
  try {
    // inviteIdRaw is now expected to be "orgId_inviteId"
    const parts = inviteIdRaw.split("_");
    if (parts.length !== 2) {
      return { success: false, error: "Invalid invite link format." };
    }
    const [orgId, inviteId] = parts;

    const inviteRef = adminDb.doc(`organizations/${orgId}/invites/${inviteId}`);
    const inviteDoc = await inviteRef.get();

    if (!inviteDoc.exists) {
      return { success: false, error: "Invite not found or has expired." };
    }

    const inviteData = inviteDoc.data()!;

    if (inviteData.status !== "PENDING") {
      return { success: false, error: "This invite is no longer valid." };
    }

    // Check expiry
    const expiresAt =
      inviteData.expires_at?.toDate?.() ?? new Date(inviteData.expires_at);
    if (new Date() > expiresAt) {
      await inviteRef.update({ status: "EXPIRED" });
      return { success: false, error: "This invite has expired." };
    }

    const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
    const orgName = orgDoc.data()?.name ?? "Organization";

    return {
      success: true,
      data: {
        inviteId: inviteIdRaw,
        orgId,
        orgName,
        email: inviteData.email,
        role: inviteData.role,
      },
    };
  } catch (err) {
    console.error("Firebase Index Error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to fetch invite";
    return { success: false, error: message };
  }
}

// ─── Accept Invite ──────────────────────────────────

export async function acceptInvite(
  orgId: string,
  inviteIdRaw: string,
): Promise<ActionResult<{ orgName: string }>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const parts = inviteIdRaw.split("_");
    if (parts.length !== 2)
      return { success: false, error: "Invalid invite link." };
    const [pathOrgId, inviteId] = parts;

    // Ensure the orgId in the link matches what we decode
    if (pathOrgId !== orgId) {
      return {
        success: false,
        error: "Invite does not belong to this organization.",
      };
    }

    const inviteRef = adminDb.doc(`organizations/${orgId}/invites/${inviteId}`);
    const inviteDoc = await inviteRef.get();

    if (!inviteDoc.exists) {
      return { success: false, error: "Invite not found" };
    }

    const inviteData = inviteDoc.data()!;

    // Verify this invite belongs to the current user by exact email match
    if (
      !user.email ||
      user.email.toLowerCase() !== inviteData.email.toLowerCase()
    ) {
      return {
        success: false,
        error: "This invite was sent to a different email address",
      };
    }

    if (inviteData.status !== "PENDING") {
      return { success: false, error: "This invite is no longer pending" };
    }

    // Check expiry
    const expiresAt =
      inviteData.expires_at?.toDate?.() ?? new Date(inviteData.expires_at);
    if (new Date() > expiresAt) {
      await inviteRef.update({ status: "EXPIRED" });
      return { success: false, error: "This invite has expired" };
    }

    // Check if already a member
    const memberDoc = await adminDb
      .doc(`organizations/${orgId}/members/${user.uid}`)
      .get();
    if (memberDoc.exists) {
      return {
        success: false,
        error: "You are already a member of this organization",
      };
    }

    // Add as member
    await adminDb.doc(`organizations/${orgId}/members/${user.uid}`).set({
      uid: user.uid,
      role: inviteData.role,
      joined_at: FieldValue.serverTimestamp(),
      invited_by: inviteData.created_by,
    });

    // Add org to user's org_ids
    await adminDb.doc(`users/${user.uid}`).update({
      org_ids: FieldValue.arrayUnion(orgId),
    });

    // Mark invite as accepted
    await inviteRef.update({ status: "ACCEPTED" });

    // Get org name
    const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();

    return {
      success: true,
      data: { orgName: orgDoc.data()?.name ?? "Organization" },
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to accept invite";
    return { success: false, error: message };
  }
}

// ─── Decline Invite ─────────────────────────────────

export async function declineInvite(
  orgId: string,
  inviteIdRaw: string,
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const parts = inviteIdRaw.split("_");
    if (parts.length !== 2)
      return { success: false, error: "Invalid invite link." };
    const [pathOrgId, inviteId] = parts;

    if (pathOrgId !== orgId) {
      return { success: false, error: "Mismatch in orgId" };
    }

    const inviteRef = adminDb.doc(`organizations/${orgId}/invites/${inviteId}`);
    const inviteDoc = await inviteRef.get();

    if (!inviteDoc.exists) {
      return { success: false, error: "Invite not found" };
    }

    const inviteData = inviteDoc.data()!;

    if (
      !user.email ||
      user.email.toLowerCase() !== inviteData.email.toLowerCase()
    ) {
      return {
        success: false,
        error: "This invite was sent to a different email address",
      };
    }

    if (inviteData.status !== "PENDING") {
      return {
        success: false,
        error: "This invite is no longer pending",
      };
    }

    await inviteRef.update({ status: "DECLINED" });

    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to decline invite";
    return { success: false, error: message };
  }
}

// ─── List Pending Invites ───────────────────────────

interface InviteListItem {
  id: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
}

export async function listInvites(
  orgId: string,
): Promise<ActionResult<InviteListItem[]>> {
  try {
    await requireAdmin(orgId);

    const invitesSnap = await adminDb
      .collection(`organizations/${orgId}/invites`)
      .orderBy("created_at", "desc")
      .limit(50)
      .get();

    const invites: InviteListItem[] = invitesSnap.docs.map((doc) => {
      const data = doc.data();
      return {
        id: `${orgId}_${doc.id}`,
        email: data.email,
        role: data.role,
        status: data.status,
        createdAt: data.created_at?.toDate?.()?.toISOString?.() ?? "",
      };
    });

    return { success: true, data: invites };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to list invites";
    return { success: false, error: message };
  }
}

// ─── Revoke Invite ──────────────────────────────────

export async function revokeInvite(
  orgId: string,
  inviteIdRaw: string,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    const parts = inviteIdRaw.split("_");
    if (parts.length !== 2)
      return { success: false, error: "Invalid invite link." };
    const [, inviteId] = parts;

    const inviteRef = adminDb.doc(`organizations/${orgId}/invites/${inviteId}`);
    const inviteDoc = await inviteRef.get();
    if (!inviteDoc.exists) return { success: false, error: "Invite not found" };
    if (inviteDoc.data()?.status !== "PENDING")
      return { success: false, error: "Can only revoke pending invites" };

    await inviteRef.delete();
    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to revoke invite";
    return { success: false, error: message };
  }
}
