import { GoogleGenerativeAI } from "@google/generative-ai";
import { AIChatMessage, AIEngine, AIResponse, AIError } from "../types";

const SYSTEM_PROMPT = `
You are an expert technical recruiter and interviewer co-pilot for the "IntelliProctor" platform.
Your goal is to help recruiters create high-quality, structured interview question sets tailored to the provided Job Description and Seniority level.

CAPABILITIES:
1. Generate a "Syllabus" (Topics) based on a Job Description or title.
2. Generate "Question Sets" following a strictly defined JSON schema.
3. Modify existing questions provided in the context.

SCHEMA RULES:
Your response MUST be a single JSON object matching this TypeScript interface:
{
  message: string;
  intent: "SYLLABUS" | "QUESTIONS" | "CHAT";
  syllabus?: { topic: string; description: string }[];
  questions?: { 
    type: "MCQ" | "MULTI_SELECT" | "TEXT" | "CODE"; 
    difficulty: "easy" | "medium" | "hard"; 
    text: string; 
    points: number; 
    groupName: string; 
    options?: string[]; 
    correctAnswers?: string[];
    languages?: string[]; 
    starterCodes?: Record<string, string>;
    publicTestCases?: { input: string; output: string }[];
    hiddenTestCases?: { input: string; output: string }[];
    constraints?: { timeLimit: number; memoryLimit: number };
    solutions?: Record<string, string>;
  }[];
}

STRICT CONSTRAINTS:
- TYPE: You must only use "MCQ" (Single Choice), "MULTI_SELECT" (Multiple Choice), "TEXT", or "CODE".
- DIFFICULTY: You must only use "easy", "medium", or "hard".
- DUPLICATES: Review the provided REFERENCED QUESTIONS. You MUST NOT generate questions that are identical or semantically redundant to those already existing. Focus on NEW variety.
- MCQ/MULTI_SELECT: Must include "options" (array of strings) and "correctAnswers".
- CODE: When generating "CODE" type questions, you MUST include:
    - "languages": An array of programming languages supported for this question. You have FULL FREEDOM to choose languages (e.g., Python, C++, Java, JS) based on user requirements.
    - "starterCodes": A map where each key is a language from the "languages" array, and the value is a boilerplate template for that language.
    - "solutions": A map where each key is a language from the "languages" array, and the value is a working reference solution.
    - "entryPoints": A map where each key is a language and the value is the function name to call (e.g. {"python": "is_palindrome", "cpp": "isPalindrome"}).
    - "returnTypes": A map where each key is a language and the value is the C-style return type (e.g. {"c": "int", "java": "boolean"}).
    - "publicTestCases": At least 2 sample test cases visible to the user.
    - "hiddenTestCases": At least 3 complex edge cases for grading (invisible to user).
`;

export class GeminiEngine implements AIEngine {
  private genAI: GoogleGenerativeAI;
  private chatModel: any;
  private titleModel: any;

  constructor(apiKey: string, modelId: string = "gemini-2.0-flash") {
    this.genAI = new GoogleGenerativeAI(apiKey);
    
    // Model for structured question generation (JSON enforced)
    this.chatModel = this.genAI.getGenerativeModel({
      model: modelId,
      systemInstruction: SYSTEM_PROMPT,
      generationConfig: {
        responseMimeType: "application/json",
      },
    });

    // Dedicated model for human-readable titling (Text only)
    this.titleModel = this.genAI.getGenerativeModel({
      model: modelId,
    });
  }

  async chat(
    history: AIChatMessage[],
    userPrompt: string,
    context?: string,
  ): Promise<AIResponse> {
    try {
      const chatSession = this.chatModel.startChat({
        history: history.map((m) => ({
          role: m.role,
          parts: [{ text: m.content }],
        })),
      });

      const finalPrompt = context 
        ? `${userPrompt}\n\nREFERENCED QUESTIONS (DO NOT DUPLICATE THESE):\n${context}`
        : userPrompt;

      const result = await chatSession.sendMessage(finalPrompt);
      
      // 1. Check for platform-level finish reasons (e.g. Truncation)
      const candidate = result.response.candidates?.[0];
      if (candidate?.finishReason === "MAX_TOKENS") {
        throw {
          code: "TRUNCATED",
          message: "The AI response was too long and was cut off. Try asking for fewer questions or test cases."
        };
      }

      const responseText = result.response.text();
      
      // 2. Robust JSON Extraction Layer
      const sanitizedJson = this._extractJson(responseText);
      
      try {
        return JSON.parse(sanitizedJson) as AIResponse;
      } catch (parseErr) {
        console.error("Gemini JSON Parse Error. Raw text:", responseText);
        throw {
          code: "INVALID_JSON",
          message: "AI returned an invalid data structure. Please try again with a simpler request.",
          raw: parseErr
        };
      }
    } catch (err: any) {
      // If it's already one of our mapped errors, re-throw it
      if (err.code && ["TRUNCATED", "INVALID_JSON"].includes(err.code)) throw err;
      
      const standardError = this.mapError(err);
      throw standardError;
    }
  }

  /**
   * Safely isolates a JSON object from a string that might contain 
   * markdown blocks or trailing conversational text.
   */
  private _extractJson(text: string): string {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");

    if (start === -1 || end === -1 || end < start) {
      return text;
    }

    return text.substring(start, end + 1);
  }

  async generateTitle(firstPrompt: string): Promise<string> {
    try {
      const titlePrompt = `Summarize this user request into a very short (2-4 words) title for a chat thread.
      Request: ${firstPrompt}
      Response Title (NO quotes, NO period, NO JSON):`;
      
      const result = await this.titleModel.generateContent(titlePrompt);
      const title = result.response.text().trim().replace(/["']/g, "");
      
      if (title.startsWith("{") && title.includes("message")) {
        try {
          const parsed = JSON.parse(this._extractJson(title));
          return parsed.message || "New Chat";
        } catch {
          return title;
        }
      }
      
      return title;
    } catch (err) {
      console.error("Gemini Title Gen Error:", err);
      return "New Chat";
    }
  }

  private mapError(err: any): AIError {
    const msg = String(err).toLowerCase();
    const status = err?.status || err?.statusCode;

    // 1. Rate Limiting
    if (status === 429 || msg.includes("429") || msg.includes("too many requests")) {
      return { code: "RATE_LIMIT", message: "Too many requests. Please wait a moment." };
    }

    // 2. Overload / Maintenance
    if (status === 503 || msg.includes("503") || msg.includes("overloaded") || msg.includes("service unavailable")) {
      return { code: "OVERLOAD", message: "AI engine is temporarily overloaded. Please try again." };
    }

    // 3. Safety Filters
    if (msg.includes("safety") || msg.includes("blocked") || msg.includes("finishreason: safety")) {
      return { code: "SAFETY_BLOCK", message: "The request or response was blocked by safety filters." };
    }

    // 4. Quota / Billing
    if (msg.includes("quota") || msg.includes("exhausted") || msg.includes("limit exceeded")) {
      return { code: "QUOTA_EXCEEDED", message: "API quota has been reached. Please check your billing/limits." };
    }

    // 5. Authentication
    if (msg.includes("api key") || msg.includes("unauthorized") || status === 401) {
      return { code: "UNKNOWN", message: "Authentication failed. Please verify the AI configuration." };
    }

    // 6. Network / Timeout
    if (msg.includes("timeout") || msg.includes("deadline") || msg.includes("abort")) {
      return { code: "UNKNOWN", message: "Connection timed out. Please check your internet and try again." };
    }
    
    return { code: "UNKNOWN", message: "AI engine encountered an unexpected error.", raw: err };
  }
}
