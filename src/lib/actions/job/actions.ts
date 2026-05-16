"use server";

import { adminDb } from "@/lib/db/db";
import { requireAdmin, requireRole, type OrgRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";
import { cache } from "react";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── Create Job ─────────────────────────────────────

interface CreateJobInput {
  title: string;
  description: string;
  seniority: string;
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
      description: input.description,
      seniority: input.seniority,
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
  seniority: string;
  status: string;
  assignedManagers: string[];
  interviewCount: number;
  stageIds: string[];
  createdAt: string | null;
}

export interface PaginatedJobs {
  items: JobListItem[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
}

export async function listJobs(
  orgId: string,
  page: number = 1,
  limit: number = 10,
  search: string = "",
  statusFilter: string = "ALL",
  sortField: string = "created_at",
  sortDirection: "asc" | "desc" = "desc",
): Promise<ActionResult<PaginatedJobs>> {
  try {
    const { uid, role } = await requireRole(orgId, [
      "ORG_OWNER",
      "ORG_ADMIN",
      "HIRING_MANAGER",
    ]);

    // 1. Fetch base metadata without heavy counts
    const query = adminDb
      .collection(`organizations/${orgId}/jobs`)
      .select(
        "title",
        "department",
        "location",
        "remote",
        "seniority",
        "status",
        "assigned_managers",
        "stage_ids",
        "created_at"
      )
      .orderBy("created_at", "desc");

    const jobsSnap = await query.get();
    let jobs: any[] = [];

    for (const doc of jobsSnap.docs) {
      const data = doc.data();

      // Enforce hiring manager roles instantly
      if (role === "HIRING_MANAGER" && !data.assigned_managers?.includes(uid)) {
        continue;
      }

      jobs.push({
        id: doc.id,
        title: data.title,
        department: data.department ?? "",
        location: data.location ?? "",
        remote: data.remote ?? false,
        seniority: data.seniority ?? "Not Specified",
        status: data.status,
        assignedManagers: data.assigned_managers ?? [],
        stageIds: data.stage_ids ?? [],
        createdAt: data.created_at?.toDate?.()?.toISOString?.() ?? null,
      });
    }

    // 2. Filter by Status
    if (statusFilter !== "ALL") {
      jobs = jobs.filter((j) => j.status === statusFilter);
    }

    // 3. Filter by Search (Case-insensitive across title, department, location)
    if (search.trim() !== "") {
      const q = search.toLowerCase().trim();
      jobs = jobs.filter(
        (j) =>
          j.title.toLowerCase().includes(q) ||
          j.department.toLowerCase().includes(q) ||
          j.location.toLowerCase().includes(q),
      );
    }

    // 4. Memory-Sorting the extracted structures efficiently
    jobs.sort((a, b) => {
      let valA: any = a[sortField];
      let valB: any = b[sortField];

      if (valA === null && valB !== null) return 1;
      if (valA !== null && valB === null) return -1;
      if (valA === null && valB === null) return 0;

      if (typeof valA === "string" && typeof valB === "string") {
        return sortDirection === "asc"
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      }

      if (valA < valB) return sortDirection === "asc" ? -1 : 1;
      if (valA > valB) return sortDirection === "asc" ? 1 : -1;
      return 0;
    });

    // 5. Paginate explicitly on the resulting subset BEFORE fetching DB counts
    const totalCount = jobs.length;
    const totalPages = Math.ceil(totalCount / limit);
    const validPage = Math.max(1, Math.min(page, totalPages || 1));
    const startIndex = (validPage - 1) * limit;
    const paginatedItems = jobs.slice(startIndex, startIndex + limit);

    // 6. Execute highly restricted, optimized `.count()` operations ONLY on payload data natively
    const finalItems: JobListItem[] = await Promise.all(
      paginatedItems.map(async (jobDoc) => {
        const interviewsSnap = await adminDb
          .collection(`organizations/${orgId}/jobs/${jobDoc.id}/interviews`)
          .count()
          .get();

        return {
          id: jobDoc.id,
          title: jobDoc.title,
          department: jobDoc.department,
          location: jobDoc.location,
          remote: jobDoc.remote,
          seniority: jobDoc.seniority,
          status: jobDoc.status,
          assignedManagers: jobDoc.assignedManagers,
          interviewCount: interviewsSnap.data().count,
          stageIds: jobDoc.stageIds,
          createdAt: jobDoc.created_at,
        };
      }),
    );

    return {
      success: true,
      data: {
        items: finalItems,
        totalCount,
        totalPages,
        currentPage: validPage,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to list jobs";
    return { success: false, error: msg };
  }
}

// ─── Get Job Detail ─────────────────────────────────

interface JobDetail extends JobListItem {
  description: string;
  seniority: string;
  createdBy: string;
}

export const getJob = cache(async (
  orgId: string,
  jobId: string,
): Promise<ActionResult<JobDetail>> => {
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
        seniority: data.seniority ?? "Not Specified",
        department: data.department ?? "",
        location: data.location ?? "",
        remote: data.remote ?? false,
        status: data.status,
        assignedManagers: data.assigned_managers ?? [],
        interviewCount: interviewsSnap.data().count,
        stageIds,
        createdBy: data.created_by,
        createdAt: data.created_at?.toDate?.()?.toISOString?.() ?? null,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to get job";
    return { success: false, error: msg };
  }
});

// ─── Update Job (Full) ──────────────────────────────

export async function updateJob(
  orgId: string,
  jobId: string,
  input: CreateJobInput,
): Promise<ActionResult<JobDetail>> {
  try {
    await requireAdmin(orgId);

    const jobRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}`);
    const updates = {
      title: input.title,
      description: input.description,
      seniority: input.seniority,
      department: input.department ?? "",
      location: input.location ?? "",
      remote: input.remote ?? false,
      updated_at: FieldValue.serverTimestamp(),
    };

    await jobRef.update(updates);

    // Return fresh data for reactive UI update
    const res = await getJob(orgId, jobId);
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update job";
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
