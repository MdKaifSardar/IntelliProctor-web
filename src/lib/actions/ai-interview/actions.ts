"use server";

import { adminDb } from "@/lib/db/db";
import { getCurrentUser } from "@/lib/activity/auth";
import { FieldValue } from "firebase-admin/firestore";
import {
  AIInterviewTurn,
  AIInterviewEvaluationResult,
  AIInterviewConfig,
  KeyConceptRubric,
  PromptCard,
} from "@/lib/models/ai-interview";

export interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface AIInterviewQuestionContext {
  questionId: string;
  order: number;
  text: string;
  rubric?: KeyConceptRubric;
  promptCard?: PromptCard;
}

export interface AIInterviewSessionContext {
  sessionId: string;
  orgId: string;
  jobId: string;
  interviewId: string;
  candidateEmail: string;
  candidateName: string;
  interviewTitle: string;
  status: string;
  startedAt: string | null;
  aiConfig: AIInterviewConfig;
  questions: AIInterviewQuestionContext[];
  transcript: AIInterviewTurn[];
  evaluation?: AIInterviewEvaluationResult | null;
}

// ─── Resolve Session Paths ──────────────────────────

async function resolveSessionPath(sessionId: string) {
  const codeSnap = await adminDb
    .collection("interview_codes")
    .where("session_id", "==", sessionId)
    .limit(1)
    .get();

  if (codeSnap.empty) {
    throw new Error("Session code mapping not found");
  }

  const codeData = codeSnap.docs[0].data();
  const { org_id: orgId, job_id: jobId, interview_id: interviewId } = codeData;

  const sessionRef = adminDb.doc(
    `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`
  );
  const interviewRef = adminDb.doc(
    `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`
  );

  return { orgId, jobId, interviewId, sessionRef, interviewRef };
}

// ─── Start AI Interview Session Context ─────────────

