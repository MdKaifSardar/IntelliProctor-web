import { z } from "zod";
import { AIInterviewConfigSchema } from "./ai-interview";

export const DeliveryMethodSchema = z.enum(["WEB", "DESKTOP", "AI_INTERVIEW_WEB"]).default("DESKTOP");
export type DeliveryMethod = z.infer<typeof DeliveryMethodSchema>;

export const InterviewStatusSchema = z.enum([
  "DRAFT",
  "SCHEDULED",
  "ACTIVE",
  "COMPLETED",
  "ARCHIVED",
]);
export type InterviewStatus = z.infer<typeof InterviewStatusSchema>;

export const DetectionConfigSchema = z.object({
  active_modules: z.array(z.string()).default(["face", "object", "audio"]),
  forbidden_objects: z.array(z.string()).default(["cell phone", "book"]),
  confidence_threshold: z.number().min(0).max(1).default(0.6),
  noise_sensitivity: z.number().min(0).max(1).default(0.7),
  gaze_sensitivity: z.number().min(0).max(1).default(0.5),
  face_absence_timeout: z.number().int().min(1).default(10), // seconds
  ai_config: AIInterviewConfigSchema.optional(),
});

export type DetectionConfig = z.infer<typeof DetectionConfigSchema>;

export const InterviewSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(2),
  delivery_method: DeliveryMethodSchema,
  config: DetectionConfigSchema,
  status: InterviewStatusSchema.default("DRAFT"),
  scheduled_start: z.string().optional(), // ISO 8601
  scheduled_end: z.string().optional(),
  buffer_minutes: z.number().int().default(5),
  created_by: z.string(),
  created_at: z.any(),
  updated_at: z.any(),
});

export type Interview = z.infer<typeof InterviewSchema>;

// ─── Create Interview Input ─────────────────────────

export const CreateInterviewSchema = z.object({
  title: z.string().min(2, "Interview title is required"),
  delivery_method: DeliveryMethodSchema,
  config: DetectionConfigSchema.optional(),
  scheduled_start: z.string().optional(),
  scheduled_end: z.string().optional(),
  buffer_minutes: z.number().int().default(5),
});

export type CreateInterviewInput = z.infer<typeof CreateInterviewSchema>;
