"use server";

import { adminDb } from "@/lib/db/db";
import { getCurrentUser } from "@/lib/activity/auth";
import { FieldValue } from "firebase-admin/firestore";

interface ActionResult<T = null> {
  success: boolean;
  data?: T;
  error?: string;
}

// ─── List Notifications ─────────────────────────────

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export async function listNotifications(): Promise<
  ActionResult<{ items: NotificationItem[]; unreadCount: number }>
> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const notifsRef = adminDb.collection(`users/${user.uid}/notifications`);

    // 1. Fetch exactly how many unread notifications exist across the entire DB using aggregation
    const countQuery = await notifsRef.where("read", "==", false).count().get();
    const unreadCount = countQuery.data().count;

    // 2. Fetch a larger batch size (100) to support instantaneous zero-latency client-side filtering
    const snap = await notifsRef.orderBy("created_at", "desc").limit(100).get();

    const items: NotificationItem[] = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        // Safe fallback for old legacy documents without a type
        type: d.type ?? "SYSTEM",
        title: d.title ?? "",
        message: d.message ?? "",
        link: d.link ?? "",
        read: d.read ?? false,
        createdAt: d.created_at?.toDate?.()?.toISOString?.() ?? "",
      };
    });

    return { success: true, data: { items, unreadCount } };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to load notifications";
    return { success: false, error: msg };
  }
}

// ─── Mark Notification as Read ──────────────────────

export async function markNotificationRead(
  notificationId: string,
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    await adminDb
      .doc(`users/${user.uid}/notifications/${notificationId}`)
      .update({ read: true });

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to mark as read";
    return { success: false, error: msg };
  }
}

// ─── Mark All as Read ───────────────────────────────

export async function markAllNotificationsRead(): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const snap = await adminDb
      .collection(`users/${user.uid}/notifications`)
      .where("read", "==", false)
      .get();

    const batch = adminDb.batch();
    snap.docs.forEach((doc) => batch.update(doc.ref, { read: true }));
    await batch.commit();

    return { success: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed";
    return { success: false, error: msg };
  }
}
