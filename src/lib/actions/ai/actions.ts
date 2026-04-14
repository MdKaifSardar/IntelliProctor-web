"use server";

import { GoogleGenerativeAI, Part } from "@google/generative-ai";
import { adminDb } from "@/lib/db/db";
import { requireRole } from "@/lib/activity/org";
import { FieldValue } from "firebase-admin/firestore";
import {
  Question,
  QuestionType,
  QuestionDifficulty,
} from "../question/actions";

const SYSTEM_PROMPT = `
You are an expert technical recruiter and interviewer co-pilot for the "IntelliProctor" platform.
Your goal is to help recruiters create high-quality, structured interview question sets tailored to the provided Job Description and Seniority level.

CAPABILITIES:
1. Generate a "Syllabus" (Topics) based on a Job Description or title.
2. Generate "Question Sets" following a strictly defined JSON schema.
3. Modify existing questions provided in the context.

SCHEMA CONSTRAINTS:
- Questions must have: type ("MCQ", "MULTI_SELECT", "TEXT", "CODE"), difficulty ("easy", "medium", "hard"), text, points (number), and groupName (string).
- For MCQ/MULTI_SELECT: include "options" (string[]) and "correctAnswers" (string[]).
- For CODE: include "codeLanguage" (string).
- DO NOT generate IDs or metadata like orgId.

INTENT DETECTION:
- If the user asks for a plan, topics, or what to cover: set intent to "SYLLABUS".
- If the user asks for specific questions or a test: set intent to "QUESTIONS".
- If the user is just chatting or refining: set intent to "CHAT".

Your response MUST be a single JSON object matching this TypeScript interface:
{
  message: string;
  intent: "SYLLABUS" | "QUESTIONS" | "CHAT";
  syllabus?: { topic: string; description: string }[];
  questions?: { 
    type: string; 
    difficulty: string; 
    text: string; 
    points: number; 
    groupName: string; 
    options?: string[]; 
    correctAnswers?: string[];
    codeLanguage?: string;
  }[];
}
`;

interface ChatMessage {
  role: "user" | "model";
  content: string;
}

interface AICoPilotResponse {
  message: string;
  syllabus?: { topic: string; description: string }[];
  questions?: Omit<Question, "id">[];
  intent: "SYLLABUS" | "QUESTIONS" | "CHAT";
}

/**
 * Sanitizes chat history to meet Gemini API requirements:
 * 1. Must start with a 'user' message.
 * 2. Should ideally alternate (Gemini handles some non-alternating, but 'user' start is strict).
 */
function sanitizeHistory(history: ChatMessage[]): ChatMessage[] {
  const sanitized = [...history];
  while (sanitized.length > 0 && sanitized[0].role !== "user") {
    sanitized.shift();
  }
  return sanitized;
}

const genAI = new GoogleGenerativeAI(
  process.env.GOOGLE_AI_STUDIO_API_KEY || "",
);
const model = genAI.getGenerativeModel({
  model: "gemini-2.5-flash",
  systemInstruction: SYSTEM_PROMPT,
  generationConfig: {
    responseMimeType: "application/json",
  },
});

