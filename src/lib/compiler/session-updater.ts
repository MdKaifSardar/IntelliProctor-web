import { adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";
import { StandardExecutionResult } from "./compiler.interface";

/**
 * High-cohesion utility for managing Interview Session database updates.
 * Handles Busy Flags, Token Locks, and Result persistence.
 */
export class SessionUpdater {
  private readonly orgId: string;
  private readonly jobId: string;
  private readonly interviewId: string;
  private readonly sessionId: string;

  constructor(orgId: string, jobId: string, interviewId: string, sessionId: string) {
    this.orgId = orgId;
    this.jobId = jobId;
    this.interviewId = interviewId;
    this.sessionId = sessionId;
  }

  private get sessionRef() {
    return adminDb.doc(
      `organizations/${this.orgId}/jobs/${this.jobId}/interviews/${this.interviewId}/sessions/${this.sessionId}`
    );
  }

  /**
   * Sets the 'is_evaluating' flag and the 'active_token' for a question.
   * This is our "Server-Side Busy Check" and "Token Lock" initialization.
   */
  async markAsEvaluating(questionId: string, token: string) {
    await this.sessionRef.update({
      [`answers.${questionId}.meta.is_evaluating`]: true,
      [`answers.${questionId}.meta.active_token`]: token,
      [`answers.${questionId}.meta.status`]: "PENDING",
      updated_at: FieldValue.serverTimestamp(),
    });
  }

  /**
   * Processes the execution result and updates Firestore.
   * Only proceeds if the incoming token matches the 'active_token'.
   */
  async applyResult(questionId: string, result: StandardExecutionResult, isSubmit: boolean) {
    const sessionDoc = await this.sessionRef.get();
    if (!sessionDoc.exists) throw new Error("Session not found");
    
    const data = sessionDoc.data()!;
    const activeToken = data.answers?.[questionId]?.meta?.active_token;

    // TOKEN LOCK CHECK
    if (result.token && activeToken && result.token !== activeToken) {
      console.warn(`[TokenLock] Rejecting stale callback for session ${this.sessionId}. Incoming: ${result.token}, Expected: ${activeToken}`);
      return false; // Stale result
    }

    const logs = (result.stdout + "\n" + result.stderr).trim() || result.compile_output || "";
    
    // Simple scoring: exitCode 0 = 100%, else 0%
    const score = result.exitCode === 0 ? 100 : 0;

    const newEval = {
      type: isSubmit ? "SUBMIT" : "RUN",
      score,
      logs,
      time: result.time,
      memory: result.memory,
      timestamp: new Date().toISOString(),
      token: result.token,
    };

    const updatePayload: any = {
      [`answers.${questionId}.meta.is_evaluating`]: false,
      [`answers.${questionId}.meta.status`]: result.status,
      [`answers.${questionId}.meta.last_result`]: {
        status: result.status,
        time: result.time,
        memory: result.memory,
        score,
      },
      updated_at: FieldValue.serverTimestamp(),
    };

    // Add to evaluations history
    updatePayload[`answers.${questionId}.evaluations`] = FieldValue.arrayUnion(newEval);

    // Update best evaluation if this is a submission
    if (isSubmit) {
      const currentBest = data.answers?.[questionId]?.final_score || 0;
      if (score >= currentBest) {
        updatePayload[`answers.${questionId}.best_evaluation`] = newEval;
        updatePayload[`answers.${questionId}.final_score`] = score;
      }
    }

    await this.sessionRef.update(updatePayload);
    return true;
  }
}
