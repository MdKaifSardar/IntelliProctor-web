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

    // 4. Fetch Master Questions and Build Snapshot + Evaluate Score
    const questionsSnap = await adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
      )
      .orderBy("order", "asc")
      .get();

    const snapshotArray: any[] = [];
    let verifiedScore = 0;
    let maxScore = 0;
    const scores: Record<string, number> = {};

    for (const qDoc of questionsSnap.docs) {
      const qData = qDoc.data();
      const points = qData.points ?? 10;

      // Build safe snapshot for candidate
      const snapshotItem: any = {
        id: qDoc.id,
        type: qData.type,
        text: qData.text,
        options: qData.options ?? null,
        codeLanguage: qData.codeLanguage ?? null,
        points: points,
        order: qData.order,
        isCorrect: null, // Will be updated if gradable
      };

      // Max score includes all questions (even text/code which might need manual grading later)
      // but for auto-score, we just track auto gradable parts or max overall
      maxScore += points;

      // Grade if candidate gave an answer AND it's an auto-gradable type
      const candidateAnswer = answers[qDoc.id];
      if (
        candidateAnswer !== undefined &&
        candidateAnswer !== null &&
        candidateAnswer !== ""
      ) {
        if (qData.type === "MCQ" || qData.type === "MULTI_SELECT") {
          // Fetch secure correct answer
          const secretDoc = await qDoc.ref
            .collection("grading")
            .doc("secret")
            .get();
          if (secretDoc.exists) {
            const secretData = secretDoc.data()!;
            const correctAnswers: string[] = secretData.correctAnswers || [];

            if (qData.type === "MCQ") {
              if (correctAnswers.includes(candidateAnswer)) {
                const qScore = points;
                verifiedScore += qScore;
                scores[qDoc.id] = qScore;
                snapshotItem.isCorrect = true;
              } else {
                scores[qDoc.id] = 0;
                snapshotItem.isCorrect = false;
              }
            } else if (qData.type === "MULTI_SELECT") {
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

                // Exact match logic matching frontend: must contain all correct answers and NO extra incorrect answers
                if (
                  correctSelections === totalCorrect &&
                  incorrectSelections === 0
                ) {
                  const qScore = points;
                  verifiedScore += qScore;
                  scores[qDoc.id] = qScore;
                  snapshotItem.isCorrect = true;
                } else {
                  scores[qDoc.id] = 0;
                  snapshotItem.isCorrect = false;
                }
              } else {
                scores[qDoc.id] = 0;
                snapshotItem.isCorrect = false;
              }
            }
          } else {
            // Secret missing
            scores[qDoc.id] = 0;
            snapshotItem.isCorrect = false;
          }
        } else {
          // Non-gradable or no answer, still set to 0 for consistency
          scores[qDoc.id] = 0;
          snapshotItem.isCorrect = null;
        }
      } else {
        // No answer provided
        scores[qDoc.id] = 0;
        if (qData.type === "MCQ" || qData.type === "MULTI_SELECT") {
          snapshotItem.isCorrect = false;
        } else {
          snapshotItem.isCorrect = null;
        }
      }

      snapshotArray.push(snapshotItem);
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
