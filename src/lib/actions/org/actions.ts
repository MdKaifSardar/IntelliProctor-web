"use server";

import { adminDb } from "@/lib/db/db";
import { getCurrentUser } from "@/lib/activity/auth";
import { requireAdmin, requireRole, verifyOrgMembership, type OrgRole } from "@/lib/activity/org";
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
  activeJobs: number;
  totalCandidates: number;
  completedInterviews: number;
  pendingReviews: number;
  currentUserRole: string;
}

export async function getOrganization(
  orgId: string,
): Promise<ActionResult<OrgData>> {
  try {
    const { uid, role } = await requireRole(orgId, [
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

    // Query active jobs for this user
    let jobsQuery = adminDb
      .collection(`organizations/${orgId}/jobs`)
      .where("status", "==", "ACTIVE");

    if (role === "HIRING_MANAGER") {
      jobsQuery = jobsQuery.where("assigned_managers", "array-contains", uid);
    }

    const jobsSnap = await jobsQuery.count().get();

    // Query all allowed jobs to iterate over their sessions
    let allJobsQuery: FirebaseFirestore.Query = adminDb.collection(
      `organizations/${orgId}/jobs`,
    );

    if (role === "HIRING_MANAGER") {
      allJobsQuery = allJobsQuery.where(
        "assigned_managers",
        "array-contains",
        uid,
      );
    }

    const allJobsSnap = await allJobsQuery.select().get();

    let totalCandidates = 0;
    let completedInterviews = 0;
    let pendingReviews = 0;

    await Promise.all(
      allJobsSnap.docs.map(async (jobDoc) => {
        // Fast fetch of interviews to get session paths
        const jobInterviewsSnap = await adminDb
          .collection(`organizations/${orgId}/jobs/${jobDoc.id}/interviews`)
          .select()
          .get();

        await Promise.all(
          jobInterviewsSnap.docs.map(async (intDoc) => {
            const sessionsColl = adminDb.collection(
              `organizations/${orgId}/jobs/${jobDoc.id}/interviews/${intDoc.id}/sessions`,
            );

            // Total Candidates
            const candSnap = await sessionsColl.count().get();
            totalCandidates += candSnap.data().count;

            // Completed / Flagged Interviews
            const compSnap = await sessionsColl
              .where("status", "in", ["COMPLETED", "FLAGGED"])
              .count()
              .get();
            completedInterviews += compSnap.data().count;

            // Pending Reviews - Fetch and count in memory to correctly capture missing/undefined fields
            // This perfectly syncs the Stats card logic with the Action Required table logic
            const pendingSnap = await sessionsColl
              .where("status", "in", ["COMPLETED", "FLAGGED"])
              .select("hm_decision")
              .get();

            pendingSnap.docs.forEach((doc) => {
              const d = doc.data();
              if (!d.hm_decision || d.hm_decision === "PENDING") {
                pendingReviews++;
              }
            });
          }),
        );
      }),
    );

    return {
      success: true,
      data: {
        id: orgId,
        name: data.name,
        slug: data.slug,
        created_by: data.created_by,
        memberCount: membersSnap.data().count,
        activeJobs: jobsSnap.data().count,
        totalCandidates: totalCandidates,
        completedInterviews: completedInterviews,
        pendingReviews: pendingReviews,
        currentUserRole: role,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to get org";
    return { success: false, error: message };
  }
}

// ─── Get Action Required Sessions ───────────────────

export interface ActionRequiredSession {
  id: string;
  interviewId: string;
  jobId: string;
  candidateName: string;
  jobTitle: string;
  interviewTitle: string;
  riskScore: number | null;
  completedAt: string | null;
}

export async function getActionRequiredSessions(
  orgId: string,
): Promise<ActionResult<ActionRequiredSession[]>> {
  try {
    const { uid, role } = await requireRole(orgId, [
      "ORG_OWNER",
      "ORG_ADMIN",
      "HIRING_MANAGER",
    ]);

    // Query all allowed jobs to iterate over their sessions
    let allJobsQuery: FirebaseFirestore.Query = adminDb.collection(
      `organizations/${orgId}/jobs`,
    );

    if (role === "HIRING_MANAGER") {
      allJobsQuery = allJobsQuery.where(
        "assigned_managers",
        "array-contains",
        uid,
      );
    }

    const allJobsSnap = await allJobsQuery.select("title").get();
    let pendingSessions: ActionRequiredSession[] = [];

    await Promise.all(
      allJobsSnap.docs.map(async (jobDoc) => {
        const jobTitle = jobDoc.data().title;
        const jobInterviewsSnap = await adminDb
          .collection(`organizations/${orgId}/jobs/${jobDoc.id}/interviews`)
          .select("title")
          .get();

        await Promise.all(
          jobInterviewsSnap.docs.map(async (intDoc) => {
            const interviewTitle = intDoc.data().title;
            const sessionsColl = adminDb.collection(
              `organizations/${orgId}/jobs/${jobDoc.id}/interviews/${intDoc.id}/sessions`,
            );

            // Fetch COMPLETED/FLAGGED sessions
            const sessionsSnap = await sessionsColl
              .where("status", "in", ["COMPLETED", "FLAGGED"])
              .get();

            for (const doc of sessionsSnap.docs) {
              const data = doc.data();
              if (data.hm_decision === "PENDING" || !data.hm_decision) {
                pendingSessions.push({
                  id: doc.id,
                  jobId: jobDoc.id,
                  interviewId: intDoc.id,
                  candidateName: data.candidate_name || "Unknown Candidate",
                  jobTitle,
                  interviewTitle,
                  riskScore: data.risk_score ?? null,
                  completedAt:
                    data.completed_at?.toDate?.()?.toISOString?.() ?? null,
                });
              }
            }
          }),
        );
      }),
    );

    // Sort globally by completedAt desc
    pendingSessions.sort((a, b) => {
      if (!a.completedAt) return 1;
      if (!b.completedAt) return -1;
      return (
        new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()
      );
    });

    // Return the top 10 bounded array
    return { success: true, data: pendingSessions.slice(0, 10) };
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to fetch action required sessions";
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
// ─── Get Current User Role ──────────────────────────

export async function getCurrentUserRole(
  orgId: string,
): Promise<ActionResult<OrgRole>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };
    const role = await verifyOrgMembership(user.uid, orgId);
    if (!role) return { success: false, error: "Not a member" };
    return { success: true, data: role };
  } catch (err) {
    return { success: false, error: "Failed to get role" };
  }
}
