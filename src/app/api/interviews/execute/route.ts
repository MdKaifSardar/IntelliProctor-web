import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";
import { generateCallbackSignature } from "@/lib/utils/security";
import { CompilerFactory } from "@/lib/compiler/engine-factory";
import { SessionUpdater } from "@/lib/compiler/session-updater";
import { TestHarness } from "@/lib/compiler/test-harness";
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

    // 4. Fetch Question Data from Session Snapshot (Immutable)
    const [secretSnap] = await Promise.all([
      sessionRef.collection("grading").doc("secret").get(),
    ]);

    // Extract the question definition from the session snapshot
    const qData = sessionData.snapshot?.find((q: any) => q.id === questionId);

    if (!qData) {
      return NextResponse.json({ error: "Question not found in session snapshot" }, { status: 404 });
    }

    const sData: any = secretSnap.data() || {};
    const questionSecrets = sData.questions?.[questionId] || {};

    // 5. Select Test Cases (Run: Public only, Submit: All)
    const publicCases = qData.publicTestCases || [];
    const hiddenCases = questionSecrets.hiddenTestCases || [];
    const activeTestCases = isSubmit ? [...publicCases, ...hiddenCases] : publicCases;

    // 6. SERVER-SIDE BUSY CHECK (With Self-Healing)
    const questionMeta = sessionData.answers?.[questionId]?.meta;
    const startedAt = questionMeta?.evaluation_started_at;
    const isStale = startedAt && (Date.now() - new Date(startedAt).getTime() > 90000); // 90s timeout

    if (questionMeta?.is_evaluating === true && !isStale) {
      return NextResponse.json({ 
        error: "An execution for this question is already in progress. Please wait." 
      }, { status: 429 });
    }

    // 7. Rate Limiting
    const lastSubmitAt = questionMeta?.last_submit_at;
    if (lastSubmitAt && (Date.now() - new Date(lastSubmitAt).getTime() < 5000)) {
       return NextResponse.json({ error: "Please wait 5 seconds between runs" }, { status: 429 });
    }

    // 8. Prepare Execution & Wrap Code
    const requestId = crypto.randomUUID();
    const signature = generateCallbackSignature(sessionId, questionId);
    
    const wrappedCode = TestHarness.wrapCode(
      code, 
      lang, 
      activeTestCases.map((tc: any, i: number) => ({
        id: tc.id || `tc_${i}`,
        input: tc.input,
        output: tc.output || tc.expected || "",
        inputs: tc.inputs,
        expectedMutation: tc.expectedMutation
      })),
      qData
    );

    const engine = CompilerFactory.getEngine();
    const updater = new SessionUpdater(orgId, jobId, interviewId, sessionId);

    // 9. Update state to PENDING (Lock the session early)
    const updatePayload: any = {
      [`answers.${questionId}.lang`]: lang, // Persist for session consistency
      [`answers.${questionId}.meta.is_evaluating`]: true,
      [`answers.${questionId}.meta.active_token`]: requestId,
      [`answers.${questionId}.meta.status`]: "PENDING",
      [`answers.${questionId}.meta.evaluation_started_at`]: new Date().toISOString(),
      [`answers.${questionId}.meta.last_submit_at`]: new Date().toISOString(),
      updated_at: FieldValue.serverTimestamp(),
    };

    await Promise.all([
      updater.updateMeta(questionId, updatePayload),
      updater.saveCode(questionId, code)
    ]);

    // 10. Trigger Execution
    try {
      await engine.execute({
        language: lang,
        code: wrappedCode,
        isSubmit: isSubmit || false,
        requestId: requestId,
        metadata: {
          orgId, jobId, interviewId, sessionId, questionId,
          lang, // Carry language through the pipeline for robust reporting
          signature
        }
      });

      return NextResponse.json({ 
        success: true, 
        status: "PENDING",
        token: requestId 
      });
    } catch (triggerError) {
      console.error("[ExecutionTrigger] Failed to call engine:", triggerError);
      
      // ROLLBACK LOCK: If the engine fails to trigger, unlock immediately
      await updater.updateMeta(questionId, {
        [`answers.${questionId}.meta.is_evaluating`]: false,
        [`answers.${questionId}.meta.status`]: "TRIGGER_FAILED",
      });

      return NextResponse.json({ 
        error: "Failed to initiate execution environment. Please try again." 
      }, { status: 500 });
    }

  } catch (error: any) {
    console.error("Execute API Error:", error);
    return NextResponse.json({ 
      error: error.message || "Internal Server Error" 
    }, { status: 500 });
  }
}
