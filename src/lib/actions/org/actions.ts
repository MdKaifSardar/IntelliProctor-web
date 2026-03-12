"use server";

import { adminDb } from "@/lib/db/db";
import { getCurrentUser } from "@/lib/activity/auth";
import { requireAdmin, requireRole, type OrgRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── Create Organization ────────────────────────────

export async function createOrganization(
  name: string,
): Promise<ActionResult<{ orgId: string }>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    // Generate slug
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

    // Create org doc
    const orgRef = adminDb.collection("organizations").doc();
    await orgRef.set({
      name,
      slug,
      created_by: user.uid,
      created_at: FieldValue.serverTimestamp(),
    });

    // Add creator as ORG_OWNER in members subcollection
    await orgRef.collection("members").doc(user.uid).set({
      uid: user.uid,
      role: "ORG_OWNER",
      joined_at: FieldValue.serverTimestamp(),
    });

    // Add org ID to user's org_ids array
    await adminDb.doc(`users/${user.uid}`).update({
      org_ids: FieldValue.arrayUnion(orgRef.id),
    });

    return { success: true, data: { orgId: orgRef.id } };
  } catch (err) {
    console.error("createOrganization error:", err);
    return { success: false, error: "Failed to create organization" };
  }
}

// ─── Get Organization ───────────────────────────────

interface OrgData {
  id: string;
  name: string;
  slug: string;
  created_by: string;
  memberCount: number;
  currentUserRole: string;
}

export async function getOrganization(
  orgId: string,
): Promise<ActionResult<OrgData>> {
  try {
    const { role } = await requireRole(orgId, [
      "ORG_OWNER",
      "ORG_ADMIN",
      "HIRING_MANAGER",
    ]);

    const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
    if (!orgDoc.exists)
      return { success: false, error: "Organization not found" };

    const data = orgDoc.data()!;

    // Count members
    const membersSnap = await adminDb
      .collection(`organizations/${orgId}/members`)
      .count()
      .get();

    return {
      success: true,
      data: {
        id: orgId,
        name: data.name,
        slug: data.slug,
        created_by: data.created_by,
        memberCount: membersSnap.data().count,
        currentUserRole: role,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to get org";
    return { success: false, error: message };
  }
}

// ─── List Organization Members ──────────────────────

interface MemberData {
  uid: string;
  email: string;
  displayName: string;
  role: OrgRole;
}

export async function listOrgMembers(
  orgId: string,
): Promise<ActionResult<MemberData[]>> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const membersSnap = await adminDb
      .collection(`organizations/${orgId}/members`)
      .get();

    const members: MemberData[] = [];
    for (const memberDoc of membersSnap.docs) {
      const memberData = memberDoc.data();
      // Fetch user profile for display info
      const userDoc = await adminDb.doc(`users/${memberDoc.id}`).get();
      const userData = userDoc.data();

      members.push({
        uid: memberDoc.id,
        email: userData?.email ?? "",
        displayName: userData?.displayName ?? "",
        role: memberData.role as OrgRole,
      });
    }

    return { success: true, data: members };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to list members";
    return { success: false, error: message };
  }
}

// ─── Helper: Remove UID from all Job Assignments ───

/**
 * Remove a user's UID from `assigned_managers` in every job under the given org.
 * Uses batched writes (chunked at 499) for atomicity.
 */
async function removeUidFromAllJobAssignments(
  orgId: string,
  uid: string,
): Promise<void> {
  const jobsSnap = await adminDb
    .collection(`organizations/${orgId}/jobs`)
    .get();

  // Collect refs that actually contain the uid
  const refsToUpdate: FirebaseFirestore.DocumentReference[] = [];
  for (const jobDoc of jobsSnap.docs) {
    const managers: string[] = jobDoc.data().assigned_managers ?? [];
    if (managers.includes(uid)) {
      refsToUpdate.push(jobDoc.ref);
    }
  }

  if (refsToUpdate.length === 0) return;

  // Firestore batch limit is 500 ops — chunk at 499 to be safe
  const BATCH_LIMIT = 499;
  for (let i = 0; i < refsToUpdate.length; i += BATCH_LIMIT) {
    const chunk = refsToUpdate.slice(i, i + BATCH_LIMIT);
    const batch = adminDb.batch();
    for (const ref of chunk) {
      batch.update(ref, {
        assigned_managers: FieldValue.arrayRemove(uid),
        updated_at: FieldValue.serverTimestamp(),
      });
    }
    await batch.commit();
  }
}

// ─── Update Member Role ─────────────────────────────

export async function updateMemberRole(
  orgId: string,
  targetUid: string,
  newRole: OrgRole,
): Promise<ActionResult> {
  try {
    const { uid } = await requireAdmin(orgId);

    // Can't change own role
    if (uid === targetUid)
      return { success: false, error: "Cannot change your own role" };

    // Can't demote ORG_OWNER (only one owner allowed for now)
    const targetDoc = await adminDb
      .doc(`organizations/${orgId}/members/${targetUid}`)
      .get();
    if (!targetDoc.exists) return { success: false, error: "Member not found" };
    if (targetDoc.data()?.role === "ORG_OWNER")
      return { success: false, error: "Cannot change the owner's role" };

    const oldRole = targetDoc.data()?.role as OrgRole;

    await adminDb
      .doc(`organizations/${orgId}/members/${targetUid}`)
      .update({ role: newRole });

    // If promoted from HM to a higher role, remove from all job assignments
    if (oldRole === "HIRING_MANAGER" && newRole !== "HIRING_MANAGER") {
      await removeUidFromAllJobAssignments(orgId, targetUid);
    }

    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update role";
    return { success: false, error: message };
  }
}

// ─── Remove Member ──────────────────────────────────

export async function removeMember(
  orgId: string,
  targetUid: string,
): Promise<ActionResult> {
  try {
    const { uid } = await requireAdmin(orgId);

    if (uid === targetUid)
      return { success: false, error: "Cannot remove yourself" };

    const targetDoc = await adminDb
      .doc(`organizations/${orgId}/members/${targetUid}`)
      .get();
    if (!targetDoc.exists) return { success: false, error: "Member not found" };
    if (targetDoc.data()?.role === "ORG_OWNER")
      return { success: false, error: "Cannot remove the organization owner" };

    // Remove from members subcollection
    await adminDb.doc(`organizations/${orgId}/members/${targetUid}`).delete();

    // Remove org from user's org_ids
    await adminDb.doc(`users/${targetUid}`).update({
      org_ids: FieldValue.arrayRemove(orgId),
    });

    // Remove from all job assignments in this org
    await removeUidFromAllJobAssignments(orgId, targetUid);

    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to remove member";
    return { success: false, error: message };
  }
}
