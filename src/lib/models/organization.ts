import { z } from "zod";

// ─── Organization ───────────────────────────────────

export const OrganizationSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(2, "Organization name must be at least 2 characters"),
  slug: z.string(),
  created_by: z.string(),
  created_at: z.any(),
});

export type Organization = z.infer<typeof OrganizationSchema>;

// ─── Create Org Input ───────────────────────────────

export const CreateOrgSchema = z.object({
  name: z.string().min(2, "Organization name must be at least 2 characters"),
});

export type CreateOrgInput = z.infer<typeof CreateOrgSchema>;
