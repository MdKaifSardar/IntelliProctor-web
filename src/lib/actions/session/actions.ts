"use server";

import { adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUser } from "@/lib/activity/auth";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── List My Interviews (Candidate) ─────────────────

interface MyInterview {
  sessionId: string;
  interviewId: string;
  interviewTitle: string;
  jobId: string;
  jobTitle: string;
  orgId: string;
  orgName: string;
  status: string;
  hmDecision: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  riskScore: number | null;
  interviewCode: string;
  deliveryMethod: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB";
}

interface PaginatedInterviews {
  items: MyInterview[];
  totalCount: number;
  totalPages: number;
  availableFilters: {
    orgs: string[];
    jobs: string[];
  };
}

export async function listMyInterviews(
  page: number = 1,
  limit: number = 10,
  search: string = "",
  statusFilter: string = "ALL",
  orgFilter: string = "ALL",
  jobFilter: string = "ALL",
): Promise<ActionResult<PaginatedInterviews>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const userDoc = await adminDb.doc(`users/${user.uid}`).get();
    const email = userDoc.data()?.email;
    if (!email) return { success: false, error: "User email not found" };

    const normalizedEmail = email.toLowerCase();

    // Base query using Collection Group to find sessions
    // Note: We avoid adding .where("status") here to keep the index requirement stable
    // (Email + CreatedAt). This allows us to filter by status in-memory for speed.
    const query = adminDb
      .collectionGroup("sessions")
      .where("candidate_email", "==", normalizedEmail)
      .orderBy("created_at", "desc")
      .select(
        "status",
        "hm_decision",
        "scheduled_start",
        "scheduled_end",
        "risk_score",
        "join_code",
        "joinCode",
        "code",
        "created_at",
      )
      .limit(500); // Safety limit to prevent memory spikes on rogue accounts

    const sessionsSnap = await query.get();

    const allInterviews: MyInterview[] = [];
    const discoveredOrgs = new Set<string>();
    const discoveredJobs = new Set<string>();

    // Cache for parent docs to avoid redundant reads within this request
    const orgCache = new Map<string, string>();
    const jobCache = new Map<string, { title: string }>();
    const intCache = new Map<string, { title: string; start: any; end: any; deliveryMethod: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB" }>();

    for (const sessDoc of sessionsSnap.docs) {
      const sessData = sessDoc.data();

      // Navigate up the path: organizations/{orgId}/jobs/{jobId}/interviews/{intId}/sessions/{sessId}
      const pathParts = sessDoc.ref.path.split("/");
      const orgId = pathParts[1];
      const jobId = pathParts[3];
      const intId = pathParts[5];

      // Fetch Organization Name
      let orgName = orgCache.get(orgId) as string;
      if (!orgName) {
        const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
        orgName = (orgDoc.data()?.name as string) ?? "Unknown Organization";
        orgCache.set(orgId, orgName);
      }

      // Fetch Job Title
      let jobData = jobCache.get(jobId);
      if (!jobData) {
        const jobDoc = await adminDb
          .doc(`organizations/${orgId}/jobs/${jobId}`)
          .get();
        jobData = { title: (jobDoc.data()?.title as string) ?? "Unknown Job" };
        jobCache.set(jobId, jobData);
      }

      // Fetch Interview Title/Schedule
      let intData = intCache.get(intId);
      if (!intData) {
        const intDoc = await adminDb
          .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${intId}`)
          .get();
        const d = intDoc.data();
        intData = {
          title: (d?.title as string) ?? "Unknown Interview",
          start: (d?.scheduled_start as string) ?? null,
          end: (d?.scheduled_end as string) ?? null,
          deliveryMethod: (d?.delivery_method as "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB") ?? "DESKTOP",
        };
        intCache.set(intId, intData);
      }

      const interview: MyInterview = {
        sessionId: sessDoc.id,
        interviewId: intId,
        interviewTitle: intData.title,
        jobId: jobId,
        jobTitle: jobData.title,
        orgId: orgId,
        orgName: orgName,
        status: sessData.status,
        hmDecision: sessData.hm_decision ?? null,
        // Prioritize session snapshot, fallback to interview-level times
        scheduledStart: sessData.scheduled_start ?? intData.start,
        scheduledEnd: sessData.scheduled_end ?? intData.end,
        riskScore: sessData.risk_score ?? null,
        interviewCode: sessData.join_code ?? sessData.joinCode ?? sessData.code ?? "",
        deliveryMethod: intData.deliveryMethod,
      };

      // Metadata Discovery (Collect unique values regardless of current filters)
      discoveredOrgs.add(interview.orgName);
      discoveredJobs.add(interview.jobTitle);

      // 1. Status Filter
      if (statusFilter !== "ALL" && interview.status !== statusFilter) {
        continue;
      }

      // 2. Org Filter
      if (orgFilter !== "ALL" && interview.orgName !== orgFilter) {
        continue;
      }

      // 3. Job Filter
      if (jobFilter !== "ALL" && interview.jobTitle !== jobFilter) {
        continue;
      }

      // 4. Search Filter
      if (search.trim()) {
        const q = search.toLowerCase();
        const matches =
          interview.interviewTitle.toLowerCase().includes(q) ||
          interview.orgName.toLowerCase().includes(q) ||
          interview.jobTitle.toLowerCase().includes(q);
        if (!matches) continue;
      }

      allInterviews.push(interview);
    }

    const totalCount = allInterviews.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / limit));
    const startIndex = (page - 1) * limit;
    const paginatedItems = allInterviews.slice(startIndex, startIndex + limit);

    return {
      success: true,
      data: {
        items: paginatedItems,
        totalCount,
        totalPages,
        availableFilters: {
          orgs: Array.from(discoveredOrgs).sort(),
          jobs: Array.from(discoveredJobs).sort(),
        },
      },
    };
  } catch (err) {
    const error = err as any;
    console.error("[listMyInterviews] Error:", error);

    // Provide helpful message for developers if it's an index issue
    if (error.code === 9 || error.message?.includes("index")) {
      return {
        success: false,
        error: "Search service is initializing. Please try again in 5 minutes.",
      };
    }

    return {
      success: false,
      error: "Failed to load interviews. Please try again.",
    };
  }
}

// ─── Get Calendar Interviews ────────────────────────

export interface CalendarInterview {
  sessionId: string;
  interviewTitle: string;
  orgName: string;
  jobTitle: string;
  status: string;
  createdAt: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
}

export async function getCalendarInterviews(): Promise<ActionResult<CalendarInterview[]>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const userDoc = await adminDb.doc(`users/${user.uid}`).get();
    const email = userDoc.data()?.email;
    if (!email) return { success: false, error: "User email not found" };

    const normalizedEmail = email.toLowerCase();

    // High performance query: Only metadata, no large snapshots
    const sessionsSnap = await adminDb
      .collectionGroup("sessions")
      .where("candidate_email", "==", normalizedEmail)
      .orderBy("created_at", "desc")
      .select(
        "status",
        "scheduled_start",
        "scheduled_end",
        "created_at"
      )
      .limit(200) // Calendar doesn't need 500
      .get();

    if (sessionsSnap.empty) return { success: true, data: [] };

    // ─── Step 1: Collect unique Parent IDs ─────────────
    const orgIds = new Set<string>();
    const jobIds = new Set<string>();
    const intIds = new Set<string>();

    const sessionData = sessionsSnap.docs.map(doc => {
      const pathParts = doc.ref.path.split("/");
      const orgId = pathParts[1];
      const jobId = pathParts[3];
      const intId = pathParts[5];

      orgIds.add(orgId);
      jobIds.add(jobId);
      intIds.add(intId);

      return {
        id: doc.id,
        orgId,
        jobId,
        intId,
        data: doc.data()
      };
    });

    // ─── Step 2: Batch Fetch Metadata (Parallel) ───────
    const orgRefs = Array.from(orgIds).map(id => adminDb.doc(`organizations/${id}`));
    const uniqueJobIds = Array.from(new Set(sessionData.map(s => `${s.orgId}/jobs/${s.jobId}`)));
    const jobRefs = uniqueJobIds.map(path => adminDb.doc(`organizations/${path}`));
    
    const uniqueIntIds = Array.from(new Set(sessionData.map(s => `${s.orgId}/jobs/${s.jobId}/interviews/${s.intId}`)));
    const intRefs = uniqueIntIds.map(path => adminDb.doc(`organizations/${path}`));

    // We use getAll for efficiency
    const [orgSnaps, jobSnaps, intSnaps] = await Promise.all([
      adminDb.getAll(...orgRefs),
      adminDb.getAll(...jobRefs),
      adminDb.getAll(...intRefs)
    ]);

    // Map them for easy lookup
    const orgMap = new Map<string, string>();
    orgSnaps.forEach(s => s.exists && orgMap.set(s.id, s.data()?.name));

    const jobMap = new Map<string, string>();
    jobSnaps.forEach(s => s.exists && jobMap.set(s.id, s.data()?.title));

    const intMap = new Map<string, any>();
    intSnaps.forEach(s => s.exists && intMap.set(s.id, s.data()));

    // ─── Step 3: Assemble Results ──────────────────────
    const results: CalendarInterview[] = sessionData.map(s => {
      const intData = intMap.get(s.intId) ?? {};
      return {
        sessionId: s.id,
        interviewTitle: intData.title ?? "Unknown Interview",
        orgName: orgMap.get(s.orgId) ?? "Unknown Organization",
        jobTitle: jobMap.get(s.jobId) ?? "Unknown Job",
        status: s.data.status,
        createdAt: s.data.created_at?.toDate?.()?.toISOString() ?? new Date().toISOString(),
        scheduledStart: s.data.scheduled_start ?? intData.scheduled_start ?? null,
        scheduledEnd: s.data.scheduled_end ?? intData.scheduled_end ?? null,
      };
    });

    return { success: true, data: results };
  } catch (err) {
    console.error("[getCalendarInterviews] Error:", err);
    return { success: false, error: "Failed to fetch calendar data" };
  }
}

// ─── Get My Session Detail ──────────────────────────

interface SessionDetail {
  sessionId: string;
  candidateEmail: string;
  candidateName: string;
  status: string;
  riskScore: number | null;
  riskEvents: {
    type: string;
    timestamp: string;
    severity: string;
    detail: string;
  }[];
  interviewTitle: string;
  interviewConfig: {
    forbidden_objects: string[];
    multiple_face_detection: boolean;
    tab_switch_tolerance: number;
  };
  scheduledStart: string | null;
  scheduledEnd: string | null;
}

export async function getMySession(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
): Promise<ActionResult<SessionDetail>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const userDoc = await adminDb.doc(`users/${user.uid}`).get();
    const email = userDoc.data()?.email;

    const sessDoc = await adminDb
      .doc(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`,
      )
      .get();

    if (!sessDoc.exists) return { success: false, error: "Session not found" };

    const sessData = sessDoc.data()!;

    // Verify ownership
    if (sessData.candidate_email !== email?.toLowerCase()) {
      return { success: false, error: "Unauthorized" };
    }

    const intDoc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`)
      .get();
    const intData = intDoc.data() ?? {};

    return {
      success: true,
      data: {
        sessionId,
        candidateEmail: sessData.candidate_email,
        candidateName: sessData.candidate_name ?? "",
        status: sessData.status,
        riskScore: sessData.risk_score ?? null,
        riskEvents: sessData.risk_events ?? [],
        interviewTitle: intData.title ?? "",
        interviewConfig: {
          forbidden_objects: intData.config?.forbidden_objects ?? [],
          multiple_face_detection:
            intData.config?.multiple_face_detection ?? true,
          tab_switch_tolerance: intData.config?.tab_switch_tolerance ?? 3,
        },
        // Prioritize session snapshot, fallback to interview-level times
        scheduledStart:
          sessData.scheduled_start ?? intData.scheduled_start ?? null,
        scheduledEnd: sessData.scheduled_end ?? intData.scheduled_end ?? null,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to get session";
    return { success: false, error: msg };
  }
}

// ─── Validate Join Code (Web Magic Link) ─────────────

export async function validateJoinCode(code: string): Promise<ActionResult<{ sessionId: string; status: string }>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "AUTH_REQUIRED" };

    const userDoc = await adminDb.doc(`users/${user.uid}`).get();
    const email = userDoc.data()?.email;
    if (!email) return { success: false, error: "AUTH_REQUIRED" };
    const normalizedEmail = email.toLowerCase();

    // Look up the code in the root collection
    const codeDoc = await adminDb.doc(`interview_codes/${code}`).get();
    if (!codeDoc.exists) return { success: false, error: "Invalid interview code." };

    const codeData = codeDoc.data()!;
    if (!codeData.org_id || !codeData.job_id || !codeData.interview_id || !codeData.session_id) {
      return { success: false, error: "Invalid interview code configuration." };
    }
    
    // Check expiry
    const expiresAt = codeData.expires_at?.toDate();
    if (expiresAt && expiresAt < new Date()) {
      return { success: false, error: "This interview link has expired." };
    }

    // Verify ownership
    if (codeData.candidate_email.toLowerCase() !== normalizedEmail) {
      return { success: false, error: "This interview code belongs to a different email address." };
    }

    // Check if the session itself exists and status is COMPLETED
    const sessionDoc = await adminDb
      .doc(`organizations/${codeData.org_id}/jobs/${codeData.job_id}/interviews/${codeData.interview_id}/sessions/${codeData.session_id}`)
      .get();

    if (!sessionDoc.exists) {
      return { success: false, error: "The interview session could not be found." };
    }

    const sessionData = sessionDoc.data()!;
    if (sessionData.status === "COMPLETED") {
      return { success: false, error: "This interview has already been completed." };
    }

    if (sessionData.status === "IN_PROGRESS") {
      return { success: false, error: "This interview is already in progress and cannot be resumed." };
    }

    const interviewDoc = await adminDb
      .doc(`organizations/${codeData.org_id}/jobs/${codeData.job_id}/interviews/${codeData.interview_id}`)
      .get();
    
    if (interviewDoc.exists) {
      const intData = interviewDoc.data();
      const deliveryMethod = intData?.config?.delivery_method ?? intData?.delivery_method ?? "DESKTOP";
      if (deliveryMethod === "DESKTOP") {
        return { success: false, error: "DESKTOP_REQUIRED" };
      }
    }

    return { success: true, data: { sessionId: codeData.session_id, status: sessionData.status || "INVITED" } };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to validate code" };
  }
}

// ─── Get Web Session Context (Preflight + Session Pages) ─────────────

export interface WebSessionContext {
  sessionId: string;
  orgId: string;
  jobId: string;
  interviewId: string;
  candidateEmail: string;
  candidateName: string;
  status: string;
  interviewTitle: string;
  duration: number | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  startedAt: string | null;
  snapshot: any[];
  answers: Record<string, any>;
  preflight: {
    camera: boolean;
    microphone: boolean;
    calibration_completed: boolean;
  };
  config: {
    active_modules: string[];
    forbidden_objects: string[];
    multiple_face_detection: boolean;
    tab_switch_tolerance: number;
    duration_minutes: number;
    audio_enabled: boolean;
    noise_sensitivity: number;
    face_absence_timeout: number;
    gaze_sensitivity?: number;
    enable_fullscreen_guard?: boolean;
    enable_tab_switch_guard?: boolean;
    enable_copy_paste_guard?: boolean;
    enable_mouseleave_guard?: boolean;
    enable_context_menu_guard?: boolean;
  };
  deliveryMethod: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB";
  aiConfig?: any;
}

export async function getWebSessionContext(
  sessionId: string,
): Promise<ActionResult<WebSessionContext>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "AUTH_REQUIRED" };

    const userDoc = await adminDb.doc(`users/${user.uid}`).get();
    const email = userDoc.data()?.email?.toLowerCase();
    if (!email) return { success: false, error: "AUTH_REQUIRED" };

    // Reverse-lookup via interview_codes to resolve the full document path
    const codeSnap = await adminDb
      .collection("interview_codes")
      .where("session_id", "==", sessionId)
      .limit(1)
      .get();

    if (codeSnap.empty) {
      return { success: false, error: "Session not found" };
    }

    const codeData = codeSnap.docs[0].data();
    const orgId = codeData.org_id;
    const jobId = codeData.job_id;
    const interviewId = codeData.interview_id;

    // Direct document read using the resolved full path
    const sessDoc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`)
      .get();

    if (!sessDoc.exists) {
      return { success: false, error: "Session not found" };
    }

    const sessData = sessDoc.data()!;

    // Ownership check
    if (sessData.candidate_email?.toLowerCase() !== email) {
      return { success: false, error: "UNAUTHORIZED" };
    }

    // Fetch interview document for config and metadata
    const intDoc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`)
      .get();
    const intData = intDoc.data() ?? {};
    const deliveryMethod = intData.config?.delivery_method ?? intData.delivery_method ?? "DESKTOP";
    if (deliveryMethod === "DESKTOP") {
      return { success: false, error: "DESKTOP_REQUIRED" };
    }
    const config = intData.config || {};

    const preflight = sessData.preflight || {};

    return {
      success: true,
      data: {
        sessionId: sessDoc.id,
        orgId,
        jobId,
        interviewId,
        candidateEmail: sessData.candidate_email,
        candidateName: sessData.candidate_name ?? "",
        status: sessData.status,
        interviewTitle: intData.title ?? "Interview",
        duration: sessData.duration ?? null,
        scheduledStart: sessData.scheduled_start ?? intData.scheduled_start ?? null,
        scheduledEnd: sessData.scheduled_end ?? intData.scheduled_end ?? null,
        startedAt: sessData.started_at?.toDate?.()?.toISOString?.() ?? null,
        snapshot: sessData.snapshot || [],
        answers: sessData.answers || {},
        preflight: {
          camera: preflight.camera === true,
          microphone: preflight.microphone === true,
          calibration_completed: preflight.calibration_completed === true,
        },
        config: {
          active_modules: config.active_modules || [],
          forbidden_objects: config.forbidden_objects || [],
          multiple_face_detection: config.multiple_face_detection ?? true,
          tab_switch_tolerance: config.tab_switch_tolerance ?? 3,
          duration_minutes: config.duration_minutes ?? intData.duration ?? 60,
          audio_enabled: config.audio_enabled ?? false,
          noise_sensitivity: config.noise_sensitivity ?? 0.01,
          face_absence_timeout: config.face_absence_timeout ?? 3,
          gaze_sensitivity: config.gaze_sensitivity ?? 0.5,
          enable_fullscreen_guard: config.enable_fullscreen_guard ?? true,
          enable_tab_switch_guard: config.enable_tab_switch_guard ?? true,
          enable_copy_paste_guard: config.enable_copy_paste_guard ?? true,
          enable_mouseleave_guard: config.enable_mouseleave_guard ?? true,
          enable_context_menu_guard: config.enable_context_menu_guard ?? true,
        },
        deliveryMethod: intData.delivery_method ?? "DESKTOP",
        aiConfig: config.ai_config ?? null,
      },
    };
  } catch (err) {
    console.error("[getWebSessionContext] Error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to load session",
    };
  }
}

// ─── Update Preflight Status ─────────────────────────

export async function updatePreflightStatus(
  sessionId: string,
  updates: { camera?: boolean; microphone?: boolean; calibration_completed?: boolean },
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const userDoc = await adminDb.doc(`users/${user.uid}`).get();
    const email = userDoc.data()?.email?.toLowerCase();
    if (!email) return { success: false, error: "Not authenticated" };

    // Reverse-lookup via interview_codes to resolve the full document path
    const codeSnap = await adminDb
      .collection("interview_codes")
      .where("session_id", "==", sessionId)
      .limit(1)
      .get();

    if (codeSnap.empty) return { success: false, error: "Session not found" };

    const codeData = codeSnap.docs[0].data();
    const sessionRef = adminDb.doc(
      `organizations/${codeData.org_id}/jobs/${codeData.job_id}/interviews/${codeData.interview_id}/sessions/${sessionId}`,
    );

    const sessDoc = await sessionRef.get();
    if (!sessDoc.exists) return { success: false, error: "Session not found" };

    const sessData = sessDoc.data()!;
    if (sessData.candidate_email?.toLowerCase() !== email) {
      return { success: false, error: "Unauthorized" };
    }

    // Atomically update only the preflight fields provided
    const updateFields: Record<string, any> = {};
    if (updates.camera !== undefined) updateFields["preflight.camera"] = updates.camera;
    if (updates.microphone !== undefined) updateFields["preflight.microphone"] = updates.microphone;
    if (updates.calibration_completed !== undefined) {
      updateFields["preflight.calibration_completed"] = updates.calibration_completed;
    }

    await sessionRef.update(updateFields);

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update preflight",
    };
  }
}

// ─── Flush Risk Events (Batched Violations) ─────────────

interface RiskEvent {
  type: string;
  timestamp: string;
  severity: string;
  detail: string;
}

export async function flushRiskEvents(
  sessionId: string,
  events: RiskEvent[],
): Promise<ActionResult> {
  try {
    if (!events.length) return { success: true };

    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    // Resolve session path via interview_codes
    const codeSnap = await adminDb
      .collection("interview_codes")
      .where("session_id", "==", sessionId)
      .limit(1)
      .get();

    if (codeSnap.empty) return { success: false, error: "Session not found" };

    const codeData = codeSnap.docs[0].data();
    const sessionRef = adminDb.doc(
      `organizations/${codeData.org_id}/jobs/${codeData.job_id}/interviews/${codeData.interview_id}/sessions/${sessionId}`,
    );

    // Atomically append to risk_events array
    await sessionRef.update({
      risk_events: FieldValue.arrayUnion(...events),
    });

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to flush violations",
    };
  }
}

export async function saveQuestionDraft(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  questionId: string,
  answer: any,
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const userDoc = await adminDb.doc(`users/${user.uid}`).get();
    const email = userDoc.data()?.email?.toLowerCase();
    if (!email) return { success: false, error: "Not authenticated" };

    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`,
    );

    const sessDoc = await sessionRef.get();
    if (!sessDoc.exists) return { success: false, error: "Session not found" };

    const sessData = sessDoc.data()!;
    if (sessData.candidate_email?.toLowerCase() !== email) {
      return { success: false, error: "Unauthorized" };
    }

    if (sessData.status !== "IN_PROGRESS") {
      return { success: false, error: "SESSION_COMPLETED" };
    }

    // Size check
    const serializedAnswer = typeof answer === "string" ? answer : JSON.stringify(answer);
    if (serializedAnswer.length > 200000) {
      return { success: false, error: "Draft response is too large." };
    }

    // Dynamic field update under answers map
    await sessionRef.update({
      [`answers.${questionId}`]: answer,
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to save draft",
    };
  }
}

