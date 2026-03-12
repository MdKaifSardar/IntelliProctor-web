import { z } from "zod";

// ─── Member ─────────────────────────────────────────

export const OrgRoleSchema = z.enum([
  "ORG_OWNER",
  "ORG_ADMIN",
  "HIRING_MANAGER",
]);
export type OrgRole = z.infer<typeof OrgRoleSchema>;

export const MemberSchema = z.object({
  uid: z.string(),
  role: OrgRoleSchema,
  joined_at: z.any(),
  invited_by: z.string().optional(),
});

export type Member = z.infer<typeof MemberSchema>;
