import { adminAuth, adminDb } from "@/lib/db/db";
import { NextResponse } from "next/server";

/**
 * Targeted endpoint for the Flutter IDE to poll for execution results.
 * Returns only the answer metadata for a specific question to save bandwidth.
 */
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const orgId = searchParams.get("orgId");
    const jobId = searchParams.get("jobId");
    const interviewId = searchParams.get("interviewId");
    const sessionId = searchParams.get("sessionId");
    const questionId = searchParams.get("questionId");

    if (!orgId || !jobId || !interviewId || !sessionId || !questionId) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    // 1. Verify Auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.split("Bearer ")[1];
    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(token);
    } catch (err) {
      return NextResponse.json({ error: "Invalid token" }, { status: 401 });
    }

    // 2. Fetch targeted question data from Firestore
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`
    );
    const sessionDoc = await sessionRef.get();

    if (!sessionDoc.exists) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const data = sessionDoc.data();
    const answer = data?.answers?.[questionId];

    if (!answer) {
      return NextResponse.json({ error: "Question answer not found" }, { status: 404 });
    }

    // 3. Redact sensitive data for SUBMIT evaluations (Zero-Knowledge Submission)
    const rawEvaluations = answer.evaluations || [];
    const evaluations = rawEvaluations.map((ev: any) => {
      if (ev.type === "SUBMIT") {
        return {
          ...ev,
          logs: "[SUBMISSION MODE] Detailed logs hidden for security.",
          testResults: (ev.testResults || []).map((res: any) => ({
            id: res.id,
            passed: res.passed,
            input: null,
            actual: null,
            expected: null,
            error: res.passed ? null : res.error // Keep errors for UX
          }))
        };
      }
      return ev;
    });

    // Return only the minimal fields needed for the Terminal feedback loop
    return NextResponse.json({
      meta: answer.meta || {},
      evaluations: evaluations,
      // We don't return the code (active_work) to save bandwidth during polling
    });
  } catch (error: any) {
    console.error("Session answers poll error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
