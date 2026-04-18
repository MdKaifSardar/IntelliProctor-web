"use server";

import { adminDb } from "@/lib/db/db";
import { requireRole } from "@/lib/activity/org";
import { Question } from "../../models/question";
import { getAIEngine } from "../../ai/engine-factory";

import { fetchContextData } from "../../ai/context-resolver";
import { AIChatMessage, AIResponse } from "../../ai/types";
import { DEFAULT_MODEL_ID } from "../../ai/models";

export interface AIChatSession {
  id: string;
  title: string;
  modelId: string;
  namingStatus: "PENDING" | "PROCESSING" | "COMPLETED";
  createdAt: string | null;
  updatedAt: string | null;
}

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

    // 1. Fetch the session to get the modelId
    const sessionRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`);
    const sessionSnap = await sessionRef.get();
    const sessionData = sessionSnap.data();
    const modelId = sessionData?.modelId || DEFAULT_MODEL_ID;
    
    // 2. Initialize the correct engine
    const engine = getAIEngine(modelId);

    // 3. Fetch short-term history (Sliding Window: last 10 messages)
    const chatRef = sessionRef.collection("messages");
    const historySnap = await chatRef
      .select("role", "content")
      .orderBy("timestamp", "desc")
      .limit(10)
      .get();
    
    // ... rest of history logic ...
    let history: AIChatMessage[] = historySnap.docs.reverse().map((doc) => {
      const d = doc.data();
      let text = d.content;
      if (d.role === "user" && d.references && Array.isArray(d.references) && d.references.length > 0) {
        const labels = d.references.map((r: any) => r.label).join(", ");
        text += `\n(Attached Context: ${labels})`;
      }
      return {
        role: d.role as "user" | "model",
        content: text,
      };
    });

    while (history.length > 0 && history[0].role !== "user") {
      history.shift();
    }

    // 4. Fetch Context
    const { contextStr, references } = await fetchContextData(orgId, jobId, interviewId, groupIds, specificQuestionIds);

    // 5. AI Generation
    // Reset any lingering kill switch before generating
    await sessionRef.update({ killSwitch: false });
    const parsed = await engine.chat(history, userPrompt, contextStr);

    // 6. Persistence & KILL SWITCH FIREWALL
    const now = new Date();
    try {
      await adminDb.runTransaction(async (transaction) => {
        const snap = await transaction.get(sessionRef);
        if (snap.data()?.killSwitch === true) {
          throw new Error("ABORTED_BY_USER");
        }

        const userMsgRef = chatRef.doc();
        const modelMsgRef = chatRef.doc();

        transaction.set(userMsgRef, {
          role: "user",
          content: userPrompt,
          references: references,
          timestamp: now,
        });

        transaction.set(modelMsgRef, {
          role: "model",
          content: JSON.stringify(parsed), 
          intent: parsed.intent,
          timestamp: new Date(now.getTime() + 50),
        });

        transaction.update(sessionRef, { updatedAt: now });
      });
    } catch (txErr: any) {
      if (txErr.message === "ABORTED_BY_USER") {
        await sessionRef.update({ killSwitch: false });
        return { success: false, error: "ABORTED_BY_USER" };
      }
      throw txErr;
    }



    // 7. Transactional Auto-Titling
    try {
      let shouldGenerate = false;
      await adminDb.runTransaction(async (transaction) => {
        const snap = await transaction.get(sessionRef);
        if (!snap.exists) return;
        
        const data = snap.data();
        if (data?.namingStatus === "PENDING" || (!data?.namingStatus && data?.title === "New Chat")) {
           transaction.update(sessionRef, { namingStatus: "PROCESSING" });
           shouldGenerate = true;
        }
      });

      if (shouldGenerate) {
        const newTitle = await engine.generateTitle(userPrompt);
        await sessionRef.update({ 
          title: newTitle, 
          namingStatus: "COMPLETED" 
        });
      }
    } catch (titleErr) {
      console.error("Auto-titling failure:", titleErr);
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
      .select("role", "content", "timestamp", "intent", "references")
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
  modelId: string = DEFAULT_MODEL_ID,
): Promise<{ success: boolean; data?: { id: string }; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const sessionRef = adminDb
      .collection(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions`)
      .doc();

    const now = new Date();
    await sessionRef.set({
      title: "New Chat",
      modelId,
      namingStatus: "PENDING",
      createdAt: now,
      updatedAt: now,
    });

    return { success: true, data: { id: sessionRef.id } };
  } catch (err) {
    return { success: false, error: "Failed to create session" };
  }
}

export async function updateAIChatSessionModel(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  modelId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);
    const sessionRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`);
    await sessionRef.update({ modelId });
    return { success: true };
  } catch (err) {
    return { success: false, error: "Failed to update model choice" };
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
        modelId: data.modelId || DEFAULT_MODEL_ID,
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

export async function abortAIChatGeneration(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);
    const sessionRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`);
    await sessionRef.update({ killSwitch: true });
    return { success: true };
  } catch (err) {
    return { success: false, error: "Failed to send abort signal" };
  }
}
