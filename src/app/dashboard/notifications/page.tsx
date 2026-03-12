"use client";

import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";
import {
  HiOutlineBell,
  HiOutlineCheckCircle,
  HiOutlineMailOpen,
} from "react-icons/hi";
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/actions/notification/actions";

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  read: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState<string | null>(null);

  const loadNotifications = async () => {
    const res = await listNotifications();
    if (res.success && res.data) {
      setNotifications(res.data.items);
      setUnreadCount(res.data.unreadCount);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkRead = async (id: string) => {
    await markNotificationRead(id);
    loadNotifications();
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead();
    loadNotifications();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <svg
          className="animate-spin h-6 w-6 text-[var(--color-primary)]"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">
            Notifications
          </h1>
          {unreadCount > 0 && (
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              {unreadCount} unread
            </p>
          )}
        </div>
        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllRead}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-[var(--color-primary)] border border-[var(--color-primary)]/20 hover:bg-[var(--color-primary)]/10 transition"
          >
            <HiOutlineCheckCircle className="w-4 h-4" />
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="text-center py-16">
          <HiOutlineBell className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
          <p className="text-[var(--color-text-secondary)]">
            No notifications yet
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {notifications.map((notif) => {
            const isBusy = actionBusy === notif.id;

            return (
              <div
                key={notif.id}
                className={`flex items-start gap-4 p-4 rounded-2xl border transition ${
                  notif.read
                    ? "bg-[var(--color-bg-secondary)] border-[var(--color-border)]"
                    : "bg-[var(--color-primary)]/5 border-[var(--color-primary)]/20"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    notif.read
                      ? "bg-[var(--color-bg-tertiary)]"
                      : "bg-[var(--color-primary)]/10"
                  }`}
                >
                  {notif.read ? (
                    <HiOutlineMailOpen className="w-4 h-4 text-[var(--color-text-secondary)]" />
                  ) : (
                    <HiOutlineBell className="w-4 h-4 text-[var(--color-primary)]" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3
                      className={`text-sm font-medium ${
                        notif.read
                          ? "text-[var(--color-text-secondary)]"
                          : "text-[var(--color-text)]"
                      }`}
                    >
                      {notif.title}
                    </h3>
                    {notif.createdAt && (
                      <span className="text-xs text-[var(--color-text-secondary)] shrink-0">
                        {new Date(notif.createdAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                    {notif.message}
                  </p>
                </div>
                {!notif.read && (
                  <button
                    onClick={() => handleMarkRead(notif.id)}
                    className="text-xs text-[var(--color-primary)] hover:underline shrink-0 mt-0.5"
                  >
                    Mark read
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
