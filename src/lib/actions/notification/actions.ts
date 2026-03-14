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

const PAGE_SIZE = 20;

export async function listNotifications(cursor?: string): Promise<
  ActionResult<{
    items: NotificationItem[];
    unreadCount: number;
    hasMore: boolean;
    lastDocId: string | null;
  }>
> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const notifsRef = adminDb.collection(`users/${user.uid}/notifications`);

    // Accurately count total unread using aggregation (no payload download)
    const countQuery = await notifsRef.where("read", "==", false).count().get();
    const unreadCount = countQuery.data().count;

    // Build paginated query using Firestore cursor
    let query = notifsRef.orderBy("created_at", "desc").limit(PAGE_SIZE + 1);

    if (cursor) {
      try {
        const cursorDoc = await notifsRef.doc(cursor).get();
        if (cursorDoc.exists) {
          query = notifsRef
            .orderBy("created_at", "desc")
            .startAfter(cursorDoc)
            .limit(PAGE_SIZE + 1);
        }
        // If cursor doc was deleted, fall back to first page (no-op: query already set)
      } catch {
        // Defensive fallback: ignore invalid cursor, start from beginning
      }
    }

    const snap = await query.get();

    // Fetch PAGE_SIZE + 1 to cheaply detect if there's more without an extra count query
    const hasMore = snap.docs.length > PAGE_SIZE;
    const docs = hasMore ? snap.docs.slice(0, PAGE_SIZE) : snap.docs;
    const lastDocId = docs.length > 0 ? docs[docs.length - 1].id : null;

    const items: NotificationItem[] = docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        // Safe fallback for old legacy documents without a type field
        type: d.type ?? "SYSTEM",
        title: d.title ?? "",
        message: d.message ?? "",
        link: d.link ?? "",
        read: d.read ?? false,
        createdAt: d.created_at?.toDate?.()?.toISOString?.() ?? "",
      };
    });

    return { success: true, data: { items, unreadCount, hasMore, lastDocId } };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to load notifications";
    return { success: false, error: msg };
  }
}

// ─── List ALL Notifications (used when filters are active) ──────────────────
// No cursor, no limit — downloads the full collection for accurate client-side filtering.
// Safe because a user's notification collection is bounded (typically < 500 docs).

export async function listAllNotifications(): Promise<
  ActionResult<{ items: NotificationItem[]; unreadCount: number }>
> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    const notifsRef = adminDb.collection(`users/${user.uid}/notifications`);

    // Parallel fetch: unread count + full document list
    const [countSnap, allSnap] = await Promise.all([
      notifsRef.where("read", "==", false).count().get(),
      notifsRef.orderBy("created_at", "desc").get(),
    ]);

    const unreadCount = countSnap.data().count;

    const items: NotificationItem[] = allSnap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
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

// ─── Delete a single Notification ───────────────────

export async function deleteNotification(
  notificationId: string,
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };

    await adminDb
      .doc(`users/${user.uid}/notifications/${notificationId}`)
      .delete();

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to delete notification";
    return { success: false, error: msg };
  }
}

// ─── Bulk Delete Notifications ───────────────────────

export async function bulkDeleteNotifications(
  notificationIds: string[],
): Promise<ActionResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { success: false, error: "Not authenticated" };
    if (notificationIds.length === 0) return { success: true };

    const batch = adminDb.batch();
    for (const id of notificationIds) {
      const ref = adminDb.doc(`users/${user.uid}/notifications/${id}`);
      batch.delete(ref);
    }
    await batch.commit();

    return { success: true };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to delete notifications";
    return { success: false, error: msg };
  }
}
