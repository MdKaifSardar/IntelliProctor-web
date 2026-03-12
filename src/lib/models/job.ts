import { z } from "zod";

// ─── Job ────────────────────────────────────────────

export const JobStatusSchema = z.enum(["DRAFT", "ACTIVE", "PAUSED", "CLOSED"]);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const JobSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(2),
  description: z.string().default(""),
  department: z.string().optional(),
  location: z.string().optional(),
  remote: z.boolean().default(false),
  status: JobStatusSchema.default("DRAFT"),
  assigned_managers: z.array(z.string()).default([]),
  created_by: z.string(),
  created_at: z.any(),
  updated_at: z.any(),
});

export type Job = z.infer<typeof JobSchema>;

// ─── Create Job Input ───────────────────────────────

export const CreateJobSchema = z.object({
  title: z.string().min(2, "Job title must be at least 2 characters"),
  description: z.string().default(""),
  department: z.string().optional(),
  location: z.string().optional(),
  remote: z.boolean().default(false),
});

export type CreateJobInput = z.infer<typeof CreateJobSchema>;
