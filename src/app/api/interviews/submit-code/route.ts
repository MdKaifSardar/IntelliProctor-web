import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";

interface SubmitCodePayload {
  orgId: string;
  jobId: string;
  interviewId: string;
  sessionId: string;
  questionId: string;
  lang: string;
  code: string;
}

export async function POST(req: Request) {
  try {
    // 1. Verify Authentication Token
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Missing or invalid authorization header" },
        { status: 401 }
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
    const body = (await req.json()) as SubmitCodePayload;
    const { orgId, jobId, interviewId, sessionId, questionId, lang, code } = body;

    if (!orgId || !jobId || !interviewId || !sessionId || !questionId || !lang || !code) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // 3. Verify Session Ownership
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`
    );
    const sessionDoc = await sessionRef.get();

    if (!sessionDoc.exists) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const sessionData = sessionDoc.data()!;

    if (sessionData.candidate_email !== decodedToken.email) {
      return NextResponse.json(
        { error: "Forbidden: Session owner mismatch" },
        { status: 403 }
      );
    }

    // 4. [DUMMY] Simulate Grading
    // In a real scenario, this would call the Compiler Engine (Phase 6)
    const score = Math.floor(Math.random() * 41) + 60; // Random score between 60 and 100 for dummy success
    const logs = `>> Compiling ${lang}...\n>> Running test cases...\n>> Test Case 1: PASSED\n>> Test Case 2: PASSED\n>> Execution successful.\n>> Score: ${score}%`;

    const newEvaluation = {
      lang,
      code,
      score,
      logs,
      timestamp: new Date().toISOString(),
    };

    // 5. Update Session Document
    const existingAnswers = sessionData.answers || {};
    const existingQ = existingAnswers[questionId] || { type: "CODE", active_work: [], evaluations: [] };

    // Update or add to evaluations
    const evaluations = existingQ.evaluations || [];
    const langIndex = evaluations.findIndex((e: any) => e.lang === lang);
    if (langIndex !== -1) {
      evaluations[langIndex] = newEvaluation;
    } else {
      evaluations.push(newEvaluation);
    }

    // Determine best evaluation
    let bestEval = existingQ.best_evaluation || null;
    let maxScore = existingQ.final_score || 0;

    for (const e of evaluations) {
      if (e.score >= maxScore) {
        maxScore = e.score;
        bestEval = e;
      }
    }

    const updatedQ = {
      ...existingQ,
      type: "CODE",
      evaluations,
      best_evaluation: bestEval,
      final_score: maxScore,
      updated_at: new Date().toISOString(),
    };

    await sessionRef.update({
      [`answers.${questionId}`]: updatedQ,
      updated_at: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      score,
      logs,
    });
  } catch (error: any) {
    console.error("Submit Code API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
