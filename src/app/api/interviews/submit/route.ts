import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";

interface SubmitPayload {
  orgId: string;
  jobId: string;
  interviewId: string;
  sessionId: string;
  answers: Record<string, any>;
  duration_seconds?: number;
}

export async function POST(req: Request) {
  try {
    // 1. Verify Authentication Token
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Missing or invalid authorization header" },
        { status: 401 },
      );
    }

    const token = authHeader.split("Bearer ")[1];
    let decodedToken;
    try {
      decodedToken = await adminAuth.verifyIdToken(token);
    } catch (err) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    // 2. Parse Payload
    const body = (await req.json()) as SubmitPayload;
    const { orgId, jobId, interviewId, sessionId, answers, duration_seconds } =
      body;

    if (!orgId || !jobId || !interviewId || !sessionId || !answers) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    // 3. Verify Session Ownership & State
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`,
    );
    const sessionDoc = await sessionRef.get();

    if (!sessionDoc.exists) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const sessionData = sessionDoc.data()!;

    if (sessionData.candidate_email !== decodedToken.email) {
      return NextResponse.json(
        { error: "Forbidden: Session owner mismatch" },
        { status: 403 },
      );
    }

    if (sessionData.status === "COMPLETED") {
      return NextResponse.json(
        { error: "Session is already completed" },
        { status: 400 },
      );
    }

    // 4. Hard-Stop Window Check — reject late submissions
    const scheduledEndStr = sessionData.scheduled_end ?? null;
    if (scheduledEndStr) {
      const scheduledEnd = new Date(scheduledEndStr);
      const SUBMISSION_LEEWAY_MS = 60 * 1000; // 1 minute for network latency
      if (
        !isNaN(scheduledEnd.getTime()) &&
        Date.now() > scheduledEnd.getTime() + SUBMISSION_LEEWAY_MS
      ) {
        // Update session status to reflect the missed window
        await sessionRef.update({
          status: "COMPLETED",
          completed_at: FieldValue.serverTimestamp(),
          updated_at: FieldValue.serverTimestamp(),
          window_expired: true,
        });
        return NextResponse.json(
          {
            error: "Interview window has closed. Submission rejected.",
            code: "window_closed",
          },
          { status: 400 },
        );
      }
    }

    // 4. Grade against Candidate's Immutable Snapshot
    const candidateSnapshot = sessionData.snapshot || [];
    const snapshotArray: any[] = [...candidateSnapshot];

    let verifiedScore = 0;
    let maxScore = 0;
    const scores: Record<string, number> = {};

    // 4a. Bulk Fetch Secrets
    const validRefs = snapshotArray
      .filter((q: any) => q.id && (q.type === "MCQ" || q.type === "MULTI_SELECT"))
      .map((q: any) =>
        adminDb.doc(
          `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions/${q.id}/grading/secret`
        )
      );

    const secretDocs =
      validRefs.length > 0 ? await adminDb.getAll(...validRefs) : [];

    // Map secret docs by question ID
    const secretsMap = new Map<string, string[]>();
    for (const sDoc of secretDocs) {
      if (sDoc.exists) {
        const qId = sDoc.ref.parent.parent?.id;
        if (qId) {
          secretsMap.set(qId, sDoc.data()?.correctAnswers || []);
        }
      }
    }

    // 4b. Grade Snapshot
    for (const snapshotItem of snapshotArray) {
      const qId = snapshotItem.id;
      const points = snapshotItem.points ?? 10;
      const qType = snapshotItem.type;

      maxScore += points;

      const candidateAnswer = answers[qId];
      const hasAnswer =
        candidateAnswer !== undefined &&
        candidateAnswer !== null &&
        candidateAnswer !== "";

      if (hasAnswer && (qType === "MCQ" || qType === "MULTI_SELECT")) {
        const correctAnswers = secretsMap.get(qId);

        if (correctAnswers) {
          if (qType === "MCQ") {
            if (correctAnswers.includes(candidateAnswer)) {
              verifiedScore += points;
              scores[qId] = points;
              snapshotItem.isCorrect = true;
            } else {
              scores[qId] = 0;
              snapshotItem.isCorrect = false;
            }
          } else if (qType === "MULTI_SELECT") {
            const selectedAnswers: string[] = Array.isArray(candidateAnswer)
              ? candidateAnswer
              : [candidateAnswer];

            const totalCorrect = correctAnswers.length;
            if (totalCorrect > 0) {
              let correctSelections = 0;
              let incorrectSelections = 0;

              for (const ans of selectedAnswers) {
                if (correctAnswers.includes(ans)) {
                  correctSelections++;
                } else {
                  incorrectSelections++;
                }
              }

              // Multi-select robust partial credit algorithm
              const pointsPerAnswer = points / totalCorrect;
              let qScore =
                correctSelections * pointsPerAnswer -
                incorrectSelections * pointsPerAnswer;

              qScore = Math.max(0, Math.min(points, qScore));
              qScore = Math.round(qScore * 10) / 10; // Avoid floating point chaos

              verifiedScore += qScore;
              scores[qId] = qScore;
              snapshotItem.isCorrect = qScore === points;
            } else {
              scores[qId] = 0;
              snapshotItem.isCorrect = false;
            }
          }
        } else {
          // Secret missing: fallback to graceful 0
          scores[qId] = 0;
          snapshotItem.isCorrect = false;
        }
      } else {
        // No answer provided or manual-grade type
        scores[qId] = 0;
        if (qType === "MCQ" || qType === "MULTI_SELECT") {
          snapshotItem.isCorrect = false;
        } else {
          snapshotItem.isCorrect = null;
        }
      }
    }

    // 5. Calculate Final Risk Score based on Telemetry
    let riskScore = 0;
    const riskEvents = sessionData.risk_events || [];
    if (riskEvents.length > 0) {
      // Very basic scoring heuristic. Can be tweaked later.
      const weights: Record<string, number> = {
        HIGH: 20,
        MEDIUM: 10,
        LOW: 5,
      };

      let totalPenalty = 0;
      for (const event of riskEvents) {
        const sev = event.severity?.toUpperCase() || "MEDIUM";
        totalPenalty += weights[sev] || 10;
      }

      // Cap risk at 100%
      riskScore = Math.min(100, totalPenalty);
    }

    // 6. Securely Update the Database
    await sessionRef.update({
      status: "COMPLETED",
      completed_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
      answers: answers,
      snapshot: snapshotArray,
      scores: scores,
      verified_score: verifiedScore,
      max_score: maxScore,
      is_graded: true,
      duration: duration_seconds ?? null,
      risk_score: riskScore,
    });

    return NextResponse.json({
      success: true,
      score: verifiedScore,
      maxScore,
      riskScore,
    });
  } catch (error: any) {
    console.error("Submit API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