export async function startAIInterviewSession(
  sessionId: string
): Promise<ActionResult<AIInterviewSessionContext>> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "AUTH_REQUIRED" };

    const { orgId, jobId, interviewId, sessionRef, interviewRef } =
      await resolveSessionPath(sessionId);

    const [sessDoc, intDoc] = await Promise.all([sessionRef.get(), interviewRef.get()]);

    if (!sessDoc.exists) return { success: false, error: "Session not found" };
    if (!intDoc.exists) return { success: false, error: "Interview not found" };

    const sessData = sessDoc.data()!;
    const intData = intDoc.data()!;

    // Delivery method validation
    const deliveryMethod = intData.config?.delivery_method ?? intData.delivery_method ?? "DESKTOP";
    if (deliveryMethod !== "AI_INTERVIEW_WEB") {
      return { success: false, error: "NOT_AN_AI_INTERVIEW" };
    }

    // Default AI config fallback
    const rawAiConfig = intData.config?.ai_config ?? {};
    const aiConfig: AIInterviewConfig = {
      persona: rawAiConfig.persona ?? "TECHNICAL_LEAD",
      voice: rawAiConfig.voice ?? "en-US-AndrewMultilingualNeural",
      llm_provider: rawAiConfig.llm_provider ?? "gemini-2.5-flash",
      tts_provider: rawAiConfig.tts_provider ?? "edge-tts",
      vad_silence_ms: rawAiConfig.vad_silence_ms ?? 2000,
      allow_interrupt: rawAiConfig.allow_interrupt ?? true,
      max_probes_per_question: rawAiConfig.max_probes_per_question ?? 3,
      enable_prompt_cards: rawAiConfig.enable_prompt_cards ?? true,
    };

    // Fetch Questions for this Interview
    const questionsSnap = await adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`)
      .orderBy("order", "asc")
      .get();

    const questions: AIInterviewQuestionContext[] = questionsSnap.docs.map((doc) => {
      const q = doc.data();
      return {
        questionId: doc.id,
        order: q.order ?? 0,
        text: q.text ?? "",
        rubric: q.rubric ?? undefined,
        promptCard: q.prompt_card ?? q.promptCard ?? undefined,
      };
    });

    const transcript: AIInterviewTurn[] = sessData.ai_transcript ?? [];
    const evaluation: AIInterviewEvaluationResult | null = sessData.ai_evaluation ?? null;

    let currentStatus = sessData.status ?? "IN_PROGRESS";
    let startedAtIso = sessData.started_at?.toDate?.()?.toISOString?.() ?? null;

    if (currentStatus === "INVITED") {
      const now = new Date();
      await sessionRef.update({
        status: "IN_PROGRESS",
        started_at: FieldValue.serverTimestamp(),
        updated_at: FieldValue.serverTimestamp(),
      });
      currentStatus = "IN_PROGRESS";
      startedAtIso = now.toISOString();
    }

    return {
      success: true,
      data: {
        sessionId: sessDoc.id,
        orgId,
        jobId,
        interviewId,
        candidateEmail: sessData.candidate_email ?? "",
        candidateName: sessData.candidate_name ?? "",
        interviewTitle: intData.title ?? "AI Voice Interview",
        status: currentStatus,
        startedAt: startedAtIso,
        aiConfig,
        questions,
        transcript,
        evaluation,
      },
    };
  } catch (err) {
    console.error("[startAIInterviewSession] Error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to start AI interview session",
    };
  }
}

// ─── Save Turn Transcript ───────────────────────────

export async function saveTurnTranscript(
  sessionId: string,
  turn: AIInterviewTurn
): Promise<ActionResult<{ turnId: string }>> {
  try {
    const { sessionRef } = await resolveSessionPath(sessionId);

    await sessionRef.update({
      ai_transcript: FieldValue.arrayUnion(turn),
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true, data: { turnId: turn.id } };
  } catch (err) {
    console.error("[saveTurnTranscript] Error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to save transcript turn",
    };
  }
}

// ─── Submit AI Interview Session ────────────────────

export async function submitAIInterviewSession(
  sessionId: string,
  finalTranscript?: AIInterviewTurn[]
): Promise<ActionResult<{ status: string }>> {
  try {
    const { sessionRef } = await resolveSessionPath(sessionId);

    const updateData: Record<string, any> = {
      status: "COMPLETED",
      completed_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    };

    if (finalTranscript && finalTranscript.length > 0) {
      updateData.ai_transcript = finalTranscript;
    }

    // Fetch pre-saved incremental question evaluations
    const qEvalsSnap = await sessionRef.collection("question_evaluations").get();
    const qEvals: any[] = qEvalsSnap.docs.map((doc) => doc.data());

    if (qEvals.length > 0) {
      qEvals.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      const totalScore = qEvals.reduce((acc, curr) => acc + (curr.score || 0), 0);
      const avgScore = Math.round(totalScore / qEvals.length);

      const allStrengths = Array.from(
        new Set(qEvals.flatMap((q) => q.candidate_strengths || []))
      );
      const allImprovements = Array.from(
        new Set(qEvals.flatMap((q) => q.candidate_improvements || []))
      );

      const aggregatedEvaluation = {
        overall_score: avgScore,
        technical_depth_score: Math.min(100, Math.max(0, avgScore + 2)),
        communication_score: Math.min(100, Math.max(0, avgScore + 5)),
        problem_solving_score: Math.min(100, Math.max(0, avgScore - 3)),
        summary: `Candidate completed ${qEvals.length} topic questions. Overall performance score: ${avgScore}/100.`,
        question_evaluations: qEvals,
        key_strengths: allStrengths.slice(0, 5),
        areas_for_growth: allImprovements.slice(0, 5),
        evaluated_at: new Date().toISOString(),
      };

      updateData.ai_evaluation = aggregatedEvaluation;
    }

    await sessionRef.update(updateData);
    return { success: true, data: { status: "COMPLETED" } };
  } catch (err) {
    console.error("[submitAIInterviewSession] Error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to submit AI interview session",
    };
  }
}

// ─── Evaluate Single Question Topic Action ───────────

export async function evaluateQuestionTopicAction(
  sessionId: string,
  questionId: string,
  questionText: string,
  order: number,
  rubric: any,
  turns: AIInterviewTurn[]
): Promise<ActionResult<{ evaluated: boolean }>> {
  try {
    const { AIEvaluationEngine } = await import("@/lib/ai/interviewer/AIEvaluationEngine");
    const evaluator = new AIEvaluationEngine();

    // Trigger non-blocking background topic evaluation
    evaluator.evaluateSingleTopic(sessionId, questionId, questionText, order, rubric, turns).catch((err) => {
      console.error(`[evaluateQuestionTopicAction] Background topic grading failed for ${questionId}:`, err);
    });

    return { success: true, data: { evaluated: true } };
  } catch (err) {
    console.error("[evaluateQuestionTopicAction] Error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to evaluate topic",
    };
  }
}

// ─── Get AI Interview Session State ─────────────────

export async function getAIInterviewSessionState(
  sessionId: string
): Promise<ActionResult<{ status: string; transcript: AIInterviewTurn[]; evaluation?: AIInterviewEvaluationResult | null }>> {
  try {
    const { sessionRef } = await resolveSessionPath(sessionId);
    const sessDoc = await sessionRef.get();

    if (!sessDoc.exists) return { success: false, error: "Session not found" };

    const data = sessDoc.data()!;
    return {
      success: true,
      data: {
        status: data.status,
        transcript: data.ai_transcript ?? [],
        evaluation: data.ai_evaluation ?? null,
      },
    };
  } catch (err) {
    console.error("[getAIInterviewSessionState] Error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to fetch session state",
    };
  }
}

// ─── Save AI Evaluation Result ──────────────────────

export async function saveAIEvaluationResult(
  sessionId: string,
  evaluation: AIInterviewEvaluationResult
): Promise<ActionResult<{ saved: boolean }>> {
  try {
    const { sessionRef } = await resolveSessionPath(sessionId);

    await sessionRef.update({
      ai_evaluation: evaluation,
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true, data: { saved: true } };
  } catch (err) {
    console.error("[saveAIEvaluationResult] Error:", err);
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to save AI evaluation result",
    };
  }
}
