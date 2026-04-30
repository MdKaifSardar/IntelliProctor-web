import { z } from "zod";
import { AIProposedQuestionSchema } from "./question";

/**
 * Single source of truth for the communication protocol between the UI and AI.
 * Any changes here will automatically update the AI System Prompt and Response Validation.
 */
export const AIResponseSchema = z.object({
  message: z.string().describe("A friendly message or summary for the user"),
  intent: z.enum(["SYLLABUS", "QUESTIONS", "CHAT"]).describe("The detected intent of the user request"),
  syllabus: z.array(z.object({
    topic: z.string(),
    description: z.string()
  })).optional().describe("Generated syllabus topics"),
  questions: z.array(AIProposedQuestionSchema).optional().describe("Generated or modified question sets")
});

export type AIResponse = z.infer<typeof AIResponseSchema>;
