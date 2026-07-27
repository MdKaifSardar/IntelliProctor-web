import { z } from "zod";
import { AIInterviewTurnSchema, AIInterviewEvaluationResultSchema } from "./ai-interview";

// ─── Session ────────────────────────────────────────

export const SessionStatusSchema = z.enum([
  "INVITED",
  "IN_PROGRESS",
  "COMPLETED",
  "FLAGGED",
]);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const RiskEventSchema = z.object({
  type: z.string(), // e.g., "face_absent", "tab_switch", "forbidden_object"
  timestamp: z.string(),
  details: z.string().optional(),
  severity: z.number().min(0).max(1).optional(),
});

export type RiskEvent = z.infer<typeof RiskEventSchema>;

export const SessionSchema = z.object({
  id: z.string().optional(),
  candidate_uid: z.string(),
  candidate_email: z.string().email(),
  interview_id: z.string(),
  job_id: z.string(),
  org_id: z.string(),
  scheduled_start: z.string().optional(),
  scheduled_end: z.string().optional(),
  status: SessionStatusSchema.default("INVITED"),
  risk_score: z.number().min(0).max(1).optional(),
  risk_events: z.array(RiskEventSchema).default([]),
  ai_transcript: z.array(AIInterviewTurnSchema).optional(),
  ai_evaluation: AIInterviewEvaluationResultSchema.optional(),
  created_at: z.any(),
});

export type Session = z.infer<typeof SessionSchema>;
