import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { generateCallbackSignature } from "@/lib/utils/security";
import { CompilerFactory } from "@/lib/compiler/engine-factory";
import { SessionUpdater } from "@/lib/compiler/session-updater";
import crypto from "crypto";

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

    if (!orgId || !jobId || !interviewId || !sessionId || !questionId || !lang || !code) {
      return NextResponse.json({ error: "Missing fields" }, { status: 400 });
    }

    // 3. Session and Permission Checks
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

    // 4. SERVER-SIDE BUSY CHECK (Security Guard)
    const questionMeta = sessionData.answers?.[questionId]?.meta;
    if (questionMeta?.is_evaluating === true) {
      return NextResponse.json({ 
        error: "An execution for this question is already in progress. Please wait." 
      }, { status: 429 });
    }

    // 5. Rate Limiting (Simple 5s cooldown)
    const lastSubmitAt = questionMeta?.last_submit_at;
    if (lastSubmitAt && (Date.now() - new Date(lastSubmitAt).getTime() < 5000)) {
       return NextResponse.json({ error: "Please wait 5 seconds between runs" }, { status: 429 });
    }

    // 6. Prepare Execution
    const requestId = crypto.randomUUID();
    const signature = generateCallbackSignature(sessionId, questionId);
    
    const engine = CompilerFactory.getEngine();
    const updater = new SessionUpdater(orgId, jobId, interviewId, sessionId);

    // 7. Trigger Execution (Async)
    const result = await engine.execute({
      language: lang,
      code: code,
      isSubmit: isSubmit || false,
      requestId: requestId,
      metadata: {
        orgId, jobId, interviewId, sessionId, questionId,
        signature
      }
    });

    // 8. Update Firestore state to PENDING/EVALUATING
    await updater.markAsEvaluating(questionId, requestId);

    // Log the submission time
    await sessionRef.update({
       [`answers.${questionId}.meta.last_submit_at`]: new Date().toISOString(),
    });

    return NextResponse.json({ 
      success: true, 
      status: "PENDING",
      token: requestId 
    });

  } catch (error: any) {
    console.error("Execute API Error:", error);
    return NextResponse.json({ 
      error: error.message || "Internal Server Error" 
    }, { status: 500 });
  }
}
