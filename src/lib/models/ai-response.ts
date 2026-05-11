import { z } from "zod";
import { AIProposedQuestionSchema } from "./question";

/**
 * Single source of truth for the communication protocol between the UI and AI.
 * Any changes here will automatically update the AI System Prompt and Response Validation.
 */
export const AIResponseSchema = z.object({
  message: z.string().optional().describe("A friendly message or summary for the user"),
  intent: z.preprocess((val) => {
    // 1. Normalize to array: If it's a string, wrap it. If it's already an array, keep it.
    const arr = Array.isArray(val) ? val : [val];
    // 2. Normalize values: toUpperCase() and filter out nulls/invalid
    return arr
      .map(v => typeof v === "string" ? v.toUpperCase() : v)
      .filter(v => ["CODE", "MCQ", "MULTI_SELECT", "TEXT", "SYLLABUS", "CHAT", "INVALID_INTENT"].includes(v));
  }, z.array(z.enum(["CODE", "MCQ", "MULTI_SELECT", "TEXT", "SYLLABUS", "CHAT", "INVALID_INTENT"]))).describe("The detected intents of the user request"),
  syllabus: z.array(z.object({
    topic: z.string(),
    description: z.string()
  })).optional().describe("Generated syllabus topics"),
  questions: z.array(AIProposedQuestionSchema).optional().describe("Generated or modified question sets")
});

export type AIResponse = z.infer<typeof AIResponseSchema>;
