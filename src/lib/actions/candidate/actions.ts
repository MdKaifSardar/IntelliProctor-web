"use server";

import { adminDb } from "@/lib/db/db";
import { requireRole } from "@/lib/activity/org";
import { getCurrentUser } from "@/lib/activity/auth";
import { FieldValue } from "firebase-admin/firestore";
import { listQuestions } from "@/lib/actions/question/actions";
import { sampleQuestions } from "@/lib/actions/interview/sampling";
import { cache } from "react";
import { unstable_cache, revalidateTag } from "next/cache";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── Join Code Generator ────────────────────────────

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I to avoid confusion
const CODE_EXPIRY_HOURS = 48;

async function generateUniqueJoinCode(): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const suffix = Array.from(
      { length: 6 },
      () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)],
    ).join("");
    const code = `IP-${suffix}`;

    // Ensure uniqueness in the lookup collection
    const existing = await adminDb.doc(`interview_codes/${code}`).get();
    if (!existing.exists) return code;
  }
  throw new Error("Failed to generate unique join code after 10 attempts");
}

// ─── Invite Single Candidate ────────────────────────

export async function inviteCandidate(
  orgId: string,
  jobId: string,
  interviewId: string,
  candidateEmail: string,
  candidateName?: string,
): Promise<ActionResult<{ sessionId: string; joinCode: string }>> {
  try {
    const { uid } = await requireRole(orgId, [
      "ORG_OWNER",
      "ORG_ADMIN",
      "HIRING_MANAGER",
    ]);

    const path = `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`;

    // Check interview exists
    const interviewDoc = await adminDb.doc(path).get();
    if (!interviewDoc.exists)
      return { success: false, error: "Interview not found" };

    const normalizedEmail = candidateEmail.toLowerCase();

    // ── Late Invite Prevention ─────────────────────────
    const interviewData = interviewDoc.data()!;
    const scheduledEnd = interviewData.scheduled_end
      ? new Date(interviewData.scheduled_end)
      : null;
    if (
      scheduledEnd &&
      !isNaN(scheduledEnd.getTime()) &&
      scheduledEnd <= new Date()
    ) {
      return {
        success: false,
        error:
          "This interview window has already closed. Cannot send new invites.",
      };
    }

    // The uniqueness check ("already invited") has been removed to allow multiple
    // sessions (e.g. for retakes) for the same candidate email.
    // Each invite will simply generate a new Session Document with a unique Session ID
    // and unique 6-digit Join Code.

    // Generate a unique human-readable join code
    const joinCode = await generateUniqueJoinCode();

    // ── Snapshot Interview Window ──────────────────────
    const scheduledStart = interviewData.scheduled_start ?? null;
    const scheduledEndStr = interviewData.scheduled_end ?? null;
    const timeLimitMinutes = interviewData.config?.time_limit_minutes ?? 60;

    // Code expires at scheduled_end + 2h, or 48h from now if no end date
    const expiresAt = new Date();
    if (scheduledEnd && !isNaN(scheduledEnd.getTime())) {
      expiresAt.setTime(scheduledEnd.getTime() + 2 * 60 * 60 * 1000);
    } else {
      expiresAt.setHours(expiresAt.getHours() + CODE_EXPIRY_HOURS);
    }

    // ── Generate Question Snapshot ────────────────────
    const questionRes = await listQuestions(orgId, jobId, interviewId);
    if (!questionRes.success || !questionRes.data) {
      return {
        success: false,
        error: questionRes.error ?? "Failed to fetch interview questions",
      };
    }

    const { blueprint = [], shuffle_options = false } =
      interviewData.config || {};

    let dualSnapshot;
    try {
      dualSnapshot = sampleQuestions(
        blueprint,
        questionRes.data,
        shuffle_options
      );
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Question sampling failed",
      };
    }

    const { publicSnapshot, gradingData } = dualSnapshot;

    // Create session doc with join code, snapshotted window and PUBLIC question snapshot
    const sessionRef = adminDb.collection(`${path}/sessions`).doc();
    const secretRef = sessionRef.collection("grading").doc("secret");

    const batch = adminDb.batch();
    
    // 1. Public Session Document (Candidate visible)
    batch.set(sessionRef, {
      candidate_email: normalizedEmail,
      candidate_name: candidateName ?? candidateEmail.split("@")[0],
      status: "INVITED",
      join_code: joinCode,
      code_expires_at: expiresAt,
      scheduled_start: scheduledStart,
      scheduled_end: scheduledEndStr,
      time_limit_minutes: timeLimitMinutes,
      risk_score: null,
      risk_events: [],
      invited_by: uid,
      snapshot: publicSnapshot, // STRIPPED: No hidden tests, no solutions, no answers
      created_at: FieldValue.serverTimestamp(),
      updated_at: FieldValue.serverTimestamp(),
    });

    // 2. Private Secret Document (Grading Engine only)
    batch.set(secretRef, {
      questions: gradingData, // Only visible to admin/server
      updated_at: FieldValue.serverTimestamp(),
    });

    // 3. Write reverse-lookup doc for fast Flutter code resolution
    const lookupRef = adminDb.doc(`interview_codes/${joinCode}`);
    batch.set(lookupRef, {
      org_id: orgId,
      job_id: jobId,
      interview_id: interviewId,
      session_id: sessionRef.id,
      candidate_email: normalizedEmail,
      expires_at: expiresAt,
    });

    await batch.commit();

    // Revalidate the cache
    // @ts-ignore - Environment type mismatch for revalidateTag
    revalidateTag(`sessions-${interviewId}`);

    // Send in-app notification with the join code (if candidate has an account)
    const candidateQuery = await adminDb
      .collection("users")
      .where("email", "==", normalizedEmail)
      .limit(1)
      .get();

    if (!candidateQuery.empty) {
      const candidateUid = candidateQuery.docs[0].id;
      const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
      const orgName = orgDoc.data()?.name ?? "An organization";
      const intData = interviewDoc.data()!;

      await adminDb
        .collection(`users/${candidateUid}/notifications`)
        .doc()
        .set({
          type: "INTERVIEW_INVITE",
          title: "New Interview Invitation",
          message: `${orgName} invited you to "${intData.title}". Your interview code: ${joinCode}`,
          join_code: joinCode,
          link: `/dashboard`,
          read: false,
          created_at: FieldValue.serverTimestamp(),
        });
    }

    return { success: true, data: { sessionId: sessionRef.id, joinCode } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to invite";
    return { success: false, error: msg };
  }
}

