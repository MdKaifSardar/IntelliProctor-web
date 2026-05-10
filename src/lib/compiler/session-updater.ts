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
  async markAsEvaluating(questionId: string, token: string, code?: string) {
    const updatePayload: any = {
      [`answers.${questionId}.meta.is_evaluating`]: true,
      [`answers.${questionId}.meta.active_token`]: token,
      [`answers.${questionId}.meta.status`]: "PENDING",
      [`answers.${questionId}.meta.evaluation_started_at`]: new Date().toISOString(),
      updated_at: FieldValue.serverTimestamp(),
    };

    if (code !== undefined) {
      updatePayload[`answers.${questionId}.meta.pending_code`] = code;
    }

    await this.sessionRef.update(updatePayload);
  }

  async updateMeta(questionId: string, payload: any) {
    await this.sessionRef.update(payload);
  }

  async saveCode(questionId: string, code: string) {
    await this.sessionRef.update({
      [`answers.${questionId}.meta.pending_code`]: code,
      updated_at: FieldValue.serverTimestamp(),
    });
  }

  /**
   * Processes the execution result and updates Firestore.
   */
  async applyResult(questionId: string, result: StandardExecutionResult, isSubmit: boolean) {
    const sessionDoc = await this.sessionRef.get();
    if (!sessionDoc.exists) throw new Error("Session not found");
    
    const data = sessionDoc.data()!;
    const activeToken = data.answers?.[questionId]?.meta?.active_token;

    // TOKEN LOCK CHECK
    if (result.token && activeToken && result.token !== activeToken) {
      console.warn(`[TokenLock] Rejecting stale callback for session ${this.sessionId}.`);
      return false;
    }

    // --- HARNESS PARSING ---
    let testResults = result.testResults || [];
    let formattedLogs = "";
    let finalScore = result.exitCode === 0 ? 100 : 0;

    const rawOutput = result.stdout || "";
    const MARKER_START = "<<<INTELLI_RESULT_START>>>";
    const MARKER_END = "<<<INTELLI_RESULT_END>>>";

    if (rawOutput.includes(MARKER_START)) {
      try {
        const startIdx = rawOutput.indexOf(MARKER_START) + MARKER_START.length;
        const endIdx = rawOutput.indexOf(MARKER_END);
        const jsonStr = rawOutput.substring(startIdx, endIdx).trim();
        testResults = JSON.parse(jsonStr);

        // Calculate score based on test cases
        const total = testResults.length;
        const passed = testResults.filter((r: any) => r.passed).length;
        finalScore = total > 0 ? Math.round((passed / total) * 100) : (result.exitCode === 0 ? 100 : 0);

        // Build a professional log for the candidate
        formattedLogs += `[SYSTEM] Initiating execution...\n`;
        formattedLogs += `[SYSTEM] Running ${total} test cases...\n\n`;
        
        testResults.forEach((res: any, i: number) => {
          const status = res.passed ? "✅ [PASS]" : "❌ [FAIL]";
          formattedLogs += `${status} Test Case #${i + 1}\n`;
          if (!res.passed && res.error) {
             formattedLogs += `   |-> ⚠️ Runtime Error: ${res.error}\n`;
          }
        });
        
        formattedLogs += `\n================================\n`;
        formattedLogs += `FINAL STATUS: ${finalScore === 100 ? 'SUCCESS' : 'FAILURE'}\n`;
        formattedLogs += `SCORE: ${finalScore}/100\n`;
        formattedLogs += `TESTS: ${passed}/${total} passed\n`;
        formattedLogs += `================================\n`;

        // REDACTION: Only save the status data for the database record.
        // Stripping 'input', 'expected', and 'actual' to prevent cheating.
        testResults = testResults.map((res: any) => ({
          id: res.id,
          passed: res.passed,
          error: res.error,
        }));

      } catch (err) {
        console.error("Failed to parse harness results:", err);
        formattedLogs = `[SYSTEM ERROR] Failed to parse execution results.\n\nRAW OUTPUT:\n${rawOutput.substring(0, 2000)}`;
      }
    } else {
      // Compilation errors or crashes without markers
      if (result.stderr || result.stdout) {
        formattedLogs = `[EXECUTION ERROR / CRASH]\n\n${(result.stdout + "\n" + result.stderr).trim() || "No output captured."}`;
      } else {
        formattedLogs = `[SYSTEM ERROR] Code execution failed without producing output. Ensure your code compiles and runs within limits.`;
      }
    }

    const pendingCode = data.answers?.[questionId]?.meta?.pending_code;

    const newEval: any = {
      type: isSubmit ? "SUBMIT" : "RUN",
      score: finalScore,
      logs: formattedLogs,
      testResults,
      time: result.time,
      memory: result.memory,
      timestamp: new Date().toISOString(),
      token: result.token,
    };

    if (pendingCode) {
      newEval.code = pendingCode;
    }

    const updatePayload: any = {
      [`answers.${questionId}.meta.is_evaluating`]: false,
      [`answers.${questionId}.meta.status`]: result.status,
      [`answers.${questionId}.meta.last_result`]: {
        status: result.status,
        time: result.time,
        memory: result.memory,
        score: finalScore,
      },
      updated_at: FieldValue.serverTimestamp(),
    };

    updatePayload[`answers.${questionId}.evaluations`] = FieldValue.arrayUnion(newEval);

    if (isSubmit) {
      const currentBest = data.answers?.[questionId]?.final_score || 0;
      if (finalScore >= currentBest) {
        updatePayload[`answers.${questionId}.best_evaluation`] = newEval;
        updatePayload[`answers.${questionId}.final_score`] = finalScore;
      }
    }

    await this.sessionRef.update(updatePayload);
    return true;
  }
}