export async function generateAICoPilotResponse(
  orgId: string,
  jobId: string,
  interviewId: string,
  userPrompt: string,
  referencedQuestions?: Question[],
): Promise<{ success: boolean; data?: AICoPilotResponse; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    // 1. Fetch short-term history (Sliding Window: last 10 messages)
    // Optimization: Only select content, role and timestamp to minimize data waste
    const chatRef = adminDb.collection(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chats`,
    );
    const historySnap = await chatRef
      .select("role", "content")
      .orderBy("timestamp", "desc")
      .limit(10)
      .get();

    let history: ChatMessage[] = historySnap.docs.reverse().map((doc) => ({
      role: doc.data().role as "user" | "model",
      content: doc.data().content,
    }));

    // Sanitization Safety Net: Ensure history starts with 'user'
    history = sanitizeHistory(history);

    // 1.5 Fetch Job Context (JD + Seniority)
    const jobSnap = await adminDb.doc(`organizations/${orgId}/jobs/${jobId}`).get();
    let jobContextStr = "";
    if (jobSnap.exists) {
      const data = jobSnap.data() || {};
      const title = data.title || "Unknown Position";
      const seniority = data.seniority || "Not Specified";
      let description = data.description || "No description provided.";
      
      // Safety: Truncate extremely long JDs to preserve context window (max ~1500 chars)
      if (description.length > 1500) {
        description = description.substring(0, 1500) + "... [truncated]";
      }

      jobContextStr = `\n\nJOB CONTEXT:\nPosition: ${title}\nSeniority: ${seniority}\nDescription:\n${description}`;
    }

    // 2. Prepare Pointed Context (Referenced Questions)
    let contextStr = "";
    if (referencedQuestions && referencedQuestions.length > 0) {
      contextStr =
        "\n\nREFERENCED QUESTIONS (Current State):\n" +
        referencedQuestions
          .map((q) =>
            JSON.stringify({
              text: q.text,
              type: q.type,
              difficulty: q.difficulty,
              options: q.options,
              groupName: q.groupId, // We'll map this for the AI
            }),
          )
          .join("\n");
    }

    // 3. Call Gemini
    const chatSession = model.startChat({
      history: history.map((m) => ({
        role: m.role,
        parts: [{ text: m.content }],
      })),
    });

    const finalPrompt =
      userPrompt + jobContextStr + contextStr + "\n\nRemember: Response MUST be JSON.";

    // Using generative model with system instruction (set above)
    // We send the current turn. History is handled by startChat or by manual injection.
    // If we use startChat, we use sendMessage.
    const result = await chatSession.sendMessage(finalPrompt);

    const responseText = result.response.text();
    let parsed: AICoPilotResponse;
    
    try {
      parsed = JSON.parse(responseText);
      // Basic validation: ensure required fields exist
      if (!parsed.message || !parsed.intent) {
        throw new Error("Invalid response structure from AI");
      }
    } catch (parseErr) {
      console.error("AI JSON Parse Error:", parseErr, "Raw Text:", responseText);
      return { success: false, error: "AI returned a malformed response. Please try again." };
    }

    // 4. Persistence (Save user message and model response)
    const batch = adminDb.batch();
    const userMsgRef = chatRef.doc();
    const now = Date.now();

    batch.set(userMsgRef, {
      role: "user",
      content: userPrompt,
      timestamp: new Date(now), // Explicit date for predictable sorting
    });

    const assistantMsgRef = chatRef.doc();
    batch.set(assistantMsgRef, {
      role: "model",
      content: responseText, 
      intent: parsed.intent,
      timestamp: new Date(now + 50), // Guaranteed to be strictly AFTER user prompt
    });

    await batch.commit();

    return { success: true, data: parsed };
  } catch (err) {
    console.error("AI Gen Error:", err);

    let friendlyMessage = "AI generation failed. Please try again.";
    
    // Duck typing for Gemini SDK errors and status codes
    const errorStr = String(err).toLowerCase();
    const status = (err as any)?.status || (err as any)?.statusCode;

    if (status === 503 || errorStr.includes("503") || errorStr.includes("overloaded") || errorStr.includes("high demand")) {
      friendlyMessage = "Gemini is currently overloaded due to high demand. Please wait a few seconds and try again.";
    } else if (status === 429 || errorStr.includes("429") || errorStr.includes("too many requests") || errorStr.includes("rate limit")) {
      friendlyMessage = "Too many requests. Please slow down and wait a moment.";
    } else if (status === 400 || errorStr.includes("400") || errorStr.includes("invalid argument")) {
      friendlyMessage = "The request was too complex or contained invalid data. Try simplifying your prompt.";
    }

    return {
      success: false,
      error: friendlyMessage,
    };
  }
}

export async function clearAIChatHistory(
  orgId: string,
  jobId: string,
  interviewId: string,
): Promise<{ success: boolean; error?: string }> {
  try {
    // Defense in depth: Verify role even if page is restricted
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const chatRef = adminDb.collection(
      `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chats`,
    );

    // Fetch and delete messages (batch limited to 500 for safety)
    const snap = await chatRef.limit(500).get();
    if (snap.empty) return { success: true };

    const batch = adminDb.batch();
    snap.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();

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
): Promise<{ success: boolean; data?: any[]; error?: string }> {
  try {
    await requireRole(orgId, ["ORG_OWNER", "ORG_ADMIN", "HIRING_MANAGER"]);

    const snap = await adminDb
      .collection(
        `organizations/${orgId}/jobs/${jobId}/interviews/${interviewId}/ai_chats`,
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
