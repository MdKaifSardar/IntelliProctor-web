"use server";

import { adminDb } from "@/lib/db/db";
import { requireRole } from "@/lib/activity/org";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── Get Session Report ─────────────────────────────

export interface RiskEvent {
  type: string;
  timestamp: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  detail: string;
  confidence?: number;
}

import { Question } from "@/lib/actions/question/actions";

export interface AnsweredQuestion extends Question {
  answer: string | string[] | null;
  score?: number | null;
}

export interface SessionReport {
  sessionId: string;
  candidateEmail: string;
  candidateName: string;
  status: string;
  riskScore: number | null;
  riskEvents: RiskEvent[];
  interviewTitle: string;
  jobTitle: string;
  startedAt: string | null;
  completedAt: string | null;
  duration: number | null;
  verifiedScore: number | null;
  maxScore: number | null;
  manualScore: number | null;
  isGraded: boolean;
  questions: AnsweredQuestion[];
  totalRiskEvents: number;
  severityCounts: Record<string, number>;
}

export async function getSessionReport(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
): Promise<ActionResult<SessionReport>> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const sessDoc = await adminDb
      .doc(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`,
      )
      .get();

    if (!sessDoc.exists) return { success: false, error: "Session not found" };

    const sessData = sessDoc.data()!;

    const intDoc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`)
      .get();
    const intTitle = intDoc.data()?.title ?? "";

    const jobDoc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}`)
      .get();
    const jobTitle = jobDoc.data()?.title ?? "";

    const startedAt = sessData.started_at?.toDate?.()?.toISOString?.() ?? null;
    const completedAt =
      sessData.completed_at?.toDate?.()?.toISOString?.() ?? null;

    let duration: number | null = sessData.duration ?? null;
    if (duration === null && startedAt && completedAt) {
      duration = Math.round(
        (new Date(completedAt).getTime() - new Date(startedAt).getTime()) /
          1000,
      );
    }

    // Fetch questions to map answers
    let questions: AnsweredQuestion[] = [];
    if (sessData.snapshot && Array.isArray(sessData.snapshot)) {
      questions = await Promise.all(
        sessData.snapshot.map(async (q: any) => {
          let correctAnswers: string[] = [];
          if (q.type === "MCQ" || q.type === "MULTI_SELECT") {
            const secretSnap = await adminDb
              .doc(
                `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions/${q.id}/grading/secret`,
              )
              .get();
            if (secretSnap.exists) {
              correctAnswers = secretSnap.data()?.correctAnswers || [];
            }
          }
          return {
            id: q.id as string,
            type: q.type as Question["type"],
            text: q.text as string,
            options: (q.options || []) as string[],
            correctAnswers,
            codeLanguage: (q.codeLanguage || "") as string,
            order: (q.order ?? 0) as number,
            points: (q.points ?? 10) as number,
            answer: sessData.answers?.[q.id] ?? null,
            score: sessData.scores?.[q.id] ?? null,
          };
        }),
      );
    } else {
      // Legacy Fallback
      const questionsSnap = await adminDb
        .collection(
          `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
        )
        .orderBy("order", "asc")
        .get();

      questions = await Promise.all(
        questionsSnap.docs.map(async (doc) => {
          const q = doc.data() as Question;
          let correctAnswers: string[] = [];
          if (q.type === "MCQ" || q.type === "MULTI_SELECT") {
            const secretSnap = await doc.ref
              .collection("grading")
              .doc("secret")
              .get();
            if (secretSnap.exists) {
              correctAnswers = secretSnap.data()?.correctAnswers || [];
            }
          }
          return {
            id: doc.id,
            type: q.type,
            text: q.text,
            options: q.options || [],
            correctAnswers,
            codeLanguage: q.codeLanguage || "",
            order: q.order,
            points: q.points ?? 10,
            answer: sessData.answers?.[doc.id] ?? null,
          };
        }),
      );
    }

    // Process Risk Events Pagination
    let allEvents = (sessData.risk_events ?? []).map(
      (e: Record<string, unknown>) => ({
        type: (e.type as string) ?? "",
        timestamp: (e.timestamp as string) ?? "",
        severity: ((e.severity as string) ?? "LOW") as RiskEvent["severity"],
        detail: (e.detail as string) ?? "",
        confidence: e.confidence as number | undefined,
      }),
    ) as RiskEvent[];

    // Calculate severity counts *before* filtering
    const severityCounts = allEvents.reduce(
      (acc, e) => {
        acc[e.severity] = (acc[e.severity] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );

    // Order by newest first
    allEvents.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    const totalRiskEvents = allEvents.length;

    return {
      success: true,
      data: {
        sessionId,
        candidateEmail: sessData.candidate_email,
        candidateName: sessData.candidate_name ?? "",
        status: sessData.status,
        riskScore: sessData.risk_score ?? null,
        riskEvents: allEvents,
        totalRiskEvents,
        severityCounts,
        interviewTitle: intTitle,
        jobTitle,
        startedAt,
        completedAt,
        duration,
        verifiedScore: sessData.verified_score ?? null,
        maxScore: sessData.max_score ?? null,
        manualScore: sessData.interview_score ?? null,
        isGraded: sessData.is_graded ?? false,
        questions,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to get report";
    return { success: false, error: msg };
  }
}
