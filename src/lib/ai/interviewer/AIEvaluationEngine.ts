import { adminDb } from "@/lib/db/db";
import { GeminiInterviewerAdapter } from "./GeminiInterviewerAdapter";
import { saveAIEvaluationResult } from "@/lib/actions/ai-interview/actions";
import { AIInterviewTurn, KeyConceptRubric } from "@/lib/models/ai-interview";

export class AIEvaluationEngine {
  private llm: GeminiInterviewerAdapter;

  constructor() {
    this.llm = new GeminiInterviewerAdapter();
  }

  public async evaluateSession(sessionId: string): Promise<boolean> {
    try {
      console.log(`[AIEvaluationEngine] Starting evaluation for session: ${sessionId}`);

      // 1. Resolve Session & Parent Interview
      const codeSnap = await adminDb
        .collection("interview_codes")
        .where("session_id", "==", sessionId)
        .limit(1)
        .get();

      if (codeSnap.empty) {
        throw new Error("Session mapping code not found");
      }

      const codeData = codeSnap.docs[0].data();
      const { org_id: orgId, job_id: jobId, interview_id: interviewId } = codeData;

      const sessionRef = adminDb.doc(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`
      );
      const sessDoc = await sessionRef.get();

      if (!sessDoc.exists) {
        throw new Error("Session document does not exist");
      }

      const sessData = sessDoc.data()!;
      const transcript: AIInterviewTurn[] = sessData.ai_transcript ?? [];
      const candidateName: string = sessData.candidate_name || "Candidate";

      // 2. Fetch Questions with Key Concept Rubrics
      const questionsSnap = await adminDb
        .collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`)
        .orderBy("order", "asc")
        .get();

      const questionsWithRubrics = questionsSnap.docs.map((doc) => {
        const data = doc.data();
        return {
          questionId: doc.id,
          questionText: data.text ?? "",
          rubric: (data.rubric as KeyConceptRubric) ?? undefined,
        };
      });

      // 3. Perform AI Rubric Scoring
      const evaluationResult = await this.llm.evaluateFullInterview(
        candidateName,
        transcript,
        questionsWithRubrics
      );

      // 4. Store Results in Firestore Session Document
      const saveRes = await saveAIEvaluationResult(sessionId, evaluationResult);
      if (!saveRes.success) {
        throw new Error(saveRes.error || "Failed to save AI evaluation result");
      }

      console.log(`[AIEvaluationEngine] Evaluation complete for session ${sessionId}. Overall Score: ${evaluationResult.overall_score}`);
      return true;
    } catch (err) {
      console.error(`[AIEvaluationEngine] Error evaluating session ${sessionId}:`, err);
      return false;
    }
  }

  public async evaluateSingleTopic(
    sessionId: string,
    questionId: string,
    questionText: string,
    order: number,
    rubric: KeyConceptRubric,
    turns: AIInterviewTurn[]
  ): Promise<boolean> {
    try {
      console.log(`[AIEvaluationEngine] Background grading question ${questionId} for session ${sessionId}`);

      const codeSnap = await adminDb
        .collection("interview_codes")
        .where("session_id", "==", sessionId)
        .limit(1)
        .get();

      if (codeSnap.empty) return false;
      const codeData = codeSnap.docs[0].data();
      const { org_id: orgId, job_id: jobId, interview_id: interviewId } = codeData;

      const sessionRef = adminDb.doc(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`
      );
      const sessDoc = await sessionRef.get();
      if (!sessDoc.exists) return false;

      const sessData = sessDoc.data()!;
      const candidateName: string = sessData.candidate_name || "Candidate";

      // Perform AI rubric evaluation for this single topic
      const topicEvaluation = await this.llm.evaluateSingleTopic(
        candidateName,
        questionId,
        questionText,
        order,
        rubric,
        turns
      );

      // Save question evaluation directly under session's question_evaluations subcollection
      const qEvalRef = sessionRef.collection("question_evaluations").doc(questionId);
      await qEvalRef.set(topicEvaluation, { merge: true });

      console.log(`[AIEvaluationEngine] Saved question evaluation for ${questionId}. Score: ${topicEvaluation.score}`);
      return true;
    } catch (err) {
      console.error(`[AIEvaluationEngine] Error grading single topic ${questionId}:`, err);
      return false;
    }
  }
}
