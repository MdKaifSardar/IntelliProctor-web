"use server";

import { adminDb } from "@/lib/db/db";
import { requireRole } from "@/lib/activity/org";
import { Question } from "../../models/question";
import { getAIEngine } from "../../ai/engine-factory";

import { fetchContextData } from "../../ai/context-resolver";
import { AIChatMessage, AIResponse } from "../../ai/types";
import { DEFAULT_MODEL_ID } from "../../ai/models";
import { z } from "zod";
import { AIProposedQuestionSchema } from "../../models/question";
import { SignatureValidator } from "../../ai/utils/signature-validator";

export interface AIChatSession {
  id: string;
  title: string;
  modelId: string;
  namingStatus: "PENDING" | "PROCESSING" | "COMPLETED";
  createdAt: string | null;
  updatedAt: string | null;
}

import { resolveIntent, resolveContextIndex } from "../../ai/utils/intent-resolver";
import { getSystemPrompt, AITask } from "../../ai/prompts";

export async function generateAICoPilotResponse(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  userPrompt: string,
  groupIds?: string[],
  specificQuestionIds?: string[],
  targetMessageIds?: string[], // Explicit message tagging support
): Promise<{ success: boolean; data?: AIResponse; error?: string; messageIds?: string[] }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    // 1. Fetch Session & Model
    const sessionRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`);
    const sessionSnap = await sessionRef.get();
    const sessionData = sessionSnap.data();
    const modelId = sessionData?.modelId || DEFAULT_MODEL_ID;
    
    const engine = getAIEngine(modelId);
    const chatRef = sessionRef.collection("messages");

    // 2. Fetch history (Last 15 for context)
    const historySnap = await chatRef
      .select("role", "content", "references")
      .orderBy("timestamp", "desc")
      .limit(15)
      .get();
    const rawHistoryDocs = historySnap.docs.reverse(); // Chronological: [Older ... Newest]

    // 3. INTENT RESOLUTION
    const intents = resolveIntent(userPrompt);

    // 4. CONTEXT RESOLUTION (Short-Circuit Pipeline)
    let referencedMessageIndices: number[] = [];
    
    if (targetMessageIds && targetMessageIds.length > 0) {
      // Priority 1: Explicit Tags (Short-circuit implicit search)
      targetMessageIds.forEach(tid => {
        const idx = rawHistoryDocs.findIndex(doc => doc.id === tid);
        if (idx !== -1) referencedMessageIndices.push(idx);
      });
    } else {
      // Priority 2: Implicit Search (Relative Index Mapping)
      const relIdx = resolveContextIndex(userPrompt, rawHistoryDocs.length);
      if (relIdx !== null) {
        // Map relative index back to rawHistory index
        // resolveContextIndex returns 0 for newest AI, 1 for prev user...
        const actualIdx = (rawHistoryDocs.length - 1) - relIdx;
        if (actualIdx >= 0) referencedMessageIndices.push(actualIdx);
      }
    }

    // 5. HYDRATION (Full-Fidelity for referenced, Skeleton for others)
    const history: AIChatMessage[] = [];
    for (let i = 0; i < rawHistoryDocs.length; i++) {
      const doc = rawHistoryDocs[i];
      const d = doc.data();
      let content = d.content;

      const isReferenced = referencedMessageIndices.includes(i);

      if (d.role === "model") {
        try {
          const parsed = JSON.parse(content);
          if (!isReferenced) {
            // Skeletonize: Keep text and signatures (the "Minimum Context")
            if (parsed.questions) {
              parsed.questions = parsed.questions.map((q: any) => ({
                text: q.text,
                type: q.type,
                signatures: q.signatures,
              }));
            }
          }
          // Always strip hidden cases and solutions from history
          if (parsed.questions) {
             parsed.questions = parsed.questions.map((q: any) => {
                const { hiddenTestCases, solutions, ...rest } = q;
                return rest;
             });
          }
          delete parsed.message;
          content = JSON.stringify(parsed);
        } catch (e) {}
      }

      if (d.role === "user" && d.references && Array.isArray(d.references) && d.references.length > 0) {
        const labels = d.references.map((r: any) => r.label).join(", ");
        content += `\n(Attached Context: ${labels})`;
      }

      history.push({ role: d.role as "user" | "model", content });
    }

    // Ensure history starts with a user message
    while (history.length > 0 && history[0].role !== "user") history.shift();

    // 6. DYNAMIC PROMPTING & CONTEXT
    const systemPrompt = getSystemPrompt(intents);
    const { contextStr, references } = await fetchContextData(orgId, jobId, interviewId, groupIds, specificQuestionIds);

    // 7. EXECUTION
    const parsed = await engine.chat(history, userPrompt, contextStr, systemPrompt);

    // 8. Validation & Patching
    if (parsed.intent === "QUESTIONS" && parsed.questions && parsed.questions.length > 0) {
      const validatedQuestions: typeof parsed.questions = [];
      for (let q of parsed.questions) {
        if (q.type === "CODE") {
          if (!q.signatures || Object.keys(q.signatures).length === 0) continue;
          const validation = SignatureValidator.validate(q as any);
          if (!validation.isValid) {
            console.error("Signature Validation Failed:", validation.error);
            continue; 
          }
          validatedQuestions.push((validation.patchedQuestion as any) || q);
        } else {
          validatedQuestions.push(q);
        }
      }
      parsed.questions = validatedQuestions;
    }

    // 9. PERSISTENCE
    const now = new Date();
    const userMsgRef = chatRef.doc();
    const modelMsgRef = chatRef.doc();

    const batch = adminDb.batch();
    batch.set(userMsgRef, {
      role: "user",
      content: userPrompt,
      references: references,
      timestamp: now,
    });
    batch.set(modelMsgRef, {
      role: "model",
      content: JSON.stringify(parsed),
      intent: parsed.intent,
      timestamp: new Date(now.getTime() + 50),
    });
    batch.update(sessionRef, { updatedAt: now });
    await batch.commit();

    // 10. Auto-Titling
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
        await sessionRef.update({ title: newTitle, namingStatus: "COMPLETED" });
      }
    } catch (e) {
      console.error("Titling error:", e);
    }

    return { success: true, data: parsed, messageIds: [userMsgRef.id, modelMsgRef.id] };

  } catch (err: any) {
    console.error("AI Gen Error:", err);
    return { success: false, error: err.message || "AI generation failed." };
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
      const timestamp = data.timestamp
        ? {
            seconds: data.timestamp._seconds ?? data.timestamp.seconds,
            nanoseconds:
              data.timestamp._nanoseconds ?? data.timestamp.nanoseconds,
          }
        : null;

      // If it's a model response, it's stored as a JSON string
      if (data.role === "model") {
        try {
          return {
            ...data,
            timestamp,
            parsed: JSON.parse(data.content),
            id: doc.id,
          };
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
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions`,
      )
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
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`,
    );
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
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions`,
      )
      .orderBy("updatedAt", "desc")
      .limit(10);

    if (cursor) {
      query = query.startAfter(new Date(cursor));
    }

    const snap = await query.get();

    const sessions = snap.docs.map((doc) => {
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

    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`,
    );
    const messagesRef = sessionRef.collection("messages");

    // Cascading delete for messages (Robust loop)
    while (true) {
      const messagesSnap = await messagesRef.limit(500).get();
      if (messagesSnap.empty) break;
      const batch = adminDb.batch();
      messagesSnap.docs.forEach((doc) => batch.delete(doc.ref));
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

export async function deleteAIChatMessages(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  messageIds: string[],
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);
    const chatRef = adminDb.collection(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}/messages`,
    );
    const batch = adminDb.batch();
    messageIds.forEach((id) => batch.delete(chatRef.doc(id)));
    await batch.commit();
    return { success: true };
  } catch (err) {
    console.error("Failed to delete AI chat messages:", err);
    return { success: false, error: "Failed to clean up aborted messages" };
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
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`,
    );
    await sessionRef.update({
      title: newTitle.trim(),
      namingStatus: "COMPLETED", // Manually renamed, AI should not touch it
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to rename AI chat session:", err);
    return { success: false, error: "Failed to rename session" };
  }
}
