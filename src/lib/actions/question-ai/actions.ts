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

import { resolveRouting } from "../../ai/utils/intent-resolver";
import { getSystemPrompt, AITask } from "../../ai/prompts";

/**
 * Builds a numbered list of message summaries for the AI Router.
 * Newer messages get lower indices (0 = newest).
 */
function buildHistorySkeleton(docs: any[]): string {
  // docs is chronological [Older...Newest]
  // We want to map them to indices [Newest=0, ..., Older=N]
  return docs
    .slice()
    .reverse()
    .map((doc, i) => {
      const d = doc.data();
      let summary = d.role === "user" ? `USER: ${d.content.substring(0, 100)}` : "AI: Response";
      if (d.role === "model") {
        try {
          const p = JSON.parse(d.content);
          const intents = Array.isArray(p.intent) ? p.intent : [p.intent];
          if (p.questions && p.questions.length > 0) {
            summary = `AI: Generated ${p.questions.length} questions (${p.questions[0]?.type || "text"})`;
          } else if (intents.includes("SYLLABUS") || (p.syllabus && p.syllabus.length > 0)) {
            summary = "AI: Generated Syllabus";
          } else if (p.message) {
            summary = `AI: ${p.message.substring(0, 50)}${p.message.length > 50 ? "..." : ""}`;
          }
        } catch (e) {}
      }
      return `[${i}]: ${summary}`;
    })
    .join("\n");
}

