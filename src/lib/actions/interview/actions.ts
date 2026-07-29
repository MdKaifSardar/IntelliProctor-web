"use server";

import { adminDb } from "@/lib/db/db";
import { requireAdmin, requireRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";
import { cache } from "react";
import { revalidateTag } from "next/cache";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── Create Interview ───────────────────────────────

export interface BlueprintRule {
  groupId: string;
  count: number;
}

import { AIInterviewConfig } from "@/lib/models/ai-interview";

export interface InterviewConfig {
  // Module toggles
  active_modules: string[]; // ["face", "object", "audio"]

  // Face detection specific
  detect_multiple_faces: boolean;

  // Object detection
  forbidden_objects: string[]; // ["cell phone", "headphone", ...]
  confidence_threshold: number; // 0.3–0.9

  // Audio
  audio_enabled: boolean;
  noise_sensitivity: number; // 0.001–0.05

  // Face & gaze
  gaze_sensitivity: number; // 0.1–0.4
  face_absence_timeout: number; // seconds, 0.5–5

  // Risk scoring
  alert_cooldown: number; // seconds, 1–10
  risk_weights: {
    multiple_faces: number;
    no_face: number;
    gaze: number;
    audio: number;
  };
  time_limit_minutes: number; // 5 - 180
  blueprint?: BlueprintRule[];
  shuffle_options: boolean;

  // Web Browser Security Guard Toggles (default: true)
  enable_fullscreen_guard?: boolean;
  enable_tab_switch_guard?: boolean;
  enable_copy_paste_guard?: boolean;
  enable_mouseleave_guard?: boolean;
  enable_context_menu_guard?: boolean;
  tab_switch_tolerance?: number;

  // AI Interview Settings
  ai_config?: Partial<AIInterviewConfig>;
}

interface CreateInterviewInput {
  title: string;
  delivery_method?: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB";
  config?: Partial<InterviewConfig>;
  scheduled_start: string;
  scheduled_end: string;
  buffer_minutes?: number;
  addToStage?: boolean; // if true, appends interviewId to job.stage_ids
}

export async function createInterview(
  orgId: string,
  jobId: string,
  input: CreateInterviewInput,
): Promise<ActionResult<{ interviewId: string }>> {
  try {
    const { uid } = await requireAdmin(orgId);

    const defaultConfig: InterviewConfig = {
      active_modules: ["face", "object", "audio"],
      detect_multiple_faces: true,
      forbidden_objects: ["cell phone", "book"],
      confidence_threshold: 0.5,
      audio_enabled: true,
      noise_sensitivity: 0.01,
      gaze_sensitivity: 0.2,
      face_absence_timeout: 1,
      alert_cooldown: 2,
      risk_weights: {
        multiple_faces: 0.8,
        no_face: 0.6,
        gaze: 0.5,
        audio: 0.7,
      },
      time_limit_minutes: 60,
      shuffle_options: false,
      enable_fullscreen_guard: true,
      enable_tab_switch_guard: true,
      enable_copy_paste_guard: true,
      enable_mouseleave_guard: true,
      enable_context_menu_guard: true,
      tab_switch_tolerance: 3,
    };

    const ref = adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews`)
      .doc();

    // ── Defensive Date Validation ──────────────────────
    if (!input.scheduled_start || !input.scheduled_end) {
      return { success: false, error: "Start and end dates are required" };
    }

    const start = new Date(input.scheduled_start);
    const end = new Date(input.scheduled_end);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return { success: false, error: "Invalid date format for schedule" };
    }
    if (end <= start) {
      return {
        success: false,
        error: "Scheduled end must be after scheduled start",
      };
    }
    if (end <= new Date()) {
      return {
        success: false,
        error: "Scheduled end must be in the future",
      };
    }

    await ref.set({
      title: input.title,
      delivery_method: input.delivery_method ?? "DESKTOP",
      config: pruneConfig({
        ...defaultConfig,
        ...input.config,
        risk_weights: {
          ...defaultConfig.risk_weights,
          ...(input.config?.risk_weights ?? {}),
        },
      } as InterviewConfig),
      status: "SCHEDULED",
      scheduled_start: input.scheduled_start,
      scheduled_end: input.scheduled_end,
      buffer_minutes: input.buffer_minutes ?? 5,
      created_by: uid,
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });

    // Optionally append to pipeline — second write; if it fails the interview
    // remains standalone (no data loss, HM can add manually)
    if (input.addToStage) {
      await adminDb
        .doc(`organizations/${orgId}/jobs/${jobId}`)
        .update({ stage_ids: FieldValue.arrayUnion(ref.id) });
    }

    return { success: true, data: { interviewId: ref.id } };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to create interview";
    return { success: false, error: msg };
  }
}

// ─── List Interviews for a Job ──────────────────────

interface InterviewListItem {
  id: string;
  title: string;
  status: string;
  deliveryMethod: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB";
  scheduledStart: string | null;
  scheduledEnd: string | null;
  candidateCount: number;
  createdAt: string | null;
}

export async function listInterviews(
  orgId: string,
  jobId: string,
): Promise<
  ActionResult<{
    pipeline: InterviewListItem[];
    standalone: InterviewListItem[];
  }>
> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    // Fetch the job's pipeline order and all its interviews in parallel
    const [jobSnap, interviewsSnap] = await Promise.all([
      adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).get(),
      adminDb
        .collection(`organizations/${orgId}/jobs/${jobId}/interviews`)
        .select(
          "title",
          "status",
          "delivery_method",
          "scheduled_start",
          "scheduled_end",
          "created_at",
        )
        .get(),
    ]);

    const stageIds: string[] = jobSnap.exists
      ? (jobSnap.data()?.stage_ids ?? [])
      : [];

    // Build a map for O(1) lookup
    const interviewMap = new Map<string, InterviewListItem>();

    // Count sessions for each interview in parallel
    await Promise.all(
      interviewsSnap.docs.map(async (doc) => {
        const data = doc.data();
        const sessionsSnap = await adminDb
          .collection(
            `organizations/${orgId}/jobs/${jobId}/interviews/${doc.id}/sessions`,
          )
          .count()
          .get();

        interviewMap.set(doc.id, {
          id: doc.id,
          title: data.title,
          status: data.status,
          deliveryMethod: data.delivery_method ?? "DESKTOP",
          scheduledStart: data.scheduled_start ?? null,
          scheduledEnd: data.scheduled_end ?? null,
          candidateCount: sessionsSnap.data().count,
          createdAt: data.created_at?.toDate?.()?.toISOString() ?? null,
        });
      }),
    );

    // Resolve pipeline — filter out ghost IDs (deleted interviews)
    const pipeline: InterviewListItem[] = stageIds
      .filter((id) => interviewMap.has(id))
      .map((id) => interviewMap.get(id)!);

    // Standalone = interviews not in stage_ids
    const stageIdSet = new Set(stageIds);
    const standalone: InterviewListItem[] = [...interviewMap.values()]
      .filter((item) => !stageIdSet.has(item.id))
      .sort((a, b) => {
        const timeA = a.scheduledStart
          ? new Date(a.scheduledStart).getTime()
          : 0;
        const timeB = b.scheduledStart
          ? new Date(b.scheduledStart).getTime()
          : 0;
        if (timeA !== timeB) return timeA - timeB;
        const createA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const createB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return createA - createB;
      });

    return { success: true, data: { pipeline, standalone } };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to list interviews";
    return { success: false, error: msg };
  }
}

// ─── Get Interview Detail ───────────────────────────

export interface InterviewDetail extends InterviewListItem {
  config: InterviewConfig;
  bufferMinutes: number;
  createdBy: string;
}

export const getInterview = cache(async (
  orgId: string,
  jobId: string,
  interviewId: string,
): Promise<ActionResult<InterviewDetail>> => {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const doc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`)
      .get();

    if (!doc.exists) return { success: false, error: "Interview not found" };
    const data = doc.data()!;

    const sessionsSnap = await adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions`,
      )
      .count()
      .get();

    return {
      success: true,
      data: {
        id: interviewId,
        title: data.title,
        status: data.status,
        deliveryMethod: data.delivery_method ?? "DESKTOP",
        scheduledStart: data.scheduled_start ?? null,
        scheduledEnd: data.scheduled_end ?? null,
        candidateCount: sessionsSnap.data().count,
        createdAt: data.created_at?.toDate?.()?.toISOString() ?? null,
        config: data.config,
        bufferMinutes: data.buffer_minutes ?? 5,
        createdBy: data.created_by,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to get interview";
    return { success: false, error: msg };
  }
});

// ─── Update Interview Status ────────────────────────

export async function updateInterviewStatus(
  orgId: string,
  jobId: string,
  interviewId: string,
  status: "DRAFT" | "SCHEDULED" | "ACTIVE" | "COMPLETED" | "ARCHIVED",
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`)
      .update({
        status,
        updated_at: FieldValue.serverTimestamp(),
      });

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update status";
    return { success: false, error: msg };
  }
}

