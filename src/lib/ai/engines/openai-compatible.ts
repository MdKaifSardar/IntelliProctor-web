import { z } from "zod";
import OpenAI from "openai";
import { AIChatMessage, AIEngine, AIResponse, AIError } from "../types";
import { AIResponseSchema } from "../../models/ai-response";
import { SYSTEM_PROMPT } from "../prompts";
import { extractJson } from "../utils";

export class OpenAICompatibleEngine implements AIEngine {
  private client: OpenAI;
  private modelId: string;

  constructor(apiKey: string, baseURL: string, modelId: string) {
    this.modelId = modelId;
    this.client = new OpenAI({
      apiKey: apiKey,
      baseURL: baseURL,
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
      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
        { role: "system", content: systemPromptOverride || SYSTEM_PROMPT },
      ];

      // Add history
      for (const msg of history) {
        messages.push({
          role: msg.role === "model" ? "assistant" : "user",
          content: msg.content,
        });
      }

      // Add current prompt
      const finalPrompt = context 
        ? `${userPrompt}\n\nREFERENCED QUESTIONS (DO NOT DUPLICATE THESE):\n${context}`
        : userPrompt;
      
      messages.push({ role: "user", content: finalPrompt });

      const response = await this.client.chat.completions.create({
        model: this.modelId,
        messages: messages,
        response_format: { type: "json_object" },
      });

      const choice = response.choices[0];
      
      if (choice.finish_reason === "length") {
        throw {
          code: "TRUNCATED",
          message: "The AI response was too long and was cut off. Try asking for fewer questions or test cases."
        };
      }

      const responseText = choice.message.content || "";

      const sanitizedJson = extractJson(responseText);

      let parsedJson: any = null;
      try {
        parsedJson = JSON.parse(sanitizedJson);
        
        // Runtime Schema Validation (Default to AIResponseSchema if none provided)
        const schema = responseSchema || (AIResponseSchema as any as z.ZodType<T>);
        return schema.parse(parsedJson);
      } catch (parseErr) {
        if (parseErr instanceof z.ZodError) {
          console.error("=================== OPENAI / GROQ SCHEMA ERROR ===================");
          console.error("[Zod Issues]:", JSON.stringify(parseErr.issues, null, 2));
          console.error("[Raw AI Parsed JSON]:", JSON.stringify(parsedJson, null, 2));
          console.error("==================================================================");
        }
        throw {
          code: "INVALID_JSON",
          message: "AI returned an invalid data structure. Please try again with a simpler request.",
          raw: parseErr
        };
      }
    } catch (err: any) {
      if (err.code && ["TRUNCATED", "INVALID_JSON"].includes(err.code)) throw err;
      throw this.mapError(err);
    }
  }

  async generateTitle(firstPrompt: string): Promise<string> {
    try {
      const titlePrompt = `Summarize this user request into a very short (2-4 words) title for a chat thread.
      Request: ${firstPrompt}
      Response Title (NO quotes, NO period, NO JSON):`;

      const response = await this.client.chat.completions.create({
        model: this.modelId,
        messages: [
          { role: "user", content: titlePrompt }
        ]
      });

      const title = (response.choices[0]?.message?.content || "").trim().replace(/["']/g, "");

      if (title.startsWith("{") && title.includes("message")) {
        try {
          const parsed = JSON.parse(extractJson(title));
          return parsed.message || "New Chat";
        } catch {
          return title;
        }
      }

      return title || "New Chat";
    } catch (err) {
      return "New Chat";
    }
  }

  private mapError(err: any): AIError {
    const msg = String(err.message || err).toLowerCase();
    const status = err.status;

    // 1. Rate Limiting
    if (status === 429 || msg.includes("429") || msg.includes("too many requests")) {
      return { code: "RATE_LIMIT", message: "Too many requests. Please wait a moment." };
    }

    // 2. Overload / Maintenance
    if (status === 503 || status === 529 || msg.includes("overloaded") || msg.includes("service unavailable")) {
      return { code: "OVERLOAD", message: "AI engine is temporarily overloaded. Please try again." };
    }

    // 3. Safety Filters (Usually 400 or specific code from OpenRouter)
    if (msg.includes("safety") || msg.includes("blocked") || msg.includes("moderation")) {
      return { code: "SAFETY_BLOCK", message: "The request or response was blocked by safety filters." };
    }

    // 4. Quota / Billing
    if (status === 402 || msg.includes("quota") || msg.includes("insufficient_quota")) {
      return { code: "QUOTA_EXCEEDED", message: "API quota has been reached. Please check your billing/limits." };
    }

    // 5. Authentication
    if (status === 401 || msg.includes("api key") || msg.includes("unauthorized")) {
      return { code: "UNKNOWN", message: "Authentication failed. Please verify the AI configuration." };
    }

    // 6. Network / Timeout
    if (status === 408 || msg.includes("timeout") || msg.includes("deadline")) {
      return { code: "UNKNOWN", message: "Connection timed out. Please check your internet and try again." };
    }

    return { code: "UNKNOWN", message: "AI engine encountered an unexpected error.", raw: err };
  }
}
