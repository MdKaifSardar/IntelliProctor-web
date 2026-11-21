import { z } from "zod";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { AIChatMessage, AIEngine, AIResponse, AIError } from "../types";
import { AIResponseSchema } from "../../models/ai-response";
import { SYSTEM_PROMPT } from "../prompts";
import { extractJson } from "../utils";

export class GeminiEngine implements AIEngine {
  private genAI: GoogleGenerativeAI;
  private chatModel: any;
  private titleModel: any;

  constructor(apiKey: string, modelId: string = "gemini-2.5-flash") {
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

  async chat<T = AIResponse>(
    history: AIChatMessage[],
    userPrompt: string,
    context?: string,
    systemPromptOverride?: string,
    responseSchema?: z.ZodType<T>
  ): Promise<T> {
    try {
      // If a system prompt override is provided, we need to use a new model instance for this session
      const modelToUse = systemPromptOverride 
        ? this.genAI.getGenerativeModel({
            model: this.chatModel.model, // Reuse the same model ID
            systemInstruction: systemPromptOverride,
            generationConfig: { responseMimeType: "application/json" },
          })
        : this.chatModel;

      const chatSession = modelToUse.startChat({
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
      const sanitizedJson = extractJson(responseText);
      
      let parsedJson: any = null;
      try {
        parsedJson = JSON.parse(sanitizedJson);

        // Runtime Schema Validation (Default to AIResponseSchema if none provided)
        const schema = responseSchema || (AIResponseSchema as any as z.ZodType<T>);
        return schema.parse(parsedJson);
      } catch (parseErr) {
        if (parseErr instanceof z.ZodError) {
          console.error("=================== GEMINI SCHEMA ERROR ===================");
          console.error("[Zod Issues]:", JSON.stringify(parseErr.issues, null, 2));
          console.error("[Raw AI Parsed JSON]:", JSON.stringify(parsedJson, null, 2));
          console.error("===========================================================");
        }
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

  async generateTitle(firstPrompt: string): Promise<string> {
    try {
      const titlePrompt = `Summarize this user request into a very short (2-4 words) title for a chat thread.
      Request: ${firstPrompt}
      Response Title (NO quotes, NO period, NO JSON):`;
      
      const result = await this.titleModel.generateContent(titlePrompt);
      const title = result.response.text().trim().replace(/["']/g, "");
      
      if (title.startsWith("{") && title.includes("message")) {
        try {
          const parsed = JSON.parse(extractJson(title));
          return parsed.message || "New Chat";
        } catch {
          return title;
        }
      }
      
      return title;
    } catch (err) {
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
