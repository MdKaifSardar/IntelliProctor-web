import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";
import { evaluateTextAnswer } from "@/lib/ai/grader";
import { revalidateTag } from "next/cache";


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

    // 4a. Fetch Session-Specific Secrets (Zero-Cheat Snapshot)
    const secretRef = sessionRef.collection("grading").doc("secret");
    const secretSnap = await secretRef.get();

    if (!secretSnap.exists) {
      return NextResponse.json(
        { error: "Session grading metadata not found. Please contact support." },
        { status: 500 }
      );
    }

    const gradingSnapshotMap = secretSnap.data()?.questions || {};

    // 5. Merge Answers and Calculate Scores
    const finalAnswers = { ...(sessionData.answers || {}) };
    let verifiedScore = 0;
    let maxScore = 0;
    const scores: Record<string, number> = {};
    
    const gradingPromises: Promise<void>[] = [];
    
    for (const snapshotItem of snapshotArray) {
      const qId = snapshotItem.id;
      const points = snapshotItem.points ?? 10;
      const qType = snapshotItem.type;
      maxScore += points;

      const incomingAnswer = answers[qId];
      
      // 5a. Universal "Early Return" for Skipped Questions
      const hasAnswer = (
        incomingAnswer !== undefined && 
        incomingAnswer !== null && 
        incomingAnswer !== "" && 
        (!Array.isArray(incomingAnswer) || incomingAnswer.length > 0)
      );
      
      if (!hasAnswer && qType !== "CODE") {
        scores[qId] = 0; // Auto-fail skipped questions
        if (qType === "TEXT") {
          finalAnswers[qId] = { text: "", ai_score: 0, ai_feedback: "Candidate skipped this question. Auto-scored as 0." };
        } else {
          finalAnswers[qId] = incomingAnswer || "";
        }
        continue;
      }

      if (qType === "CODE") {
        // Merge Logic for Coding Questions
        const existing = finalAnswers[qId] || { type: "CODE", active_work: [], evaluations: [] };
        const merged = {
          ...existing,
          active_work: incomingAnswer?.active_work || existing.active_work || [],
          // Preserve evaluations (only updated via specific Submit Language calls)
        };
        
        finalAnswers[qId] = merged;

        // Grade based on best_evaluation
        if (merged.best_evaluation) {
          const qScore = ((merged.best_evaluation.score ?? 0) / 100) * points;
          verifiedScore += qScore;
          scores[qId] = qScore;
        } else {
          scores[qId] = 0;
        }
      } else if (qType === "TEXT") {
        // 5b. Parallel AI Text Evaluation
        finalAnswers[qId] = { text: incomingAnswer }; // Placeholder
        
        const aiGradingPromise = evaluateTextAnswer(snapshotItem.text, incomingAnswer, points);
        
        // 15-second timeout for AI grading to prevent hanging the submission
        const timeoutPromise = new Promise<any>((resolve) => 
          setTimeout(() => resolve({ 
            score: null, 
            feedback: "AI Grading timed out. Pending manual review." 
          }), 15000)
        );

        gradingPromises.push(
          Promise.race([aiGradingPromise, timeoutPromise]).then((result) => {
            if (result.score !== null) {
              verifiedScore += result.score;
              scores[qId] = result.score;
            } else {
              scores[qId] = null as any; // Represents "Pending Review"
            }
            finalAnswers[qId] = {
              text: incomingAnswer,
              ai_score: result.score,
              ai_feedback: result.feedback
            };
          })
        );
      } else {
        // Simple overwrite for MCQ/Multi-select
        finalAnswers[qId] = incomingAnswer;

        // Existing Grading Logic for MCQ/Multi-select
        const questionSecrets = gradingSnapshotMap[qId] || {};
        const correctAnswers = questionSecrets.correctAnswers;
        if (correctAnswers) {
          if (qType === "MCQ") {
            if (correctAnswers.includes(incomingAnswer)) {
              verifiedScore += points;
              scores[qId] = points;
            } else {
              scores[qId] = 0;
            }
          } else if (qType === "MULTI_SELECT") {
            const selectedAnswers: string[] = Array.isArray(incomingAnswer) ? incomingAnswer : [incomingAnswer];
            const totalCorrect = correctAnswers.length;
            if (totalCorrect > 0) {
              let correctSelections = 0;
              let incorrectSelections = 0;
              for (const ans of selectedAnswers) {
                if (correctAnswers.includes(ans)) correctSelections++;
                else incorrectSelections++;
              }
              const pointsPerAnswer = points / totalCorrect;
              let qScore = correctSelections * pointsPerAnswer - incorrectSelections * pointsPerAnswer;
              qScore = Math.max(0, Math.min(points, qScore));
              qScore = Math.round(qScore * 10) / 10;
              verifiedScore += qScore;
              scores[qId] = qScore;
            }
          }
        } else {
           // Fallback if no correct answers defined
           scores[qId] = 0;
        }
      }
    }

    // Await all background grading
    await Promise.all(gradingPromises);

    // Final numeric cleanup
    verifiedScore = Math.round(verifiedScore * 100) / 100;

    // 6. Calculate Final Risk Score based on Telemetry
    let riskScore = 0;
    const riskEvents = sessionData.risk_events || [];
    if (riskEvents.length > 0) {
      const weights: Record<string, number> = { HIGH: 20, MEDIUM: 10, LOW: 5 };
      let totalPenalty = 0;
      for (const event of riskEvents) {
        const sev = event.severity?.toUpperCase() || "MEDIUM";
        totalPenalty += weights[sev] || 10;
      }
      riskScore = Math.min(100, totalPenalty);
    }

    // 7. Securely Update the Database
    await sessionRef.update({
      status: "COMPLETED",
      completed_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
      answers: finalAnswers,
      snapshot: snapshotArray,
      scores: scores,
      verified_score: verifiedScore,
      max_score: maxScore,
      is_graded: true,
      duration: duration_seconds ?? null,
      risk_score: riskScore,
    });

    try {
      // @ts-ignore - Environment type mismatch for revalidateTag
      revalidateTag(`sessions-${interviewId}`);
    } catch (e) {
      console.error("Failed to revalidate sessions cache:", e);
    }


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
