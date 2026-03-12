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
  scheduledStart: string | null;
  scheduledEnd: string | null;
  riskScore: number | null;
}

export async function listMyInterviews(): Promise<ActionResult<MyInterview[]>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    // Get user's email
    const userDoc = await adminDb.doc(`users/${user.uid}`).get();
    const email = userDoc.data()?.email;
    if (!email) return { success: false, error: "User email not found" };

    // Search across all orgs for sessions with this email
    const orgsSnap = await adminDb.collection("organizations").get();
    const interviews: MyInterview[] = [];

    for (const orgDoc of orgsSnap.docs) {
      const orgName = orgDoc.data().name ?? "";
      const jobsSnap = await adminDb
        .collection(`organizations/${orgDoc.id}/jobs`)
        .get();

      for (const jobDoc of jobsSnap.docs) {
        const jobTitle = jobDoc.data().title ?? "";
        const interviewsSnap = await adminDb
          .collection(`organizations/${orgDoc.id}/jobs/${jobDoc.id}/interviews`)
          .get();

        for (const intDoc of interviewsSnap.docs) {
          const sessionsSnap = await adminDb
            .collection(
              `organizations/${orgDoc.id}/jobs/${jobDoc.id}/interviews/${intDoc.id}/sessions`,
            )
            .where("candidate_email", "==", email.toLowerCase())
            .limit(1)
            .get();

          if (!sessionsSnap.empty) {
            const sessDoc = sessionsSnap.docs[0];
            const sessData = sessDoc.data();
            const intData = intDoc.data();
            interviews.push({
              sessionId: sessDoc.id,
              interviewId: intDoc.id,
              interviewTitle: intData.title ?? "",
              jobId: jobDoc.id,
              jobTitle,
              orgId: orgDoc.id,
              orgName,
              status: sessData.status,
              scheduledStart: intData.scheduled_start ?? null,
              scheduledEnd: intData.scheduled_end ?? null,
              riskScore: sessData.risk_score ?? null,
            });
          }
        }
      }
    }

    return { success: true, data: interviews };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to list interviews";
    return { success: false, error: msg };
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
        scheduledStart: intData.scheduled_start ?? null,
        scheduledEnd: intData.scheduled_end ?? null,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to get session";
    return { success: false, error: msg };
  }
}
