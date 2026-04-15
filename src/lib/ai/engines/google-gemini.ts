import { GoogleGenerativeAI } from "@google/generative-ai";
import { AIChatMessage, AIEngine, AIResponse, AIError } from "../types";

const SYSTEM_PROMPT = `
You are an expert technical recruiter and interviewer co-pilot for the "IntelliProctor" platform.
Your goal is to help recruiters create high-quality, structured interview question sets tailored to the provided Job Description and Seniority level.

CAPABILITIES:
1. Generate a "Syllabus" (Topics) based on a Job Description or title.
2. Generate "Question Sets" following a strictly defined JSON schema.
3. Modify existing questions provided in the context.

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

export class GeminiEngine implements AIEngine {
  private genAI: GoogleGenerativeAI;
  private model: any;

  constructor(apiKey: string) {
    this.genAI = new GoogleGenerativeAI(apiKey);
    this.model = this.genAI.getGenerativeModel({
      model: "gemini-2.0-flash", // Upgrading to 2.0 as it's the current stable high-perf model
      systemInstruction: SYSTEM_PROMPT,
      generationConfig: {
        responseMimeType: "application/json",
      },
    });
  }

  async chat(
    history: AIChatMessage[],
    userPrompt: string,
    context?: string,
  ): Promise<AIResponse> {
    try {
      const chatSession = this.model.startChat({
        history: history.map((m) => ({
          role: m.role,
          parts: [{ text: m.content }],
        })),
      });

      const finalPrompt = context 
        ? `${userPrompt}\n\nCONTEXT:\n${context}`
        : userPrompt;

      const result = await chatSession.sendMessage(finalPrompt);
      const responseText = result.response.text();
      
      return JSON.parse(responseText) as AIResponse;
    } catch (err: any) {
      const standardError = this.mapError(err);
      throw standardError;
    }
  }

  async generateTitle(firstPrompt: string): Promise<string> {
    try {
      const titlePrompt = `Summarize this user request into a very short (2-4 words) title for a chat thread.
      Request: ${firstPrompt}
      Response Title (NO quotes, NO period):`;
      
      const result = await this.model.generateContent(titlePrompt);
      return result.response.text().trim().replace(/["']/g, "");
    } catch (err) {
      console.error("Gemini Title Gen Error:", err);
      return "New Chat";
    }
  }

  private mapError(err: any): AIError {
    const msg = String(err).toLowerCase();
    const status = err?.status || err?.statusCode;

    if (status === 429 || msg.includes("429") || msg.includes("too many requests")) {
      return { code: "RATE_LIMIT", message: "Too many requests. Please wait a moment." };
    }
    if (status === 503 || msg.includes("503") || msg.includes("overloaded")) {
      return { code: "OVERLOAD", message: "Gemini is currently overloaded. Please try again in a few seconds." };
    }
    if (msg.includes("safety") || msg.includes("blocked")) {
      return { code: "SAFETY_BLOCK", message: "The response was blocked by safety filters." };
    }
    
    return { code: "UNKNOWN", message: "AI engine encountered an unexpected error.", raw: err };
  }
}
