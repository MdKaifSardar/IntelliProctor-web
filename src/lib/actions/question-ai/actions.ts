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

export async function generateAICoPilotResponse(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  userPrompt: string,
  groupIds?: string[],
  specificQuestionIds?: string[],
): Promise<{
  success: boolean;
  data?: AIResponse;
  error?: string;
  messageIds?: string[];
}> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    // 1. Fetch the session to get the modelId
    const sessionRef = adminDb.doc(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`,
    );
    const sessionSnap = await sessionRef.get();
    const sessionData = sessionSnap.data();
    const modelId = sessionData?.modelId || DEFAULT_MODEL_ID;

    // 2. Initialize the correct engine
    const engine = getAIEngine(modelId);

    // 3. Fetch short-term history (Sliding Window: last 15 messages)
    const chatRef = sessionRef.collection("messages");
    const historySnap = await chatRef
      .select("role", "content", "references")
      .orderBy("timestamp", "desc")
      .limit(15)
      .get();

    // Referential Keyword Detection
    const keywords = [
      "previous",
      "prev",
      "above",
      "last",
      "earlier",
      "update",
      "change",
      "modify",
      "correct",
      "fix",
      "add",
      "remove",
    ];
    const isReferential = keywords.some((k) =>
      userPrompt.toLowerCase().includes(k),
    );

    let history: AIChatMessage[] = [];

    if (isReferential) {
      const rawDocs = historySnap.docs.reverse(); // Chronological
      let modelMessagesFromEnd = 0;

      // Process from newest to oldest to determine "Turn"
      const processedMessages: AIChatMessage[] = [];
      for (let i = rawDocs.length - 1; i >= 0; i--) {
        const doc = rawDocs[i];
        const d = doc.data();
        let content = d.content;

        if (d.role === "model") {
          modelMessagesFromEnd++;
          try {
            const parsed = JSON.parse(content);
            if (parsed.questions) {
              parsed.questions = parsed.questions.map((q: any) => {
                // Universal Rule: Always strip hidden test cases
                const { hiddenTestCases, ...baseQ } = q;

                if (modelMessagesFromEnd === 1) {
                  // Turn 1 (Most Recent AI Response)
                  // Keep: text, signatures, starterCodes, publicTestCases
                  // Delete: solutions, message (preamble)
                  const { solutions, ...rest } = baseQ;
                  return rest;
                } else if (modelMessagesFromEnd === 2) {
                  // Turn 2 (Previous AI Response)
                  // Keep: text, signatures
                  // Delete: starterCodes, solutions, publicTestCases
                  const { starterCodes, solutions, publicTestCases, ...rest } =
                    baseQ;
                  return rest;
                } else {
                  // Turn 3-5 (Older AI Responses)
                  if (q.type === "CODE") {
                    // Coding: Keep text and signatures only
                    const {
                      starterCodes,
                      solutions,
                      publicTestCases,
                      ...rest
                    } = baseQ;
                    return rest;
                  } else {
                    // MCQ/Text: Keep text only (strip options)
                    return { text: q.text, type: q.type };
                  }
                }
              });
            }
            // Strip friendly message preamble from history to save tokens
            delete parsed.message;
            content = JSON.stringify(parsed);
          } catch (e) {
            // Fallback for non-JSON content
          }
        }

        // Hydrate user prompts with context labels
        if (
          d.role === "user" &&
          d.references &&
          Array.isArray(d.references) &&
          d.references.length > 0
        ) {
          const labels = d.references.map((r: any) => r.label).join(", ");
          content += `\n(Attached Context: ${labels})`;
        }

        processedMessages.unshift({
          role: d.role as "user" | "model",
          content: content,
        });
      }
      history = processedMessages;
    } else {
      // No keywords: Zero history as per plan
      history = [];
    }

    // Safety Character Cap (~28,000 chars approx 7.5k tokens)
    let totalChars = history.reduce((acc, m) => acc + m.content.length, 0);
    while (totalChars > 28000 && history.length > 0) {
      const removed = history.shift();
      if (removed) totalChars -= removed.content.length;
    }

    // Ensure history starts with a user message if it's not empty
    while (history.length > 0 && history[0].role !== "user") {
      history.shift();
    }

    // 4. Fetch Context
    const { contextStr, references } = await fetchContextData(
      orgId,
      jobId,
      interviewId,
      groupIds,
      specificQuestionIds,
    );

    // 5. AI Generation
    const parsed = await engine.chat(history, userPrompt, contextStr);

    // 5b. Runtime Schema Validation (Centralized in Engine)
    if (
      parsed.intent === "QUESTIONS" &&
      parsed.questions &&
      parsed.questions.length > 0
    ) {
      const validatedQuestions: typeof parsed.questions = [];
      for (let q of parsed.questions) {
        if (q.type === "CODE") {
          if (!q.signatures || Object.keys(q.signatures).length === 0) {
            console.warn(
              "AI generated a CODE question without signatures. Skipping.",
            );
            continue;
          }
          const validation = SignatureValidator.validate(q as any);
          if (!validation.isValid) {
            console.error("Signature Validation Failed:", validation.error);
            const errorMsg = `[AUTO-SKIP] Omitted 1 question due to technical anomalies: ${validation.error}`;
            // If the message doesn't already contain this skip notice, add it
            if (!parsed.message.includes("[AUTO-SKIP]")) {
              parsed.message += `\n\nNote: ${errorMsg}`;
            }
            continue; // Skip this question and move to the next
          }
          validatedQuestions.push((validation.patchedQuestion as any) || q);
        } else {
          validatedQuestions.push(q);
        }
      }
      parsed.questions = validatedQuestions;
    }

    // 6. Persistence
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

    // 7. Transactional Auto-Titling
    try {
      let shouldGenerate = false;
      await adminDb.runTransaction(async (transaction) => {
        const snap = await transaction.get(sessionRef);
        if (!snap.exists) return;

        const data = snap.data();
        if (
          data?.namingStatus === "PENDING" ||
          (!data?.namingStatus && data?.title === "New Chat")
        ) {
          transaction.update(sessionRef, { namingStatus: "PROCESSING" });
          shouldGenerate = true;
        }
      });

      if (shouldGenerate) {
        const newTitle = await engine.generateTitle(userPrompt);
        await sessionRef.update({
          title: newTitle,
          namingStatus: "COMPLETED",
        });
      }
    } catch (titleErr) {
      console.error("Auto-titling failure:", titleErr);
      await sessionRef.update({ namingStatus: "PENDING" });
    }

    return {
      success: true,
      data: parsed,
      messageIds: [userMsgRef.id, modelMsgRef.id],
    };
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