// ─── Update Interview (title, schedule, config) ─────

interface UpdateInterviewInput {
  title?: string;
  scheduled_start?: string | null;
  scheduled_end?: string | null;
  buffer_minutes?: number;
  config?: Partial<InterviewConfig>;
}

const ALLOWED_MODULES = ["face", "object", "audio", "gaze"];
const ALLOWED_FORBIDDEN_OBJECTS = [
  "cell phone",
  "book",
  "headphone",
  "headset",
  "tablet",
  "laptop",
  "smart watch",
];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function validateConfig(
  raw: Partial<InterviewConfig>,
): Partial<InterviewConfig> {
  const validated: Partial<InterviewConfig> = {};

  if (raw.active_modules !== undefined) {
    if (!Array.isArray(raw.active_modules))
      throw new Error("active_modules must be an array");
    validated.active_modules = raw.active_modules.filter((m) =>
      ALLOWED_MODULES.includes(m),
    );
  }
  if (raw.detect_multiple_faces !== undefined) {
    validated.detect_multiple_faces = Boolean(raw.detect_multiple_faces);
  }
  if (raw.forbidden_objects !== undefined) {
    if (!Array.isArray(raw.forbidden_objects))
      throw new Error("forbidden_objects must be an array");
    validated.forbidden_objects = raw.forbidden_objects.filter((o) =>
      ALLOWED_FORBIDDEN_OBJECTS.includes(o),
    );
  }
  if (raw.confidence_threshold !== undefined) {
    if (typeof raw.confidence_threshold !== "number")
      throw new Error("confidence_threshold must be a number");
    validated.confidence_threshold = clamp(raw.confidence_threshold, 0.3, 0.9);
  }
  if (raw.audio_enabled !== undefined) {
    validated.audio_enabled = Boolean(raw.audio_enabled);
  }
  if (raw.noise_sensitivity !== undefined) {
    if (typeof raw.noise_sensitivity !== "number")
      throw new Error("noise_sensitivity must be a number");
    validated.noise_sensitivity = clamp(raw.noise_sensitivity, 0.001, 0.05);
  }
  if (raw.gaze_sensitivity !== undefined) {
    if (typeof raw.gaze_sensitivity !== "number")
      throw new Error("gaze_sensitivity must be a number");
    validated.gaze_sensitivity = clamp(raw.gaze_sensitivity, 0.1, 0.4);
  }
  if (raw.face_absence_timeout !== undefined) {
    if (typeof raw.face_absence_timeout !== "number")
      throw new Error("face_absence_timeout must be a number");
    validated.face_absence_timeout = clamp(raw.face_absence_timeout, 0.5, 5);
  }
  if (raw.alert_cooldown !== undefined) {
    if (typeof raw.alert_cooldown !== "number")
      throw new Error("alert_cooldown must be a number");
    validated.alert_cooldown = clamp(raw.alert_cooldown, 1, 10);
  }
  if (raw.time_limit_minutes !== undefined) {
    if (typeof raw.time_limit_minutes !== "number")
      throw new Error("time_limit_minutes must be a number");
    validated.time_limit_minutes = clamp(raw.time_limit_minutes, 5, 180);
  }
  if (raw.risk_weights !== undefined) {
    if (typeof raw.risk_weights !== "object" || raw.risk_weights === null) {
      throw new Error("risk_weights must be an object");
    }
    const allowedKeys = ["multiple_faces", "no_face", "gaze", "audio"] as const;
    const weights: Record<string, number> = {};
    for (const key of allowedKeys) {
      if (key in raw.risk_weights) {
        const v = (raw.risk_weights as Record<string, unknown>)[key];
        if (typeof v === "number") {
          weights[key] = clamp(v, 0, 1);
        }
      }
    }
    if (Object.keys(weights).length > 0) {
      validated.risk_weights = weights as InterviewConfig["risk_weights"];
    }
  }

  if (raw.shuffle_options !== undefined) {
    validated.shuffle_options = Boolean(raw.shuffle_options);
  }

  if (raw.enable_fullscreen_guard !== undefined) {
    validated.enable_fullscreen_guard = Boolean(raw.enable_fullscreen_guard);
  }
  if (raw.enable_tab_switch_guard !== undefined) {
    validated.enable_tab_switch_guard = Boolean(raw.enable_tab_switch_guard);
  }
  if (raw.enable_copy_paste_guard !== undefined) {
    validated.enable_copy_paste_guard = Boolean(raw.enable_copy_paste_guard);
  }
  if (raw.enable_mouseleave_guard !== undefined) {
    validated.enable_mouseleave_guard = Boolean(raw.enable_mouseleave_guard);
  }
  if (raw.enable_context_menu_guard !== undefined) {
    validated.enable_context_menu_guard = Boolean(raw.enable_context_menu_guard);
  }
  if (raw.tab_switch_tolerance !== undefined) {
    if (typeof raw.tab_switch_tolerance !== "number")
      throw new Error("tab_switch_tolerance must be a number");
    validated.tab_switch_tolerance = clamp(raw.tab_switch_tolerance, 1, 10);
  }

  if (raw.blueprint !== undefined) {
    if (!Array.isArray(raw.blueprint))
      throw new Error("blueprint must be an array");
    validated.blueprint = raw.blueprint.map((rule: any) => ({
      groupId: String(rule.groupId),
      count: Math.max(0, Number(rule.count)),
    }));
  }

  return validated;
}