// ─── Bulk Invite Candidates ─────────────────────────

interface BulkInviteResult {
  invited: number;
  skipped: string[];
  failed: string[];
}

export async function bulkInviteCandidates(
  orgId: string,
  jobId: string,
  interviewId: string,
  emails: string[],
): Promise<ActionResult<BulkInviteResult>> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    let invited = 0;
    const skipped: string[] = [];
    const failed: string[] = [];

    for (const email of emails) {
      const result = await inviteCandidate(orgId, jobId, interviewId, email);
      if (result.success) {
        invited++;
      } else if (result.error?.includes("already invited")) {
        skipped.push(email);
      } else {
        failed.push(email);
      }
    }

    // @ts-ignore - Environment type mismatch for revalidateTag
    revalidateTag(`sessions-${interviewId}`);
    return { success: true, data: { invited, skipped, failed } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Bulk invite failed";
    return { success: false, error: msg };
  }
}

// ─── List Sessions (Candidates) for an Interview ────

interface SessionListItem {
  id: string;
  candidateEmail: string;
  candidateName: string;
  status: string;
  riskScore: number | null;
  startedAt: string | null;
  completedAt: string | null;
  duration: number | null;
  verifiedScore: number | null;
  maxScore: number | null;
  manualScore: number | null;
  hmDecision: string | null;
  createdAt: string | null;
  joinCode?: string;
}

