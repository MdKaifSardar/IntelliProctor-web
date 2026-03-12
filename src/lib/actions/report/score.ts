"use server";

import { adminDb } from "@/lib/db/db";
import { requireRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface ScoreSessionData {
  interviewScore: number;
}

export async function scoreSession(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  scores: Record<string, number>,
): Promise<ActionResult<ScoreSessionData>> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const ref = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`,
    );

    // 1. Fetch Session Snapshot
    const sessionDoc = await ref.get();
    if (!sessionDoc.exists) {
      return { success: false, error: "Session not found" };
    }

    const sessionData = sessionDoc.data()!;
    const snapshot = sessionData.snapshot || [];

    // 2. Validate and Clamp Scores
    let totalAchieved = 0;
    let totalPossible = 0;
    const validatedScores: Record<string, number> = {};

    for (const question of snapshot) {
      const qId = question.id;
      if (!qId) continue;

      const maxPts = question.points ?? 10;
      totalPossible += maxPts;

      // Only grade if provided; else 0
      if (scores[qId] !== undefined) {
        // Clamp score between 0 and max points
        let pts = scores[qId];
        pts = Math.max(0, Math.min(maxPts, pts));
        validatedScores[qId] = pts;
        totalAchieved += pts;
      }
    }

    // 3. Calculate Final Percentage
    const interviewScore =
      totalPossible > 0 ? Math.round((totalAchieved / totalPossible) * 100) : 0;

    // 4. Securely Update
    await ref.update({
      scores: validatedScores,
      interview_score: interviewScore,
      updated_at: FieldValue.serverTimestamp(),
    });

    return { success: true, data: { interviewScore } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save feedback";
    return { success: false, error: msg };
  }
}
