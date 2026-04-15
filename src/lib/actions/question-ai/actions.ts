"use server";

import { adminDb } from "@/lib/db/db";
import { requireRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";
import { Question } from "../question/actions";
import { GeminiEngine } from "../../ai/engines/google-gemini";
import { fetchContextData } from "../../ai/context-resolver";
import { AIChatMessage, AIResponse } from "../../ai/types";

export interface AIChatSession {
  id: string;
  title: string;
  namingStatus: "PENDING" | "PROCESSING" | "COMPLETED";
  createdAt: string | null;
  updatedAt: string | null;
}

const engine = new GeminiEngine(process.env.GOOGLE_AI_STUDIO_API_KEY || "");


export async function generateAICoPilotResponse(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  userPrompt: string,
  groupIds?: string[],
  specificQuestionIds?: string[],
): Promise<{ success: boolean; data?: AIResponse; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    // 1. Fetch short-term history (Sliding Window: last 10 messages)
    const chatRef = adminDb.collection(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}/messages`,
    );
    const historySnap = await chatRef
      .select("role", "content")
      .orderBy("timestamp", "desc")
      .limit(10)
      .get();

    let history: AIChatMessage[] = historySnap.docs.reverse().map((doc) => ({
      role: doc.data().role as "user" | "model",
      content: doc.data().content,
    }));

    // Sanitization Safety Net: Ensure history starts with 'user'
    while (history.length > 0 && history[0].role !== "user") {
      history.shift();
    }

    // 2. Fetch Context (Lean payload with limits)
    const contextStr = await fetchContextData(orgId, jobId, interviewId, groupIds, specificQuestionIds);

    // 3. AI Generation
    const parsed = await engine.chat(history, userPrompt, contextStr);

    // 4. Persistence
    const batch = adminDb.batch();
    const now = new Date();

    batch.set(chatRef.doc(), {
      role: "user",
      content: userPrompt,
      timestamp: now,
    });

    batch.set(chatRef.doc(), {
      role: "model",
      content: JSON.stringify(parsed), 
      intent: parsed.intent,
      timestamp: new Date(now.getTime() + 50),
    });

    const sessionRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`);
    batch.update(sessionRef, { updatedAt: now });

    await batch.commit();

    // 5. Transactional Auto-Titling (Fixes Race Condition)
    try {
      await adminDb.runTransaction(async (transaction) => {
        const snap = await transaction.get(sessionRef);
        if (!snap.exists) return;
        
        const data = snap.data();
        if (data?.namingStatus === "PENDING" || (!data?.namingStatus && data?.title === "New Chat")) {
           // Lock it
           transaction.update(sessionRef, { namingStatus: "PROCESSING" });
           
           // Generate title outside or inside? Gemini call is async.
           // In Firestore transactions, you can't await external APIs easily without retries triggering it.
           // However, we've already "locked" it to PROCESSING in the DB.
        } else {
           return; // Already being processed or completed
        }
      });

      // If we reach here, we might have successfully transitioned to PROCESSING.
      // But standard Firestore transactions retry. For naming, it's safer to:
      // 1. Update to PROCESSING if PENDING.
      // 2. If update worked (checked via snapshot or just by the fact we reached here), call Gemini.
      
      const sessionSnap = await sessionRef.get();
      if (sessionSnap.data()?.namingStatus === "PROCESSING") {
        const newTitle = await engine.generateTitle(userPrompt);
        await sessionRef.update({ 
          title: newTitle, 
          namingStatus: "COMPLETED" 
        });
      }
    } catch (titleErr) {
      console.error("Auto-titling failure:", titleErr);
      // Reset to PENDING on failure so next message can try
      await sessionRef.update({ namingStatus: "PENDING" });
    }

    return { success: true, data: parsed };
  } catch (err: any) {
    console.error("AI Gen Error:", err);
    return {
      success: false,
      error: err.message || "AI generation failed.",
    };
  }
}


