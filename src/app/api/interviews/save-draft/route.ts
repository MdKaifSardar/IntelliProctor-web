import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";

interface SaveDraftPayload {
  orgId?: string;
  jobId?: string;
  interviewId?: string;
  sessionId: string;
  questionId: string;
  active_work: { lang: string; code: string }[];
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
    const body = (await req.json()) as SaveDraftPayload;
    const { sessionId, questionId, active_work } = body;

    if (!sessionId || !questionId || !active_work) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    // 3. Find Session (Since orgId/jobId might be missing in simple draft calls, we use collectionGroup if needed, 
    // but here we expect the full path or we look it up)
    // For now, to keep it simple and robust, we expect the frontend to provide full context or we use a search.
    // Let's assume for now we need orgId/jobId/interviewId for security.
    const { orgId, jobId, interviewId } = body;
    
    if (!orgId || !jobId || !interviewId) {
       return NextResponse.json({ error: "Context missing" }, { status: 400 });
    }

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

    // 4. Industrial-Grade Guards
    // A. Size Guard (Prevent Firestore Document Overflow)
    const totalSize = active_work.reduce((acc, curr) => acc + curr.code.length, 0);
    if (totalSize > 500000) { // 500KB limit
      return NextResponse.json({ error: "Draft too large" }, { status: 413 });
    }

    // B. Cooldown Guard (Rate Limiting)
    const lastUpdate = sessionData.answers?.[questionId]?.updated_at;
    if (lastUpdate && (Date.now() - new Date(lastUpdate).getTime() < 2000)) {
      return NextResponse.json({ error: "Wait 2s between saves" }, { status: 429 });
    }

    // 5. Atomic Update (Prevents overwriting scores/evaluations)
    await sessionRef.update({
      [`answers.${questionId}.active_work`]: active_work,
      [`answers.${questionId}.type`]: "CODE",
      [`answers.${questionId}.updated_at`]: new Date().toISOString(),
      updated_at: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Save Draft API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}