export interface PaginatedSessions {
  items: SessionListItem[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
}

export async function listSessions(
  orgId: string,
  jobId: string,
  interviewId: string,
  page: number = 1,
  limit: number = 10,
  search: string = "",
  statusFilter: string = "ALL",
  sortField: string = "createdAt",
  sortDirection: "asc" | "desc" = "desc",
): Promise<ActionResult<PaginatedSessions>> {
  try {
    // 1. Permissions check must be OUTSIDE the unstable_cache
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const getCachedSessions = unstable_cache(
      async () => {
        const path = `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions`;
        
        // 1. Build Query for Data
        let query: any = adminDb.collection(path);
        
        // 2. Optimization: Apply Status Filter at Database Level
        if (statusFilter !== "ALL") {
          query = query.where("status", "==", statusFilter);
        }

        // 3. Firestore Selection (excluding snapshot for performance)
        query = query.select(
          "candidate_email",
          "candidate_name",
          "status",
          "risk_score",
          "started_at",
          "completed_at",
          "duration",
          "verified_score",
          "max_score",
          "manual_score",
          "hm_decision",
          "created_at",
          "join_code"
        );

        // 4. Firestore Ordering (only works with where filters if indexes exist)
        // For simplicity and to avoid index hell during dev, we fetch all filtered docs 
        // and sort in memory if complex, but apply limit here if no search.
        const snap = await query.get();

        let sessions = snap.docs.map((doc: any) => {
          const d = doc.data();
          const startedAt = d.started_at?.toDate?.()?.toISOString?.() ?? null;
          const completedAt = d.completed_at?.toDate?.()?.toISOString?.() ?? null;
          const createdAt = d.created_at?.toDate?.()?.toISOString?.() ?? null;

          let duration = d.duration ?? null;
          if (!duration && startedAt && completedAt) {
            duration = Math.round((new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 1000);
          }

          return {
            id: doc.id,
            candidateEmail: d.candidate_email,
            candidateName: d.candidate_name ?? "",
            status: d.status,
            riskScore: d.risk_score ?? null,
            startedAt,
            completedAt,
            duration,
            verifiedScore: d.verified_score ?? null,
            maxScore: d.max_score ?? null,
            manualScore: d.manual_score ?? null,
            hmDecision: d.hm_decision ?? null,
            createdAt,
            joinCode: d.join_code,
          };
        });

        // 5. Filter by Search (Case-insensitive match on email, name, or join code)
        // Must stay in JS because Firestore doesn't support case-insensitive contains.
        if (search.trim() !== "") {
          const q = search.toLowerCase().trim();
          sessions = sessions.filter(
            (s: any) =>
              s.candidateEmail.toLowerCase().includes(q) ||
              s.candidateName.toLowerCase().includes(q) ||
              (s.joinCode && s.joinCode.toLowerCase().includes(q))
          );
        }

        // 6. Sorting
        sessions.sort((a: any, b: any) => {
          let valA: any = a[sortField as keyof typeof a];
          let valB: any = b[sortField as keyof typeof b];

          if (valA === null && valB !== null) return 1;
          if (valA !== null && valB === null) return -1;
          if (valA === null && valB === null) return 0;

          if (typeof valA === "string" && typeof valB === "string") {
            return sortDirection === "asc" ? valA.localeCompare(valB) : valB.localeCompare(valA);
          }

          if (valA < valB) return sortDirection === "asc" ? -1 : 1;
          if (valA > valB) return sortDirection === "asc" ? 1 : -1;
          return 0;
        });

        const totalCount = sessions.length;
        const totalPages = Math.ceil(totalCount / limit);
        const validPage = Math.max(1, Math.min(page, totalPages || 1));
        const startIndex = (validPage - 1) * limit;
        const paginatedItems = sessions.slice(startIndex, startIndex + limit);

        return {
          items: paginatedItems,
          totalCount,
          totalPages,
          currentPage: validPage,
        };
      },
      [`sessions-${interviewId}-${page}-${limit}-${search}-${statusFilter}-${sortField}-${sortDirection}`],
      { tags: [`sessions-${interviewId}`], revalidate: 3600 }
    );

    const data = await getCachedSessions();
    return { success: true, data };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to list sessions",
    };
  }
}

// ─── Bulk Update Candidate Decisions (Silent) ────────

export async function updateCandidateDecisions(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionIds: string[],
  decision: "ADVANCE" | "REJECT" | "OFFER" | "PENDING",
): Promise<ActionResult> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const path = `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions`;
    const batch = adminDb.batch();

