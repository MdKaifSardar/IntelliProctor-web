import { z } from "zod";

// ─── Notification ───────────────────────────────────

export const NotificationTypeSchema = z.enum([
  "INVITE",
  "INTERVIEW_SCHEDULED",
  "REMINDER",
  "RESULT",
  "ALERT",
]);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationSchema = z.object({
  id: z.string().optional(),
  user_uid: z.string(),
  type: NotificationTypeSchema,
  title: z.string(),
  message: z.string(),
  read: z.boolean().default(false),
  link: z.string().optional(), // deep link to relevant page
  created_at: z.any(),
});

export type Notification = z.infer<typeof NotificationSchema>;