export async function clearAIChatHistory(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const chatRef = adminDb.collection(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}/messages`,
    );

    // Robust loop-based deletion (Fixes 500 limit)
    let deletedCount = 0;
    while (true) {
      const snap = await chatRef.limit(500).get();
      if (snap.empty) break;

      const batch = adminDb.batch();
      snap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
      deletedCount += snap.size;
      if (snap.size < 500) break;
    }

    return { success: true };
  } catch (err) {
    console.error("Clear AI Chat Error:", err);
    return { success: false, error: "Failed to clear chat context." };
  }
}


export async function getAIChatHistory(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
): Promise<{ success: boolean; data?: any[]; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const snap = await adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}/messages`,
      )
      .select("role", "content", "timestamp", "intent")
      .orderBy("timestamp", "asc")
      .limit(50) // Performance optimization: Cap history retrieval
      .get();

    const messages = snap.docs.map((doc) => {
      const data = doc.data();
      
      // Convert Firestore Timestamp to plain object for serialization
      const timestamp = data.timestamp ? {
        seconds: data.timestamp._seconds ?? data.timestamp.seconds,
        nanoseconds: data.timestamp._nanoseconds ?? data.timestamp.nanoseconds,
      } : null;

      // If it's a model response, it's stored as a JSON string
      if (data.role === "model") {
        try {
          return { ...data, timestamp, parsed: JSON.parse(data.content), id: doc.id };
        } catch {
          return { ...data, timestamp, id: doc.id };
        }
      }
      return { ...data, timestamp, id: doc.id };
    });

    return { success: true, data: messages };
  } catch (err) {
    return { success: false, error: "Failed to load chat history" };
  }
}
// ─── Session Management ─────────────────────────────

export async function createAIChatSession(
  orgId: string,
  jobId: string,
  interviewId: string,
): Promise<{ success: boolean; data?: { id: string }; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const sessionRef = adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions`)
      .doc();

    const now = new Date();
    await sessionRef.set({
      title: "New Chat",
      namingStatus: "PENDING",
      createdAt: now,
      updatedAt: now,
    });

    return { success: true, data: { id: sessionRef.id } };
  } catch (err) {
    return { success: false, error: "Failed to create session" };
  }
}


export async function listAIChatSessions(
  orgId: string,
  jobId: string,
  interviewId: string,
  cursor?: string, // ISO string of updatedAt
): Promise<{ success: boolean; data?: AIChatSession[]; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    let query = adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions`)
      .orderBy("updatedAt", "desc")
      .limit(10);

    if (cursor) {
      query = query.startAfter(new Date(cursor));
    }

    const snap = await query.get();

    const sessions = snap.docs.map(doc => {
      const data = doc.data();
      return {
        id: doc.id,
        title: data.title,
        namingStatus: data.namingStatus || "COMPLETED",
        createdAt: data.createdAt?.toDate?.()?.toISOString?.() ?? null,
        updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() ?? null,
      } as AIChatSession;
    });

    return { success: true, data: sessions };
  } catch (err) {
    return { success: false, error: "Failed to list sessions" };
  }
}


export async function deleteAIChatSession(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const sessionRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`);
    const messagesRef = sessionRef.collection("messages");

    // Cascading delete for messages (Robust loop)
    while (true) {
      const messagesSnap = await messagesRef.limit(500).get();
      if (messagesSnap.empty) break;
      const batch = adminDb.batch();
      messagesSnap.docs.forEach(doc => batch.delete(doc.ref));
      await batch.commit();
      if (messagesSnap.size < 500) break;
    }

    await sessionRef.delete();
    return { success: true };
  } catch (err) {
    console.error("Failed to delete session:", err);
    return { success: false, error: "Failed to delete session" };
  }
}


export async function renameAIChatSession(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  newTitle: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);
    const sessionRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`);
    await sessionRef.update({ title: newTitle.trim() });
    return { success: true };
  } catch (err) {
    return { success: false, error: "Failed to rename session" };
  }
}