/**
 * Prunes the configuration object to remove parameters for inactive modules.
 * This ensures data minimization as requested by the user.
 */
function pruneConfig(config: InterviewConfig): InterviewConfig {
  const pruned = { ...config };
  const active = pruned.active_modules || [];

  // Audio specific
  if (!active.includes("audio")) {
    delete (pruned as any).audio_enabled;
    delete (pruned as any).noise_sensitivity;
    if (pruned.risk_weights) {
      delete (pruned.risk_weights as any).audio;
    }
  }

  // Face specific
  if (!active.includes("face")) {
    delete (pruned as any).detect_multiple_faces;
    if (pruned.risk_weights) {
      delete (pruned.risk_weights as any).multiple_faces;
      delete (pruned.risk_weights as any).no_face;
    }
  }

  // Gaze specific
  if (!active.includes("gaze") && !active.includes("face")) {
    delete (pruned as any).gaze_sensitivity;
    if (pruned.risk_weights) {
      delete (pruned.risk_weights as any).gaze;
    }
  }

  // Timeout (Face/Gaze) specific
  if (!active.includes("face") && !active.includes("gaze")) {
    delete (pruned as any).face_absence_timeout;
  }

  // Object Detection specific
  if (!active.includes("object")) {
    delete (pruned as any).forbidden_objects;
    delete (pruned as any).confidence_threshold;
  }

  return pruned;
}

