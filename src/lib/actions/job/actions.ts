"use server";

import { adminDb } from "@/lib/db/db";
import { requireAdmin, requireRole, type OrgRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── Create Job ─────────────────────────────────────

interface CreateJobInput {
  title: string;
  description?: string;
  department?: string;
  location?: string;
  remote?: boolean;
}

export async function createJob(
  orgId: string,
  input: CreateJobInput,
): Promise<ActionResult<{ jobId: string }>> {
  try {
    const { uid } = await requireAdmin(orgId);

    const jobRef = adminDb.collection(`organizations/${orgId}/jobs`).doc();
    await jobRef.set({
      title: input.title,
      description: input.description ?? "",
      department: input.department ?? "",
      location: input.location ?? "",
      remote: input.remote ?? false,
      status: "DRAFT",
      assigned_managers: [],
      created_by: uid,
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true, data: { jobId: jobRef.id } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create job";
    return { success: false, error: msg };
  }
}

// ─── List Jobs ──────────────────────────────────────

interface JobListItem {
  id: string;
  title: string;
  department: string;
  location: string;
  remote: boolean;
  status: string;
  assignedManagers: string[];
  interviewCount: number;
}

export async function listJobs(
  orgId: string,
): Promise<ActionResult<JobListItem[]>> {
  try {
    const { uid, role } = await requireRole(orgId, [
      "ORG_OWNER",
      "ORG_ADMIN",
      "HIRING_MANAGER",
    ]);

    let query = adminDb
      .collection(`organizations/${orgId}/jobs`)
      .select(
        "title",
        "department",
        "location",
        "remote",
        "status",
        "assigned_managers",
        "created_at"
      )
      .orderBy("created_at", "desc");

    const jobsSnap = await query.get();
    const jobs: JobListItem[] = [];

    for (const doc of jobsSnap.docs) {
      const data = doc.data();

      // Hiring managers only see assigned jobs
      if (role === "HIRING_MANAGER" && !data.assigned_managers?.includes(uid)) {
        continue;
      }

      // Count interviews under this job
      const interviewsSnap = await adminDb
        .collection(`organizations/${orgId}/jobs/${doc.id}/interviews`)
        .count()
        .get();

      jobs.push({
        id: doc.id,
        title: data.title,
        department: data.department ?? "",
        location: data.location ?? "",
        remote: data.remote ?? false,
        status: data.status,
        assignedManagers: data.assigned_managers ?? [],
        interviewCount: interviewsSnap.data().count,
      });
    }

    return { success: true, data: jobs };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to list jobs";
    return { success: false, error: msg };
  }
}

// ─── Get Job Detail ─────────────────────────────────

interface JobDetail extends JobListItem {
  description: string;
  createdBy: string;
}

export async function getJob(
  orgId: string,
  jobId: string,
): Promise<ActionResult<JobDetail>> {
  try {
    const { uid, role } = await requireRole(orgId, [
      "ORG_OWNER",
      "ORG_ADMIN",
      "HIRING_MANAGER",
    ]);

    const jobDoc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}`)
      .get();
    if (!jobDoc.exists) return { success: false, error: "Job not found" };

    const data = jobDoc.data()!;

    if (role === "HIRING_MANAGER" && !data.assigned_managers?.includes(uid)) {
      return { success: false, error: "Not assigned to this job" };
    }

    const interviewsSnap = await adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews`)
      .count()
      .get();

    return {
      success: true,
      data: {
        id: jobId,
        title: data.title,
        description: data.description ?? "",
        department: data.department ?? "",
        location: data.location ?? "",
        remote: data.remote ?? false,
        status: data.status,
        assignedManagers: data.assigned_managers ?? [],
        interviewCount: interviewsSnap.data().count,
        createdBy: data.created_by,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to get job";
    return { success: false, error: msg };
  }
}

// ─── Update Job Status ──────────────────────────────

export async function updateJobStatus(
  orgId: string,
  jobId: string,
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "CLOSED",
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    await adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).update({
      status,
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update status";
    return { success: false, error: msg };
  }
}

// ─── Assign / Unassign Manager ──────────────────────

export async function assignManager(
  orgId: string,
  jobId: string,
  managerUid: string,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    await adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).update({
      assigned_managers: FieldValue.arrayUnion(managerUid),
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to assign manager";
    return { success: false, error: msg };
  }
}

export async function unassignManager(
  orgId: string,
  jobId: string,
  managerUid: string,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    await adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).update({
      assigned_managers: FieldValue.arrayRemove(managerUid),
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to unassign";
    return { success: false, error: msg };
  }
}
