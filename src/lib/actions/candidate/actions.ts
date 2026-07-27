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

      const deliveryMethod = intData.delivery_method ?? "DESKTOP";
      const isWeb = deliveryMethod === "WEB" || deliveryMethod === "AI_INTERVIEW_WEB";
      const baseUrl = process.env.NODE_ENV === "production" ? "https://intelli-proctor-web.vercel.app" : "http://localhost:3000";
      const message = isWeb
        ? `${orgName} invited you to "${intData.title}". Click the link below to access your Magic Link.`
        : `${orgName} invited you to "${intData.title}". Your interview code: ${joinCode}`;

      await adminDb
        .collection(`users/${candidateUid}/notifications`)
        .doc()
        .set({
          type: "INTERVIEW_INVITE",
          title: "New Interview Invitation",
          message,
          join_code: joinCode,
          link: isWeb ? `${baseUrl}/candidate/join?code=${joinCode}` : `/dashboard`,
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
  errors?: string[];
}

export async function bulkInviteCandidates(
  orgId: string,
  jobId: string,
  interviewId: string,
  emails: string[],
): Promise<ActionResult<BulkInviteResult>> {
  try {
    const { uid } = await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const uniqueEmails = Array.from(new Set(emails.map((e) => e.toLowerCase().trim()))).filter(Boolean);
    const invited: string[] = [];
    const skipped: string[] = [];
    const errors: string[] = [];

    // 1. Fetch Interview Data and Questions ONCE for the group
    const interviewPath = `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`;
    const interviewDoc = await adminDb.doc(interviewPath).get();
    if (!interviewDoc.exists) return { success: false, error: "Interview not found" };
    
    const interviewData = interviewDoc.data()!;

    // ── Late Invite Prevention ─────────────────────────
    const scheduledEnd = interviewData.scheduled_end ? new Date(interviewData.scheduled_end) : null;
    if (scheduledEnd && !isNaN(scheduledEnd.getTime()) && scheduledEnd <= new Date()) {
      return {
        success: false,
        error: "This interview window has already closed. Cannot send new invites.",
      };
    }

    const { blueprint = [], shuffle_options = false } = interviewData.config || {};
    const questionRes = await listQuestions(orgId, jobId, interviewId);
    if (!questionRes.success || !questionRes.data) {
      return { success: false, error: "Failed to fetch interview questions" };
    }

    // Pre-sample questions (reuse same snapshot for all in this batch)
    const { publicSnapshot, gradingData } = sampleQuestions(blueprint, questionRes.data, shuffle_options);

    // 2. N+1 Query Fix: Check existence in chunks of 30
    const existingEmails = new Set<string>();
    for (let i = 0; i < uniqueEmails.length; i += 30) {
      const chunk = uniqueEmails.slice(i, i + 30);
      const snap = await adminDb.collection(`${interviewPath}/sessions`)
        .where("candidate_email", "in", chunk)
        .get();
      snap.docs.forEach((doc) => existingEmails.add(doc.data().candidate_email.toLowerCase()));
    }

    // 3. Filtering
    const toInvite = uniqueEmails.filter(e => {
      if (existingEmails.has(e)) {
        skipped.push(e);
        return false;
      }
      return true;
    });

    // 4. Batch Writes (Chunks of 160 to allow for 3 ops per person: Session + Secret + Lookup)
    // Firestore limit is 500, so 160 * 3 = 480 ops.
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + CODE_EXPIRY_HOURS);

    for (let i = 0; i < toInvite.length; i += 160) {
      const chunk = toInvite.slice(i, i + 160);
      const batch = adminDb.batch();

      for (const email of chunk) {
        // FAST: Generate code locally without sequential DB hits for every single one
        // Collisions are statistically negligible (1 in 1B), but we handle them with random entropy
        const suffix = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
        const joinCode = `IP-${suffix}`;
        
        const sessionRef = adminDb.collection(`${interviewPath}/sessions`).doc();
        const secretRef = sessionRef.collection("grading").doc("secret");
        const lookupRef = adminDb.doc(`interview_codes/${joinCode}`);

        batch.set(sessionRef, {
          candidate_email: email,
          candidate_name: email.split("@")[0],
          status: "INVITED",
          join_code: joinCode,
          code_expires_at: expiresAt,
          risk_score: null,
          risk_events: [],
          invited_by: uid,
          snapshot: publicSnapshot,
          created_at: FieldValue.serverTimestamp(),
          updated_at: FieldValue.serverTimestamp(),
        });

        batch.set(secretRef, {
          questions: gradingData,
          updated_at: FieldValue.serverTimestamp(),
        });

        batch.set(lookupRef, {
          org_id: orgId,
          job_id: jobId,
          interview_id: interviewId,
          session_id: sessionRef.id,
          candidate_email: email,
          expires_at: expiresAt,
        });

        invited.push(email);
      }
      
      try {
        await batch.commit();
      } catch (e) {
        console.error("Batch commit failed during bulk invite:", e);
        errors.push(`Failed to process a batch of ${chunk.length} candidates.`);
      }
    }

    // @ts-ignore - Environment type mismatch for revalidateTag
    revalidateTag(`sessions-${interviewId}`);
    return { 
      success: errors.length === 0 || invited.length > 0, 
      data: { invited: invited.length, skipped, failed: [], errors: errors.length > 0 ? errors : undefined } 
    };
  } catch (err) {
    console.error("Bulk invite error:", err);
    return { success: false, error: err instanceof Error ? err.message : "Bulk invite failed" };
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
        
        // 1. Field Mapping (UI -> DB)
        const FIELD_MAP: Record<string, string> = {
          candidateName: "candidate_name",
          candidateEmail: "candidate_email",
          status: "status",
          createdAt: "created_at",
          riskScore: "risk_score",
          verifiedScore: "verified_score",
          joinCode: "join_code",
          startedAt: "started_at",
        };

        const dbSortField = FIELD_MAP[sortField] || "created_at";

        // --- Helper: In-Memory Fallback (used for Search or Index failures) ---
        const runInMemoryQuery = async () => {
          let query = adminDb.collection(path).select(
            "candidate_email", "candidate_name", "status", "created_at", 
            "join_code", "hm_decision", "started_at", "total_questions", 
            "questions_answered", "risk_score", "verified_score", 
            "max_score", "manual_score"
          );

          // Apply status filter in DB if possible (Safe: single-field where usually doesn't need index)
          if (statusFilter !== "ALL") {
            query = query.where("status", "==", statusFilter);
          }

          const snap = await query.limit(500).get();
          let sessions = snap.docs.map((doc: any) => {
            const d = doc.data();
            return {
              id: doc.id,
              candidateEmail: d.candidate_email,
              candidateName: d.candidate_name,
              status: d.status,
              startedAt: d.started_at?.toDate?.()?.toISOString() ?? null,
              completedAt: d.completed_at?.toDate?.()?.toISOString() ?? null,
              duration: d.duration ?? null,
              verifiedScore: d.verified_score ?? null,
              maxScore: d.max_score ?? null,
              manualScore: d.manual_score ?? null,
              progress: d.total_questions ? Math.round((d.questions_answered / d.total_questions) * 100) : 0,
              riskScore: d.risk_score ?? 0,
              hmDecision: d.hm_decision ?? null,
              createdAt: d.created_at?.toDate?.()?.toISOString() ?? null,
              joinCode: d.join_code,
            };
          });

          // Apply In-Memory Search
          if (search.trim()) {
            const q = search.toLowerCase().trim();
            sessions = sessions.filter(s => 
              (s.candidateEmail?.toLowerCase() ?? "").includes(q) ||
              (s.candidateName?.toLowerCase() ?? "").includes(q) ||
              (s.joinCode?.toLowerCase() ?? "").includes(q)
            );
          }

          // Apply In-Memory Sort
          sessions.sort((a: any, b: any) => {
            let valA = a[sortField as keyof typeof a];
            let valB = b[sortField as keyof typeof b];
            if (valA < valB) return sortDirection === "asc" ? -1 : 1;
            if (valA > valB) return sortDirection === "asc" ? 1 : -1;
            return 0;
          });

          const totalCount = sessions.length;
          const validPage = Math.max(1, page);
          const startIndex = (validPage - 1) * limit;

          return {
            items: sessions.slice(startIndex, startIndex + limit),
            totalCount,
            totalPages: Math.ceil(totalCount / limit),
            currentPage: validPage,
          };
        };

        // 2. High-Efficiency Path (Native Firestore Sort/Filter)
        if (!search.trim()) {
          try {
            const baseQuery = adminDb.collection(path);
            let query = baseQuery.select(
              "candidate_email", "candidate_name", "status", "created_at", 
              "join_code", "hm_decision", "started_at", "total_questions", 
              "questions_answered", "risk_score", "verified_score", 
              "max_score", "manual_score"
            );

            if (statusFilter !== "ALL") {
              query = query.where("status", "==", statusFilter);
            }

            const offset = (page - 1) * limit;
            const snap = await query
              .orderBy(dbSortField, sortDirection)
              .offset(offset)
              .limit(limit)
              .get();

            const items = snap.docs.map((doc: any) => {
              const d = doc.data();
              return {
                id: doc.id,
                candidateEmail: d.candidate_email,
                candidateName: d.candidate_name,
                status: d.status,
                startedAt: d.started_at?.toDate?.()?.toISOString() ?? null,
                completedAt: d.completed_at?.toDate?.()?.toISOString() ?? null,
                duration: d.duration ?? null,
                verifiedScore: d.verified_score ?? null,
                maxScore: d.max_score ?? null,
                manualScore: d.manual_score ?? null,
                progress: d.total_questions ? Math.round((d.questions_answered / d.total_questions) * 100) : 0,
                riskScore: d.risk_score ?? 0,
                hmDecision: d.hm_decision ?? null,
                createdAt: d.created_at?.toDate?.()?.toISOString() ?? null,
                joinCode: d.join_code,
              };
            });

            // Get total count
            const countQuery = statusFilter !== "ALL" 
              ? baseQuery.where("status", "==", statusFilter) 
              : baseQuery;
            const countSnap = await countQuery.count().get();
            const totalCount = countSnap.data().count;

            return {
              items,
              totalCount,
              totalPages: Math.ceil(totalCount / limit),
              currentPage: page,
            };
          } catch (err) {
            console.warn("Optimized query failed, falling back to in-memory query. Check console for missing index link.");
            if (err instanceof Error) console.error(err.message);
            // Fall through to in-memory logic
          }
        }

        // 3. Fallback/Search Path
        return await runInMemoryQuery();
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
): Promise<ActionResult<{ updated: number; skipped: number; errors?: string[] }>> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const path = `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions`;
    
    // 1. Fetch sessions in chunks to verify status
    const sessions: any[] = [];
    for (let i = 0; i < sessionIds.length; i += 30) {
      const chunk = sessionIds.slice(i, i + 30);
      const snap = await adminDb.collection(path).where("__name__", "in", chunk).get();
      snap.docs.forEach(doc => sessions.push({ id: doc.id, ...doc.data() }));
    }

    // 2. Filter for COMPLETED sessions
    const eligible = sessions.filter(s => s.status === "COMPLETED");
    const skipped = sessionIds.length - eligible.length;
    let updated = 0;
    const errors: string[] = [];

    // 3. Batch Update (Chunks of 500 max)
    for (let i = 0; i < eligible.length; i += 500) {
      const chunk = eligible.slice(i, i + 500);
      const batch = adminDb.batch();

      for (const sess of chunk) {
        const sessionRef = adminDb.collection(path).doc(sess.id);
        batch.update(sessionRef, {
          hm_decision: decision,
          updated_at: FieldValue.serverTimestamp(),
        });
        updated++;
      }
      
      try {
        await batch.commit();
      } catch (e) {
        console.error("Batch commit failed during updateCandidateDecisions:", e);
        errors.push(`Failed to process a batch of ${chunk.length} candidates.`);
      }
    }

    // @ts-ignore - Environment type mismatch for revalidateTag
    revalidateTag(`sessions-${interviewId}`);
    return { 
      success: errors.length === 0 || updated > 0, 
      data: { updated, skipped, errors: errors.length > 0 ? errors : undefined } 
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to update decisions";
    return { success: false, error: msg };
  }
}