export async function updateInterview(
  orgId: string,
  jobId: string,
  interviewId: string,
  input: UpdateInterviewInput,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    // Fetch current interview to enforce status-based rules
    const docRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`,
    );
    const snap = await docRef.get();
    if (!snap.exists) {
      return { success: false, error: "Interview not found" };
    }

    const current = snap.data()!;
    const status = current.status as string;

    // Hard block: no edits on completed or archived interviews
    if (status === "COMPLETED" || status === "ARCHIVED") {
      return {
        success: false,
        error: "Cannot edit a completed or archived interview",
      };
    }

    // Build update payload — only include explicitly provided fields
    const update: Record<string, unknown> = {
      updated_at: FieldValue.serverTimestamp(),
    };

    if (input.title !== undefined) {
      const trimmed = String(input.title).trim();
      if (trimmed.length === 0) {
        return { success: false, error: "Title cannot be empty" };
      }
      if (trimmed.length > 200) {
        return {
          success: false,
          error: "Title must be 200 characters or fewer",
        };
      }
      update.title = trimmed;
    }

    if (input.scheduled_start !== undefined) {
      if (!input.scheduled_start) {
        return { success: false, error: "Start date cannot be empty" };
      }
      update.scheduled_start = input.scheduled_start;
    }

    if (input.scheduled_end !== undefined) {
      if (!input.scheduled_end) {
        return { success: false, error: "End date cannot be empty" };
      }
      update.scheduled_end = input.scheduled_end;
    }

    // ── Defensive Date Validation ──────────────────────
    // Resolve final values: use new value if provided, otherwise use existing
    const resolvedStart =
      (update.scheduled_start as string | null) ??
      current.scheduled_start ??
      null;
    const resolvedEnd =
      (update.scheduled_end as string | null) ?? current.scheduled_end ?? null;

    if (!resolvedStart || !resolvedEnd) {
      return { success: false, error: "Start and end dates are required" };
    }

    const startDate = new Date(resolvedStart);
    const endDate = new Date(resolvedEnd);
    if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
      return { success: false, error: "Invalid date format for schedule" };
    }
    if (endDate <= startDate) {
      return {
        success: false,
        error: "Scheduled end must be after scheduled start",
      };
    }

    if (input.buffer_minutes !== undefined) {
      const bm = Number(input.buffer_minutes);
      if (isNaN(bm) || bm < 0 || bm > 60) {
        return { success: false, error: "Buffer minutes must be 0–60" };
      }
      update.buffer_minutes = bm;
    }

    if (input.config !== undefined) {
      // Block config edits on active interviews — candidates may be in-session
      if (status === "ACTIVE") {
        return {
          success: false,
          error:
            "Cannot change detection config while the interview is active. Set it to Draft or Scheduled first.",
        };
      }

      const validatedConfig = validateConfig(input.config);

      // Deep merge with existing config
      const existingConfig = current.config ?? {};
      if (validatedConfig.risk_weights) {
        validatedConfig.risk_weights = {
          ...existingConfig.risk_weights,
          ...validatedConfig.risk_weights,
        };
      }
      const merged = {
        ...existingConfig,
        ...validatedConfig,
      } as InterviewConfig;
      update.config = pruneConfig(merged);
    }

    await docRef.update(update);

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to update interview";
    return { success: false, error: msg };
  }
}

// ─── Delete Interview ───────────────────────────────

export async function deleteInterview(
  orgId: string,
  jobId: string,
  interviewId: string,
): Promise<ActionResult> {
  try {
    await requireAdmin(orgId);

    // 1. Final cleanup of root-level reverse lookup codes
    const codesSnap = await adminDb
      .collection("interview_codes")
      .where("interview_id", "==", interviewId)
      .get();

    if (!codesSnap.empty) {
      // Chunk code deletions in groups of 500 to stay within Firestore limits
      const codeDocs = codesSnap.docs;
      for (let i = 0; i < codeDocs.length; i += 500) {
        const batch = adminDb.batch();
        const chunk = codeDocs.slice(i, i + 500);
        chunk.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
      }
    }

    // 2. Recursive delete (Interview + Sessions)
    const interviewRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`,
    );
    await adminDb.recursiveDelete(interviewRef);

    // 3. Remove from job pipeline (if exists)
    const jobRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}`);
    await jobRef.update({
      stage_ids: FieldValue.arrayRemove(interviewId),
      updated_at: FieldValue.serverTimestamp(),
    });

    // Revalidate related caches
    // @ts-ignore
    revalidateTag(`sessions-${interviewId}`);

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to delete interview";
    return { success: false, error: msg };
  }
}

// ─── Delete Session ───────────────────────────────

export async function deleteSession(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
): Promise<ActionResult> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const batch = adminDb.batch();

    // 1. Cleanup reverse lookup code for this specific session
    const codesSnap = await adminDb
      .collection("interview_codes")
      .where("session_id", "==", sessionId)
      .get();

    if (!codesSnap.empty) {
      codesSnap.docs.forEach((doc) => batch.delete(doc.ref));
    }

    // 2. Delete the session document AND its grading/secret subcollection
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`,
    );
    const secretRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}/grading/secret`,
    );
    
    batch.delete(secretRef);
    batch.delete(sessionRef);

    await batch.commit();

    // @ts-ignore
    revalidateTag(`sessions-${interviewId}`);

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to delete session";
    return { success: false, error: msg };
  }
}

// ─── Bulk Delete Sessions ─────────────────────────

export async function bulkDeleteSessions(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionIds: string[],
): Promise<ActionResult> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    // Chunk size to stay within 500-op Firestore limit (batch can handle 500)
    // Each session deletion involves: 1 session doc + 1 secret doc + potential join code doc
    // So 3 ops per session. 150 * 3 = 450 ops, which is safely under 500.
    const CHUNK_SIZE = 150;
    const chunks: string[][] = [];
    for (let i = 0; i < sessionIds.length; i += CHUNK_SIZE) {
      chunks.push(sessionIds.slice(i, i + CHUNK_SIZE));
    }

    for (const chunk of chunks) {
      const batch = adminDb.batch();

      // 1. Get all codes for this chunk of sessions
      const codesSnap = await adminDb
        .collection("interview_codes")
        .where("session_id", "in", chunk)
        .get();

      codesSnap.docs.forEach((doc) => batch.delete(doc.ref));

      // 2. Delete the session documents AND their grading/secret subcollections
      chunk.forEach((sid) => {
        const sessionRef = adminDb.doc(
          `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sid}`,
        );
        const secretRef = adminDb.doc(
          `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sid}/grading/secret`,
        );
        
        batch.delete(secretRef);
        batch.delete(sessionRef);
      });

      await batch.commit();
    }

    // @ts-ignore
    revalidateTag(`sessions-${interviewId}`);

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to bulk delete sessions";
    return { success: false, error: msg };
  }
}
