import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { generateCallbackSignature } from "@/lib/utils/security";

const JUDGE0_API_URL = process.env.JUDGE0_API_URL || "https://judge0-ce.p.rapidapi.com/submissions";
const JUDGE0_API_KEY = process.env.JUDGE0_API_KEY || "";
const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://intelli-proctor-web.vercel.app";

// Map our internal keys to Judge0 IDs
const LANG_MAPPING: Record<string, number> = {
  python: 71, // Python 3
  cpp: 54,    // C++ (GCC 9.2.0)
  java: 62,   // Java (OpenJDK 13.0.1)
  javascript: 63, // Node.js 12.14.0
};

export async function POST(req: Request) {
  try {
    // 1. Verify Authentication
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.split("Bearer ")[1];
    const decodedToken = await adminAuth.verifyIdToken(token);

    // 2. Parse Payload
    const body = await req.json();
    const { orgId, jobId, interviewId, sessionId, questionId, lang, code, isSubmit } = body;

    if (!sessionId || !questionId || !lang || !code) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    // 3. Security Checks
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`
    );
    const sessionDoc = await sessionRef.get();
    if (!sessionDoc.exists) return NextResponse.json({ error: "Session not found" }, { status: 404 });
    
    const sessionData = sessionDoc.data()!;
    if (sessionData.candidate_email !== decodedToken.email) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (sessionData.status !== "IN_PROGRESS") {
      return NextResponse.json({ error: "Interview is not in progress" }, { status: 403 });
    }

    // 4. Rate Limiting (Simple 5s cooldown)
    const lastSubmitAt = sessionData.answers?.[questionId]?.meta?.last_submit_at;
    if (lastSubmitAt && (Date.now() - new Date(lastSubmitAt).getTime() < 5000)) {
       return NextResponse.json({ error: "Please wait 5 seconds between submissions" }, { status: 429 });
    }

    // 5. Prepare Judge0 Request
    const sig = generateCallbackSignature(sessionId, questionId);
    const callbackUrl = `${APP_URL}/api/interviews/callback?orgId=${orgId}&jobId=${jobId}&interviewId=${interviewId}&sessionId=${sessionId}&questionId=${questionId}&sig=${sig}&submit=${isSubmit}`;

    const judge0Payload = {
      source_code: Buffer.from(code).toString("base64"),
      language_id: LANG_MAPPING[lang] || 71,
      callback_url: callbackUrl,
      // In a real scenario, you'd fetch test cases from the question bank here
      stdin: Buffer.from("").toString("base64"), 
    };

    // 6. Submit to Judge0
    const judgeRes = await fetch(`${JUDGE0_API_URL}?base64_encoded=true&wait=false`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-RapidAPI-Key": JUDGE0_API_KEY,
        "X-RapidAPI-Host": "judge0-ce.p.rapidapi.com",
      },
      body: JSON.stringify(judge0Payload),
    });

    if (!judgeRes.ok) {
       const errText = await judgeRes.text();
       console.error("Judge0 Error:", errText);
       return NextResponse.json({ error: "Execution service unavailable" }, { status: 503 });
    }

    const { token: judgeToken } = await judgeRes.json();

    // 7. Update Firestore state to EVALUATING
    await sessionRef.update({
      [`answers.${questionId}.meta.status`]: "EVALUATING",
      [`answers.${questionId}.meta.is_evaluating`]: true,
      [`answers.${questionId}.meta.last_submit_at`]: new Date().toISOString(),
      [`answers.${questionId}.meta.last_token`]: judgeToken,
    });

    return NextResponse.json({ success: true, token: judgeToken });

  } catch (error: any) {
    console.error("Execute API Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
