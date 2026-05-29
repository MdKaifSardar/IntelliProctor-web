import { NextResponse } from "next/server";
import { verifyCallbackSignature } from "@/lib/utils/security";
import { CompilerFactory } from "@/lib/compiler/engine-factory";
import { SessionUpdater } from "@/lib/compiler/session-updater";

export async function POST(req: Request) {
  try {
    // 1. Parse the Body first to access extra_params
    const payload = await req.json();
    const meta = payload.extra_params || {};

    const url = new URL(req.url);
    
    // Extract metadata from URL (preferred) or Body (fallback for fixed-URL services)
    const orgId = url.searchParams.get("orgId") || meta.orgId;
    const jobId = url.searchParams.get("jobId") || meta.jobId;
    const interviewId = url.searchParams.get("interviewId") || meta.interviewId;
    const sessionId = url.searchParams.get("sessionId") || meta.sessionId;
    const questionId = url.searchParams.get("questionId") || meta.questionId;
    const lang = url.searchParams.get("lang") || meta.lang; // Robust lang tracking
    const sig = url.searchParams.get("sig") || meta.signature;
    const isSubmission = (url.searchParams.get("submit") === "true") || (meta.isSubmit === true) || (meta.isSubmit === "true");

    if (!orgId || !jobId || !interviewId || !sessionId || !questionId || !sig) {
      console.error("[Callback Error] Missing metadata. URL Params:", Object.fromEntries(url.searchParams), "Body Meta:", meta);
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    // 2. Verify Security Signature
    if (!verifyCallbackSignature(sessionId, questionId, sig)) {
      console.error("[Security] Invalid callback signature detected!");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // 3. Parse Compiler Results
    const parser = CompilerFactory.getParser(payload);
    const standardResult = parser.parse(payload);

    // 4. Update Firestore using SessionUpdater (With Rescue Catch)
    const updater = new SessionUpdater(orgId, jobId, interviewId, sessionId);
    
    try {
      const updated = await updater.applyResult(questionId, standardResult, isSubmission, lang);
      
      if (!updated) {
        // Result was likely stale (failed token lock)
        return NextResponse.json({ success: true, message: "Ignored stale result" });
      }

      return NextResponse.json({ success: true });
    } catch (applyError) {
      console.error("[CallbackRescue] Failed to apply execution result:", applyError);
      
      // EMERGENCY UNLOCK: Attempt to free the session even if applying failed
      await updater.updateMeta(questionId, {
        [`answers.${questionId}.meta.is_evaluating`]: false,
        [`answers.${questionId}.meta.status`]: "CALLBACK_ERROR",
      });

      return NextResponse.json({ 
        error: "Failed to process results. Deadlock avoided." 
      }, { status: 500 });
    }

    return NextResponse.json({ success: true });

  } catch (error: any) {
    console.error("Compiler Callback Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
