import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";

interface StartPayload {
  orgId: string;
  jobId: string;
  interviewId: string;
  sessionId: string;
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
    const body = (await req.json()) as StartPayload;
    const { orgId, jobId, interviewId, sessionId } = body;

    if (!orgId || !jobId || !interviewId || !sessionId) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    // 3. Fetch Session & Verify Ownership
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`,
    );
    const sessionDoc = await sessionRef.get();

    if (!sessionDoc.exists) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    const sessionData = sessionDoc.data()!;
    const interviewRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`,
    );
    const interviewDoc = await interviewRef.get();

    if (!interviewDoc.exists) {
      return NextResponse.json(
        { error: "Parent interview not found" },
        { status: 404 },
      );
    }

    const interviewData = interviewDoc.data()!;
    const interviewStatus = interviewData.status;

    // 4b. Verify Interview Status — block joins for inactive interviews
    if (interviewStatus === "DRAFT") {
      return NextResponse.json(
        {
          error: "This interview is still in draft and not yet live.",
          code: "interview_draft",
        },
        { status: 400 },
      );
    }

    if (interviewStatus === "COMPLETED" || interviewStatus === "ARCHIVED") {
      return NextResponse.json(
        {
          error: `This interview has been ${interviewStatus.toLowerCase()} and is no longer joinable.`,
          code: "interview_closed",
        },
        { status: 400 },
      );
    }

    if (interviewStatus !== "ACTIVE" && interviewStatus !== "SCHEDULED") {
      return NextResponse.json(
        { error: "Interview is not currently in a joinable state." },
        { status: 400 },
      );
    }

    // 4c. Verify Session Ownership — candidate email must match token
    if (sessionData.candidate_email !== decodedToken.email) {
      return NextResponse.json(
        { error: "Forbidden: Session owner mismatch" },
        { status: 403 },
      );
    }

    // 5. Verify State — only INVITED sessions can be started
    if (sessionData.status === "COMPLETED") {
      return NextResponse.json(
        { error: "Session is already completed" },
        { status: 400 },
      );
    }

    if (sessionData.status === "IN_PROGRESS") {
      // Resume case: return the existing started_at and server time
      const serverNow = Date.now();
      return NextResponse.json({
        success: true,
        resumed: true,
        started_at:
          sessionData.started_at?.toDate?.()?.toISOString?.() ??
          new Date().toISOString(),
        server_time: new Date(serverNow).toISOString(),
      });
    }

    if (sessionData.status !== "INVITED") {
      return NextResponse.json(
        { error: `Cannot start session with status: ${sessionData.status}` },
        { status: 400 },
      );
    }

    // 6. Verify Interview Window — Hard Stop check
    const scheduledEndStr = sessionData.scheduled_end ?? null;

    if (scheduledEndStr) {
      const scheduledEnd = new Date(scheduledEndStr);
      if (!isNaN(scheduledEnd.getTime()) && new Date() >= scheduledEnd) {
        return NextResponse.json(
          {
            error: "Interview window has closed",
            code: "window_closed",
          },
          { status: 400 },
        );
      }
    }

    // 7. Atomically start the session
    const serverNow = new Date();
    await sessionRef.update({
      status: "IN_PROGRESS",
      started_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      success: true,
      resumed: false,
      started_at: serverNow.toISOString(),
      server_time: serverNow.toISOString(),
    });
  } catch (error: any) {
    console.error("Start Session API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  }
}