export async function generateAICoPilotResponse(
  orgId: string,
  jobId: string,
  interviewId: string,
  sessionId: string,
  userPrompt: string,
  groupIds?: string[],
  specificQuestionIds?: string[],
  targetMessageIds?: string[], // Explicit message tagging support
  clientRefs?: any[], // Array of references passed from client for persistence
): Promise<{ success: boolean; data?: AIResponse; error?: string; messageIds?: string[] }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const sessionRef = adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chat_sessions/${sessionId}`);

    // 1. ROUTING (Blind AI + Keyword Fallback - 0 DB Reads for content, 1 for history)
    const lastMsgSnap = await sessionRef.collection("messages")
      .orderBy("timestamp", "desc")
      .limit(1)
      .get();
    const lastIntent = lastMsgSnap.docs[0]?.data()?.intent || [];

    const hasExplicitContext = !!((targetMessageIds && targetMessageIds.length > 0) || 
                               (groupIds && groupIds.length > 0) || 
                               (specificQuestionIds && specificQuestionIds.length > 0));

    const routing = await resolveRouting(userPrompt, {
      hasExplicitContext,
      lastIntent,
      itemTypes: clientRefs?.map(r => r.type) || []
    });
    const intents = routing.tasks;

    // --- GUARDRAIL KILL-SWITCH (Stateless & Token-Saving) ---
    if (intents.includes("INVALID_INTENT")) {
      const rejectionMessage = "I am specialized in Interview Architecture and can only assist with question design, technical evaluation strategy, and curriculum planning. Please let me know how I can help with your interview goals!";
      
      const now = new Date();
      const batch = adminDb.batch();
      const userMsgRef = sessionRef.collection("messages").doc();
      const modelMsgRef = sessionRef.collection("messages").doc();

      batch.set(userMsgRef, {
        role: "user",
        content: userPrompt,
        references: clientRefs || [],
        timestamp: now,
      });
      batch.set(modelMsgRef, {
        role: "model",
        content: JSON.stringify({ message: rejectionMessage, intent: ["INVALID_INTENT"] }),
        intent: ["INVALID_INTENT"],
        timestamp: new Date(now.getTime() + 50),
      });
      await batch.commit();

      return { 
        success: true, 
        data: { message: rejectionMessage, intent: ["INVALID_INTENT"] },
        messageIds: [userMsgRef.id, modelMsgRef.id]
      };
    }

    // 2. DUAL-TRACK CONTEXT RESOLUTION
    let resolvedDocs: any[] = [];

    // --- Track 1: Explicit UI Tags (fetch directly by ID, no limit) ---
    if (targetMessageIds && targetMessageIds.length > 0) {
      const docRefs = targetMessageIds.map(tid =>
        sessionRef.collection("messages").doc(tid)
      );
      const snapshots = await adminDb.getAll(...docRefs);
      snapshots.forEach(snap => {
        if (snap.exists) resolvedDocs.push(snap);
      });
    }

    // --- Track 2: Implicit Natural Language References (limit 4) ---
    if (!targetMessageIds?.length && routing.hasReference) {
      const historySnap = await sessionRef.collection("messages")
        .select("role", "content", "references")
        .orderBy("timestamp", "desc")
        .limit(4)
        .get();

      const recentDocs = historySnap.docs.reverse(); // [Older...Newest]

      if (routing.reference) {
        const actualIdx = (recentDocs.length - 1) - routing.reference.index;
        if (actualIdx >= 0) {
          const docData = recentDocs[actualIdx].data();
          const contentLower = docData.content.toLowerCase();
          if (!routing.reference.keyword || contentLower.includes(routing.reference.keyword.toLowerCase())) {
            resolvedDocs.push(recentDocs[actualIdx]);
          } else {
            // Keyword mismatch — search all 4 for the keyword
            const fallback = recentDocs.find(d => d.data().content.toLowerCase().includes(routing.reference!.keyword.toLowerCase()));
            if (fallback) resolvedDocs.push(fallback);
          }
        }
      }
    }

    // --- Track 3: External Entity Context (Questions/Groups) ---
    const externalContext = await fetchContextData(
      orgId,
      jobId,
      interviewId,
      groupIds,
      specificQuestionIds,
    );
    
    // 3. HYDRATION (Sanitize and attach resolved messages)
    const history: AIChatMessage[] = [];

    // Prepend ground-truth context if available
    if (externalContext.contextStr) {
        history.push({
            role: "model",
            content: JSON.stringify({
                message: `[INTERVIEW CONTEXT HYDRATED]\n${externalContext.contextStr}`,
                intent: ["CONTEXT"]
            })
        });
    }

    resolvedDocs.forEach(doc => {
        const d = doc.data();
        let content = d.content;

        if (d.role === "model") {
            try {
              const parsed = JSON.parse(content);
              // Security: Always strip hidden data from context sent back to AI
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

        history.push({ role: d.role as "user" | "model", content });
    });    // 4. Fetch Session, Interview Delivery Method & Model Choice
    const [sessionSnap, intSnap] = await Promise.all([
      sessionRef.get(),
      adminDb.doc(`organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}`).get(),
    ]);

    const sessionData = sessionSnap.data();
    const modelId = sessionData?.modelId || DEFAULT_MODEL_ID;

    const intData = intSnap.data();
    const deliveryMethod = intData?.delivery_method ?? intData?.deliveryMethod ?? intData?.config?.delivery_method;

    // Intent Sanitizer Guard for AI Voice Interviews
    let finalIntents = intents;
    if (deliveryMethod === "AI_INTERVIEW_WEB") {
      finalIntents = intents.map((t) => (t === "MCQ" || t === "MULTI_SELECT" ? "TEXT" : t));
    }
    
    const engine = getAIEngine(modelId);

    // 5. Build Dynamic System Prompt
    const systemPromptOverride = getSystemPrompt(finalIntents, deliveryMethod);

    // 6. Generate Response & Title (Concurrent)
    const promises: Promise<any>[] = [
      engine.chat(history, userPrompt, undefined, systemPromptOverride)
    ];

    // Naming Trigger (Non-blocking check)
    let titlePromise: Promise<string | undefined> | null = null;
    if (sessionData?.namingStatus === "PENDING") {
      const timeoutPromise = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 3000));
      titlePromise = Promise.race([
        engine.generateTitle(userPrompt).catch(() => undefined),
        timeoutPromise
      ]);
      promises.push(titlePromise);
    }

    const results = await Promise.all(promises);
    const response = results[0];
    const newTitle = titlePromise ? results[1] : undefined;

    // 7. Safety Check: Detect "Schema Echo"
    const rawResponse = response as any;
    if (rawResponse.$schema || rawResponse.definitions || (rawResponse.$ref && !rawResponse.intent)) {
      throw new Error("AI returned a template instead of actual content. Please try a more specific request.");
    }

    const parsed = response;

    // Post-Processing & Validation Guard for AI Voice Interviews
    if (deliveryMethod === "AI_INTERVIEW_WEB" && parsed.questions) {
      parsed.questions = parsed.questions.map((q: any) => {
        // Ensure key concepts rubric is present & valid
        if (!q.rubric || !q.rubric.key_concepts || q.rubric.key_concepts.length === 0) {
          q.rubric = {
            key_concepts: [
              {
                id: "c_1",
                name: q.text ? q.text.substring(0, 35) : "Technical Proficiency",
                criteria: `Demonstrates solid understanding of ${q.text || "topic"}`,
                weight: 100,
              },
            ],
          };
        } else {
          // Auto-assign missing concept IDs and balance weights if needed
          const conceptsCount = q.rubric.key_concepts.length;
          const defaultWeight = Math.floor(100 / (conceptsCount || 1));
          
          q.rubric.key_concepts = q.rubric.key_concepts.map((c: any, idx: number) => ({
            id: c.id || `c_${idx + 1}`,
            name: c.name || `Technical Concept ${idx + 1}`,
            criteria: c.criteria || "Demonstrates core understanding",
            weight: typeof c.weight === "number" && c.weight > 0 ? c.weight : defaultWeight,
          }));
        }

        // Force type to TEXT or CODE
        if (q.type !== "CODE") {
          q.type = "TEXT";
        }

        // Standardize prompt card title and type for CODE topics
        if (q.prompt_card || q.promptCard) {
          const card = q.prompt_card || q.promptCard;
          q.prompt_card = {
            title: card.title || "Visual Code Reference",
            card_type: card.card_type === "CODE" ? "CODE_SNIPPET" : (card.card_type || "CODE_SNIPPET"),
            content: card.content || "",
          };
        }

        // Clean up unused standard fields
        delete q.options;
        delete q.correctAnswers;
        delete q.signatures;
        delete q.starterCodes;
        delete q.solutions;
        delete q.publicTestCases;
        delete q.hiddenTestCases;
        return q;
      });
    }

    // 8. Signature Validation for standard web coding questions
    if (deliveryMethod !== "AI_INTERVIEW_WEB" && finalIntents.includes("CODE") && parsed.questions) {
      parsed.questions = parsed.questions.map((q: any) => {
        if (q.type === "CODE") {
          const validation = SignatureValidator.validate(q as any);
          return validation.patchedQuestion || q;
        }
        return q;
      });
    }

    // 9. Persist to DB
    const now = new Date();
    const batch = adminDb.batch();
    const userMsgRef = sessionRef.collection("messages").doc();
    const modelMsgRef = sessionRef.collection("messages").doc();

    // Merge client references with resolved external references for full transparency
    const finalRefs = [...(clientRefs || [])];
    if (externalContext.references?.length) {
      externalContext.references.forEach(ref => {
        if (!finalRefs.some(r => r.id === ref.id)) {
          finalRefs.push(ref);
        }
      });
    }

    batch.set(userMsgRef, {
      role: "user",
      content: userPrompt,
      references: finalRefs,
      timestamp: now,
    });
    batch.set(modelMsgRef, {
      role: "model",
      content: JSON.stringify(parsed),
      intent: parsed.intent,
      timestamp: new Date(now.getTime() + 50),
    });
    
    const sessionUpdateObj: any = { updatedAt: now };
    if (newTitle) {
      sessionUpdateObj.title = newTitle;
      sessionUpdateObj.namingStatus = "COMPLETED";
    }
    batch.update(sessionRef, sessionUpdateObj);
    await batch.commit();

    return { success: true, data: parsed, messageIds: [userMsgRef.id, modelMsgRef.id] };

  } catch (err: any) {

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

    return { success: false, error: "Failed to rename session" };
  }
}
