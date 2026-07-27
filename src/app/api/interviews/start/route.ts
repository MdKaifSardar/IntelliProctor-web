import { NextResponse } from "next/server";
import { adminAuth, adminDb } from "@/lib/db/db";
import { FieldValue } from "firebase-admin/firestore";
import { revalidateTag } from "next/cache";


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
    const body = (await req.json()) as StartPayload & { client?: string; preflight?: any };
    const { orgId, jobId, interviewId, sessionId, client, preflight: preflightPayload } = body;

    if (!orgId || !jobId || !interviewId || !sessionId) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 },
      );
    }

    // 3. Fetch Session & Interview Data (Parallel Optimized)
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${sessionId}`,
    );
    const interviewRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`,
    );

    const [sessionDoc, interviewDoc] = await Promise.all([
      sessionRef.get(),
      interviewRef.get(),
    ]);

    if (!sessionDoc.exists) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 });
    }

    if (!interviewDoc.exists) {
      return NextResponse.json(
        { error: "Parent interview not found" },
        { status: 404 },
      );
    }

    const sessionData = sessionDoc.data()!;
    const interviewData = interviewDoc.data()!;

    // Validate client type matches delivery method
    const deliveryMethod = interviewData.config?.delivery_method ?? interviewData.delivery_method ?? "DESKTOP";
    if (deliveryMethod === "DESKTOP" && client !== "DESKTOP") {
      return NextResponse.json(
        { error: "This interview must be taken on the secure desktop application.", code: "desktop_required" },
        { status: 400 }
      );
    }
    if ((deliveryMethod === "WEB" || deliveryMethod === "AI_INTERVIEW_WEB") && client !== "WEB") {
      return NextResponse.json(
        { error: "This interview must be taken on the web browser client.", code: "web_required" },
        { status: 400 }
      );
    }

    // 4a. Cross-verify Pre-flight Requirements against Config
    const config = interviewData.config || {};
    const activeModules = config.active_modules || [];
    const preflight = {
      ...(sessionData.preflight || {}),
      ...(preflightPayload || {}),
    };
    const missingRequirements: string[] = [];

    // Camera & Calibration logic
    if (activeModules.includes("face")) {
      if (preflight.camera !== true) missingRequirements.push("camera");
      if (preflight.calibration_completed !== true)
        missingRequirements.push("calibration");
    } else if (activeModules.includes("object")) {
      if (preflight.camera !== true) missingRequirements.push("camera");
    }

    // Microphone logic
    if (activeModules.includes("audio")) {
      if (preflight.microphone !== true) missingRequirements.push("microphone");
    }

    if (missingRequirements.length > 0) {
      const errorMap: Record<string, string> = {
        camera: "Camera access is required for this session.",
        microphone: "Microphone access is required for this session.",
        calibration: "Eye-gaze calibration must be completed.",
      };

      return NextResponse.json(
        {
          error: "Proctoring setup is incomplete.",
          code: "preflight_incomplete",
          missing: missingRequirements,
          message: `Required checks failed: ${missingRequirements.map((m) => errorMap[m]).join(" ")}`,
        },
        { status: 400 },
      );
    }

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
      return NextResponse.json(
        {
          error: "This interview session is already in progress and cannot be resumed.",
          code: "resume_disallowed",
        },
        { status: 400 },
      );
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

    // 7. Atomically start the session and ensure preflight is written
    const serverNow = new Date();
    const updateData: Record<string, any> = {
      status: "IN_PROGRESS",
      started_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    };

    // If preflight payload is provided, persist it atomically to guard against replication lag
    if (preflightPayload) {
      if (preflightPayload.camera !== undefined) {
        updateData["preflight.camera"] = preflightPayload.camera;
      }
      if (preflightPayload.microphone !== undefined) {
        updateData["preflight.microphone"] = preflightPayload.microphone;
      }
      if (preflightPayload.calibration_completed !== undefined) {
        updateData["preflight.calibration_completed"] = preflightPayload.calibration_completed;
      }
    }

    await sessionRef.update(updateData);

    try {
      // @ts-ignore - Environment type mismatch for revalidateTag
      revalidateTag(`sessions-${interviewId}`);
    } catch (e) {
      console.error("Failed to revalidate sessions cache:", e);
    }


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
