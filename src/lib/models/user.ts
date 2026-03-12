import { z } from "zod";

// ─── User ───────────────────────────────────────────

export const UserSchema = z.object({
  uid: z.string(),
  email: z.string().email(),
  displayName: z.string().default(""),
  photoURL: z.string().optional(),
  org_ids: z.array(z.string()).default([]),
  created_at: z.any(), // Firestore Timestamp
});

export type User = z.infer<typeof UserSchema>;
