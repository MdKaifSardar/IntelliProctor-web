"use server";

import { adminDb } from "@/lib/db/db";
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
      .limit(500); // Safety limit to prevent memory spikes on rogue accounts

    const sessionsSnap = await query.get();

    const allInterviews: MyInterview[] = [];
    const discoveredOrgs = new Set<string>();
    const discoveredJobs = new Set<string>();

    // Cache for parent docs to avoid redundant reads within this request
    const orgCache = new Map<string, string>();
    const jobCache = new Map<string, { title: string }>();
    const intCache = new Map<string, { title: string; start: any; end: any }>();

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