// ─── Bulk Advance Candidates to Next Stage ──────────

export async function bulkAdvanceCandidates(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionIds: string[],
): Promise<ActionResult<{ advanced: number; skipped: number; failed: number; errors?: string[] }>> {
  try {
    const { uid } = await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    // 1. Fetch Pipeline Data
    const jobDoc = await adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).get();
    if (!jobDoc.exists) return { success: false, error: "Job not found" };
    const stageIds: string[] = jobDoc.data()?.stage_ids ?? [];
    const currentIndex = stageIds.indexOf(interviewId);
    const nextInterviewId = (currentIndex !== -1 && currentIndex < stageIds.length - 1) ? stageIds[currentIndex + 1] : null;

    if (!nextInterviewId) return { success: false, error: "No subsequent stage found." };

    // 2. Fetch Next Stage Metadata and Questions (ONCE)
    const nextPath = `organizations/${orgId}/jobs/${jobId}/interviews/${nextInterviewId}`;
    const nextIntDoc = await adminDb.doc(nextPath).get();
    if (!nextIntDoc.exists) return { success: false, error: "Next stage not found" };
    
    const nextIntData = nextIntDoc.data()!;
    
    // 2.5 Security Check: Is the next stage currently open?
    const now = new Date();
    const startStr = nextIntData.scheduled_start;
    const endStr = nextIntData.scheduled_end;

    if (startStr) {
      const startDate = new Date(startStr);
      if (!isNaN(startDate.getTime()) && startDate > now) {
        return { success: false, error: "The next interview stage hasn't started yet." };
      }
    }

    if (endStr) {
      const endDate = new Date(endStr);
      if (!isNaN(endDate.getTime()) && endDate < now) {
        return { success: false, error: "The next interview stage has already expired." };
      }
    }

    const { blueprint = [], shuffle_options = false } = nextIntData.config || {};
    const questionRes = await listQuestions(orgId, jobId, nextInterviewId);
    if (!questionRes.success || !questionRes.data) return { success: false, error: "Failed to fetch next-stage questions" };
    
    const { publicSnapshot, gradingData } = sampleQuestions(blueprint, questionRes.data, shuffle_options);
    const nextStageExpiresAt = new Date();
    nextStageExpiresAt.setHours(nextStageExpiresAt.getHours() + CODE_EXPIRY_HOURS);

    // 3. Fetch all current sessions in chunks (N+1 fix)
    const currentPath = `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions`;
    const sessions: any[] = [];
    for (let i = 0; i < sessionIds.length; i += 30) {
      const chunk = sessionIds.slice(i, i + 30);
      const snap = await adminDb.collection(currentPath).where("__name__", "in", chunk).get();
      snap.docs.forEach(doc => sessions.push({ id: doc.id, ...doc.data() }));
    }

    const eligible = sessions.filter(s => s.status === "COMPLETED" && s.hm_decision !== "ADVANCE");
    const skippedCount = sessionIds.length - eligible.length;

    // 4. Batch Check Existence in Next Stage (N+1 fix)
    const emailsInNextStage = new Set<string>();
    for (let i = 0; i < eligible.length; i += 30) {
      const emailsChunk = eligible.slice(i, i + 30).map(s => s.candidate_email);
      const snap = await adminDb.collection(`${nextPath}/sessions`).where("candidate_email", "in", emailsChunk).get();
      snap.docs.forEach(doc => emailsInNextStage.add(doc.data().candidate_email.toLowerCase()));
    }

    // 5. Atomic Batch Processing (Chunks of 120 to stay safely under Firestore 500-op limit)
    // Each advance = 1 update (current) + 1 session (next) + 1 secret + 1 lookup = 4 ops.
    // 120 * 4 = 480 ops.
    let advanced = 0;
    const errors: string[] = [];

    for (let i = 0; i < eligible.length; i += 120) {
      const chunk = eligible.slice(i, i + 120);
      const batch = adminDb.batch();

      for (const sess of chunk) {
        // A. Update current session
        batch.update(adminDb.doc(`${currentPath}/${sess.id}`), {
          hm_decision: "ADVANCE",
          updated_at: FieldValue.serverTimestamp(),
        });

        // B. Invite to next stage if not already there
        const email = sess.candidate_email.toLowerCase();
        if (!emailsInNextStage.has(email)) {
          // FAST: Random suffix to avoid sequential DB hits
          const suffix = Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
          const joinCode = `IP-${suffix}`;
          
          const nextSessRef = adminDb.collection(`${nextPath}/sessions`).doc();
          const nextSecretRef = nextSessRef.collection("grading").doc("secret");
          const nextLookupRef = adminDb.doc(`interview_codes/${joinCode}`);

          batch.set(nextSessRef, {
            candidate_email: email,
            candidate_name: sess.candidate_name,
            status: "INVITED",
            join_code: joinCode,
            code_expires_at: nextStageExpiresAt,
            risk_score: null,
            risk_events: [],
            invited_by: uid,
            snapshot: publicSnapshot,
            created_at: FieldValue.serverTimestamp(),
            updated_at: FieldValue.serverTimestamp(),
          });

          batch.set(nextSecretRef, { questions: gradingData, updated_at: FieldValue.serverTimestamp() });
          batch.set(nextLookupRef, {
            org_id: orgId, jobId, interview_id: nextInterviewId,
            session_id: nextSessRef.id, candidate_email: email, expires_at: nextStageExpiresAt
          });
        }
        advanced++;
      }
      
      try {
        await batch.commit();
      } catch (e) {
        console.error("Batch commit failed during bulk advance:", e);
        errors.push(`Failed to process a batch of ${chunk.length} candidates.`);
      }
    }

    // @ts-ignore - Environment type mismatch for revalidateTag
    revalidateTag(`sessions-${interviewId}`);
    return { 
      success: errors.length === 0 || advanced > 0, 
      data: { advanced, skipped: skippedCount, failed: 0, errors: errors.length > 0 ? errors : undefined } 
    };
  } catch (err) {
    console.error("Bulk advance failed:", err);
    return { success: false, error: err instanceof Error ? err.message : "Bulk advance failed" };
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

    // 1. Fetch Session Data in chunks of 30 (N+1 fix)
    const sessions: any[] = [];
    for (let i = 0; i < sessionIds.length; i += 30) {
      const chunk = sessionIds.slice(i, i + 30);
      const snap = await adminDb.collection(path)
        .where("__name__", "in", chunk)
        .get();
      snap.docs.forEach(doc => sessions.push({ id: doc.id, ...doc.data() }));
    }

    // 2. Map sessions to emails and filter valid ones
    const emailToSessionMap = new Map<string, any>();
    sessions.forEach(s => {
      if (s.candidate_email && s.status === "COMPLETED" && s.hm_decision && s.hm_decision !== "PENDING") {
        emailToSessionMap.set(s.candidate_email.toLowerCase(), s);
      }
    });

    const emailsToNotify = Array.from(emailToSessionMap.keys());
    if (emailsToNotify.length === 0) {
      return { success: true, data: { notified: 0, skipped: sessionIds.length } };
    }

    // 3. Batch Lookup Users by Email (N+1 fix)
    const emailToUidMap = new Map<string, string>();
    for (let i = 0; i < emailsToNotify.length; i += 30) {
      const chunk = emailsToNotify.slice(i, i + 30);
      const snap = await adminDb.collection("users")
        .where("email", "in", chunk)
        .get();
      snap.docs.forEach(doc => emailToUidMap.set(doc.data().email.toLowerCase(), doc.id));
    }

    // 4. Batch Send Notifications (Chunks of 500)
    const orgDoc = await adminDb.doc(`organizations/${orgId}`).get();
    const intDoc = await adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`).get();
    const orgName = orgDoc.data()?.name ?? "an organization";
    const intTitle = intDoc.data()?.title ?? "your interview";

    let notified = 0;
    const emailsInBatch = new Set(emailToUidMap.keys());

    for (let i = 0; i < emailsToNotify.length; i += 500) {
      const chunk = emailsToNotify.slice(i, i + 500);
      const batch = adminDb.batch();

      chunk.forEach(email => {
        const uid = emailToUidMap.get(email);
        if (!uid) return;

        const session = emailToSessionMap.get(email);
        const decision = session.hm_decision;
        const notifRef = adminDb.collection(`users/${uid}/notifications`).doc();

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
      });

      await batch.commit();
    }

    return { success: true, data: { notified, skipped: sessionIds.length - notified } };
  } catch (err) {
    console.error("Notify failed:", err);
    return { success: false, error: err instanceof Error ? err.message : "Failed to notify candidates" };
  }
}

// ─── Revalidate Sessions Cache Tag ───────────────────
export async function revalidateSessions(interviewId: string): Promise<ActionResult> {
  try {
    // @ts-ignore - Environment type mismatch for revalidateTag
    revalidateTag(`sessions-${interviewId}`);
    return { success: true };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Failed to revalidate cache" };
  }
}