    for (const sessionId of sessionIds) {
      const sessionRef = adminDb.collection(path).doc(sessionId);
      batch.update(sessionRef, {
        hm_decision: decision,
        updated_at: FieldValue.serverTimestamp(),
      });
    }

    await batch.commit();
    // @ts-ignore - Environment type mismatch for revalidateTag
    revalidateTag(`sessions-${interviewId}`);
    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to update decisions";
    return { success: false, error: msg };
  }
}

// ─── Bulk Advance Candidates to Next Stage ──────────

export async function bulkAdvanceCandidates(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionIds: string[],
): Promise<ActionResult<{ advanced: number; skipped: number; failed: number }>> {
  try {
    const { uid } = await requireRole(orgId, [
      "ORG_OWNER",
      "ORG_ADMIN",
      "HIRING_MANAGER",
    ]);

    // 1. Fetch Job to get pipeline (stage_ids)
    const jobDoc = await adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).get();
    if (!jobDoc.exists) return { success: false, error: "Job not found" };
    const jobData = jobDoc.data()!;
    const stageIds: string[] = jobData.stage_ids ?? [];

    // 2. Find next stage
    const currentIndex = stageIds.indexOf(interviewId);
    const nextInterviewId =
      currentIndex !== -1 && currentIndex < stageIds.length - 1
        ? stageIds[currentIndex + 1]
        : null;

    // ── Next Stage Validation ──────────────────────────
    if (!nextInterviewId) {
      return {
        success: false,
        error: "This interview stage has no subsequent stage in the recruitment pipeline. Candidates cannot be advanced further.",
      };
    }

    if (nextInterviewId) {
      const nextIntDoc = await adminDb
        .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${nextInterviewId}`)
        .get();
      
      if (!nextIntDoc.exists) {
        return { success: false, error: "The next interview stage was not found." };
      }

      const nextIntData = nextIntDoc.data()!;
      const stageName = nextIntData.title.toUpperCase();
      if (nextIntData.status !== "ACTIVE") {
        return { 
          success: false, 
          error: `The next stage "${stageName}" is currently ${nextIntData.status.toLowerCase()}. Please activate it before advancing candidates.` 
        };
      }

      const scheduledEnd = nextIntData.scheduled_end ? new Date(nextIntData.scheduled_end) : null;
      if (scheduledEnd && !isNaN(scheduledEnd.getTime()) && scheduledEnd <= new Date()) {
        return {
          success: false,
          error: `The next stage "${stageName}" has already closed. Please extend the interview window before advancing candidates.`
        };
      }
    }

    let advanced = 0;
    let skipped = 0;
    let failed = 0;

    const currentSessionsPath = `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions`;
    const nextSessionsPath = nextInterviewId 
      ? `organizations/${orgId}/jobs/${jobId}/interviews/${nextInterviewId}/sessions`
      : null;

    for (const sessionId of sessionIds) {
      const sessRef = adminDb.collection(currentSessionsPath).doc(sessionId);
      const sessSnap = await sessRef.get();

      if (!sessSnap.exists) {
        skipped++;
        continue;
      }

      const data = sessSnap.data()!;
      const email = data.candidate_email;
      const name = data.candidate_name;
      const status = data.status;
      const decision = data.hm_decision;

      // Rule: Only COMPLETED sessions can be advanced
      if (status !== "COMPLETED") {
        skipped++;
        continue;
      }

      // Rule: Prevent double advancement
      if (decision === "ADVANCE") {
        skipped++;
        continue;
      }

      // Update current session decision
      await sessRef.update({
        hm_decision: "ADVANCE",
        updated_at: FieldValue.serverTimestamp(),
      });

      // If there's a next stage, invite them
      if (nextInterviewId && email) {
        // Check for pre-existing session in next stage to avoid duplicates
        const nextQuery = await adminDb
          .collection(nextSessionsPath!)
          .where("candidate_email", "==", email)
          .limit(1)
          .get();

        if (nextQuery.empty) {
          // No existing session in next stage, send invite
          const inviteRes = await inviteCandidate(orgId, jobId, nextInterviewId, email, name);
          if (!inviteRes.success) {
            failed++;
            continue;
          }
        }
      }

      advanced++;
    }

    // @ts-ignore - Environment type mismatch for revalidateTag
    revalidateTag(`sessions-${interviewId}`);
    return { success: true, data: { advanced, skipped, failed } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Bulk advance failed";
    return { success: false, error: msg };
  }
}

// ─── Notify Candidates of Their Current Decision ─────

export async function notifyCandidates(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionIds: string[],
): Promise<ActionResult<{ notified: number; skipped: number }>> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const path = `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions`;

    // Fetch contextual data once for all messages
    const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
    const intDoc = await adminDb
      .doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`)
      .get();
    const orgName = orgDoc.data()?.name ?? "an organization";
    const intTitle = intDoc.data()?.title ?? "your interview";

    const batch = adminDb.batch();
    let notified = 0;
    let skipped = 0;

    for (const sessionId of sessionIds) {
      const sessionRef = adminDb.collection(path).doc(sessionId);
      const sessionDoc = await sessionRef.get();

      if (!sessionDoc.exists) {
        skipped++;
        continue;
      }

      const decision = sessionDoc.data()?.hm_decision;
      const email = sessionDoc.data()?.candidate_email;

      // Only notify for meaningful terminal states; skip PENDING/null
      if (!decision || decision === "PENDING" || !email) {
        skipped++;
        continue;
      }

      // Look up candidate's Firebase user account by email
      const userQuery = await adminDb
        .collection("users")
        .where("email", "==", email)
        .limit(1)
        .get();

      if (userQuery.empty) {
        skipped++;
        continue;
      }

      const candidateUid = userQuery.docs[0].id;
      const notifRef = adminDb
        .collection(`users/${candidateUid}/notifications`)
        .doc();

      let title = "Interview Update";
      let message = `There is an update regarding your interview with ${orgName}.`;

      if (decision === "REJECT") {
        title = "Application Update";
        message = `Thank you for completing your interview with ${orgName}. Unfortunately, the team has decided not to move forward with your application at this time.`;
      } else if (decision === "ADVANCE") {
        title = "Interview Result: Advanced! 🚀";
        message = `Congratulations! Your interview for "${intTitle}" was successful, and ${orgName} has advanced your application to the next stage.`;
      } else if (decision === "OFFER") {
        title = "Job Offer Extended! 🎉";
        message = `Congratulations! ${orgName} has extended an offer regarding your application for "${intTitle}". Check your email for further details.`;
      }

      batch.set(notifRef, {
        type: "INTERVIEW_UPDATE",
        title,
        message,
        link: `/dashboard`,
        read: false,
        created_at: FieldValue.serverTimestamp(),
      });

      notified++;
    }

    await batch.commit();
    return { success: true, data: { notified, skipped } };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to notify candidates";
    return { success: false, error: msg };
  }
}
