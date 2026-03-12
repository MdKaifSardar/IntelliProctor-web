import { z } from "zod";

// ─── Invite ─────────────────────────────────────────

export const InviteStatusSchema = z.enum(["PENDING", "ACCEPTED", "EXPIRED"]);
export type InviteStatus = z.infer<typeof InviteStatusSchema>;

export const InviteSchema = z.object({
  id: z.string().optional(),
  email: z.string().email(),
  role: z.enum(["ORG_ADMIN", "HIRING_MANAGER"]),
  token_hash: z.string(),
  expires_at: z.any(),
  status: InviteStatusSchema.default("PENDING"),
  created_by: z.string(),
  created_at: z.any(),
});

export type Invite = z.infer<typeof InviteSchema>;

// ─── Create Invite Input ────────────────────────────

export const CreateInviteSchema = z.object({
  email: z.string().email("Please enter a valid email"),
  role: z.enum(["ORG_ADMIN", "HIRING_MANAGER"]),
});

export type CreateInviteInput = z.infer<typeof CreateInviteSchema>;
