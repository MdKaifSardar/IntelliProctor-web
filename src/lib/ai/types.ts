import { z } from "zod";
import { AIProposedQuestion } from "../models/question";

export type AIIntent = "CODE" | "MCQ" | "MULTI_SELECT" | "TEXT" | "SYLLABUS" | "CHAT" | "INVALID_INTENT";

export interface AIChatMessage {
  role: "user" | "model";
  content: string;
  intent?: AIIntent[];
}

export interface AIResponse {
  message?: string;
  intent: AIIntent[];
  syllabus?: { topic: string; description: string }[];
  questions?: AIProposedQuestion[];
}

export type AIErrorCode =
  | "RATE_LIMIT"
  | "SAFETY_BLOCK"
  | "OVERLOAD"
  | "INVALID_PROMPT"
  | "TRUNCATED"
  | "QUOTA_EXCEEDED"
  | "INVALID_JSON"
  | "UNKNOWN";

export interface AIError {
  code: AIErrorCode;
  message: string;
  raw?: any;
}

export interface AIEngine {
  chat<T = AIResponse>(
    history: AIChatMessage[],
    userPrompt: string,
    context?: string,
    systemPromptOverride?: string,
    responseSchema?: z.ZodType<T>
  ): Promise<T>;

  generateTitle(firstPrompt: string): Promise<string>;
}
