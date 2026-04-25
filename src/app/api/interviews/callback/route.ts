import { NextResponse } from "next/server";
import { adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";
import { verifyCallbackSignature } from "@/lib/utils/security";

export async function POST(req: Request) {
  try {
    const url = new URL(req.url);
    const orgId = url.searchParams.get("orgId");
    const jobId = url.searchParams.get("jobId");
    const interviewId = url.searchParams.get("interviewId");
    const sessionId = url.searchParams.get("sessionId");
    const questionId = url.searchParams.get("questionId");
    const sig = url.searchParams.get("sig");
    const isSubmission = url.searchParams.get("submit") === "true";

    if (!orgId || !jobId || !interviewId || !sessionId || !questionId || !sig) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    // 1. Verify Signature
    if (!verifyCallbackSignature(sessionId, questionId, sig)) {
      console.error("Invalid callback signature detected!");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 2. Parse Judge0 Result
    const payload = await req.json();
    const { status, stdout, stderr, compile_output, time, memory, language_id } = payload;

    // 3. Map Judge0 Status to Internal Status
    let internalStatus = "SUCCESS";
    if (status.id === 6) internalStatus = "COMPILATION_ERROR";
    else if (status.id === 5) internalStatus = "RUNTIME_ERROR"; // TLE
    else if (status.id >= 7) internalStatus = "RUNTIME_ERROR";

    // 4. Decode Outputs (Judge0 returns Base64 if configured, or plain text)
    const decode = (str: string | null) => {
      if (!str) return "";
      try {
        return Buffer.from(str, "base64").toString("utf-8");
      } catch (e) {
        return str; // Fallback if not base64
      }
    };

    const logs = internalStatus === "COMPILATION_ERROR" 
      ? decode(compile_output) 
      : (decode(stdout) + "\n" + decode(stderr)).trim();

    // 5. Calculate Score (Simple logic for now: status 3 = 100%, else 0% or partial)
    // In a production app, we would loop through test cases here.
    const score = status.id === 3 ? 100 : 0;

    // 6. Update Firestore
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`
    );
    
    const sessionDoc = await sessionRef.get();
    if (!sessionDoc.exists) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    const sessionData = sessionDoc.data()!;

    const updatePayload: any = {
      [`answers.${questionId}.meta.status`]: internalStatus,
      [`answers.${questionId}.meta.is_evaluating`]: false,
      [`answers.${questionId}.meta.last_result`]: {
         status: internalStatus,
         time,
         memory,
         score
      },
      updated_at: FieldValue.serverTimestamp(),
    };

    const newEval = {
      type: isSubmission ? "SUBMIT" : "RUN",
      lang_id: language_id,
      score,
      logs,
      time,
      memory,
      timestamp: new Date().toISOString(),
    };

    updatePayload[`answers.${questionId}.evaluations`] = FieldValue.arrayUnion(newEval);

    if (isSubmission) {
      // Best Score Logic (Only for SUBMIT)
      const currentBest = sessionData.answers?.[questionId]?.final_score || 0;
      if (score >= currentBest) {
        updatePayload[`answers.${questionId}.best_evaluation`] = newEval;
        updatePayload[`answers.${questionId}.final_score`] = score;
      }
    }

    await sessionRef.update(updatePayload);

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Judge0 Callback Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
