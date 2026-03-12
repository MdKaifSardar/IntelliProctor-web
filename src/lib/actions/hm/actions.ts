"use server";

import { adminDb } from "@/lib/db/db";
import { getCurrentUser } from "@/lib/activity/auth";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── List Assigned Jobs (HM) ────────────────────────

interface HMJob {
  id: string;
  orgId: string;
  orgName: string;
  title: string;
  department: string;
  status: string;
  interviewCount: number;
}

export async function listAssignedJobs(): Promise<ActionResult<HMJob[]>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const orgsSnap = await adminDb.collection("organizations").get();
    const jobs: HMJob[] = [];

    for (const orgDoc of orgsSnap.docs) {
      // Check if user is a hiring manager in this org
      const memberDoc = await adminDb
        .doc(`organizations/${orgDoc.id}/members/${user.uid}`)
        .get();

      if (!memberDoc.exists || memberDoc.data()?.role !== "HIRING_MANAGER")
        continue;

      const orgName = orgDoc.data().name ?? "";

      // Get jobs where this user is assigned
      const jobsSnap = await adminDb
        .collection(`organizations/${orgDoc.id}/jobs`)
        .where("assigned_managers", "array-contains", user.uid)
        .get();

      for (const jobDoc of jobsSnap.docs) {
        const data = jobDoc.data();
        const intCount = await adminDb
          .collection(`organizations/${orgDoc.id}/jobs/${jobDoc.id}/interviews`)
          .count()
          .get();

        jobs.push({
          id: jobDoc.id,
          orgId: orgDoc.id,
          orgName,
          title: data.title,
          department: data.department ?? "",
          status: data.status,
          interviewCount: intCount.data().count,
        });
      }
    }

    return { success: true, data: jobs };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to list assigned jobs";
    return { success: false, error: msg };
  }
}

// ─── Get Job Read-Only (HM) ────────────────────────

interface HMJobDetail {
  id: string;
  orgId: string;
  orgName: string;
  title: string;
  description: string;
  department: string;
  location: string;
  remote: boolean;
  status: string;
  interviews: {
    id: string;
    title: string;
    status: string;
    scheduledStart: string | null;
    candidateCount: number;
  }[];
}

export async function getAssignedJob(
  orgId: string,
  jobId: string,
): Promise<ActionResult<HMJobDetail>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const jobDoc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}`)
      .get();
    if (!jobDoc.exists) return { success: false, error: "Job not found" };

    const jobData = jobDoc.data()!;

    // Verify HM is assigned
    if (!jobData.assigned_managers?.includes(user.uid)) {
      return { success: false, error: "Not assigned to this job" };
    }

    const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
    const orgName = orgDoc.data()?.name ?? "";

    // Get interviews
    const intSnap = await adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews`)
      .orderBy("created_at", "desc")
      .get();

    const interviews = [];
    for (const intDoc of intSnap.docs) {
      const d = intDoc.data();
      const sessCount = await adminDb
        .collection(
          `organizations/${orgId}/jobs/${jobId}/interviews/${intDoc.id}/sessions`,
        )
        .count()
        .get();

      interviews.push({
        id: intDoc.id,
        title: d.title ?? "",
        status: d.status,
        scheduledStart: d.scheduled_start ?? null,
        candidateCount: sessCount.data().count,
      });
    }

    return {
      success: true,
      data: {
        id: jobId,
        orgId,
        orgName,
        title: jobData.title,
        description: jobData.description ?? "",
        department: jobData.department ?? "",
        location: jobData.location ?? "",
        remote: jobData.remote ?? false,
        status: jobData.status,
        interviews,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to get job detail";
    return { success: false, error: msg };
  }
}
