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
      stage_ids: [],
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

const MAX_PIPELINE_STAGES = 20;

interface JobListItem {
  id: string;
  title: string;
  department: string;
  location: string;
  remote: boolean;
  status: string;
  assignedManagers: string[];
  interviewCount: number;
  stageIds: string[];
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
        "stage_ids",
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
        stageIds: data.stage_ids ?? [],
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

    const stageIds: string[] = data.stage_ids ?? [];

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
        stageIds,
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

// ─── Update Job Pipeline (reorder/add/remove) ───────

export async function updateJobPipeline(
  orgId: string,
  jobId: string,
  stageIds: string[],
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    // Guard: cap pipeline length
    if (stageIds.length > MAX_PIPELINE_STAGES) {
      return {
        success: false,
        error: `Pipeline cannot exceed ${MAX_PIPELINE_STAGES} stages`,
      };
    }

    // Deduplicate to prevent injected duplicates
    const deduped = [...new Set(stageIds)];

    // Validate: every ID must actually belong to this job's interviews
    if (deduped.length > 0) {
      // 1. Fetch Job and all Interviews for this job to check membership and status
      const [jobSnap, interviewsSnap] = await Promise.all([
        adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).get(),
        adminDb
          .collection(`organizations/${orgId}/jobs/${jobId}/interviews`)
          .select("status", "title")
          .get()
      ]);

      if (!jobSnap.exists) return { success: false, error: "Job not found" };
      const currentStageIds = new Set<string>(jobSnap.data()?.stage_ids ?? []);
      const validInterviewMap = new Map<string, { status: string; title: string }>();
      interviewsSnap.docs.forEach(d => {
        const data = d.data();
        validInterviewMap.set(d.id, { status: data.status, title: data.title });
      });

      // 2. Identify newly added stages and validate status
      const newlyAdded = deduped.filter(id => !currentStageIds.has(id));
      for (const id of newlyAdded) {
        const interview = validInterviewMap.get(id);
        if (!interview) {
          return { success: false, error: `Interview ${id} does not belong to this job.` };
        }
        
        if (interview.status !== "ACTIVE" && interview.status !== "SCHEDULED") {
          return { 
            success: false, 
            error: `Cannot add "${interview.title}" to the pipeline. Only Active or Scheduled interviews can be linked. Current status: ${interview.status.toLowerCase()}.` 
          };
        }
      }

      // 3. Ensure all deduped IDs are actually valid (even if not newly added)
      const foreign = deduped.filter((id) => !validInterviewMap.has(id));
      if (foreign.length > 0) {
        return {
          success: false,
          error: `Invalid stage IDs: ${foreign.join(", ")}`,
        };
      }
    }

    await adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).update({
      stage_ids: deduped,
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to update pipeline";
    return { success: false, error: msg };
  }
}

// ─── Remove Interview from Pipeline ─────────────────

export async function removeInterviewFromPipeline(
  orgId: string,
  jobId: string,
  interviewId: string,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    await adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).update({
      stage_ids: FieldValue.arrayRemove(interviewId),
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to remove from pipeline";
    return { success: false, error: msg };
  }
}

// ─── Delete Job ─────────────────────────────────────

export async function deleteJob(
  orgId: string,
  jobId: string,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    // 1. Cleanup all reverse lookup codes for all interviews in this job
    const codesSnap = await adminDb
      .collection("interview_codes")
      .where("job_id", "==", jobId)
      .get();

    if (!codesSnap.empty) {
      const batch = adminDb.batch();
      codesSnap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }

    // 2. Recursive delete (Job + Interviews + Sessions)
    const jobRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}`);
    await adminDb.recursiveDelete(jobRef);

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete job";
    return { success: false, error: msg };
  }
}
