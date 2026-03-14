"use client";

import { useEffect, useState, useMemo } from "react";
import { toast } from "react-hot-toast";
import {
  HiOutlineBell,
  HiOutlineCheckCircle,
  HiOutlineMailOpen,
  HiOutlineFilter,
  HiOutlineSpeakerphone,
  HiOutlineUserAdd,
  HiOutlineLightningBolt,
  HiOutlineCalendar,
  HiOutlineInformationCircle,
} from "react-icons/hi";
import {
  listNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/actions/notification/actions";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  read: boolean;
  createdAt: string;
}

// Notification type metadata for icons and display labels
const TYPE_META: Record<
  string,
  { label: string; icon: React.ElementType; color: string }
> = {
  INTERVIEW_INVITE: {
    label: "Invite",
    icon: HiOutlineUserAdd,
    color: "text-blue-400 bg-blue-500/10",
  },
  INTERVIEW_UPDATE: {
    label: "Result",
    icon: HiOutlineLightningBolt,
    color: "text-purple-400 bg-purple-500/10",
  },
  INTERVIEW_SCHEDULED: {
    label: "Scheduled",
    icon: HiOutlineCalendar,
    color: "text-green-400 bg-green-500/10",
  },
  RESULT: {
    label: "Result",
    icon: HiOutlineCheckCircle,
    color: "text-green-400 bg-green-500/10",
  },
  ALERT: {
    label: "Alert",
    icon: HiOutlineSpeakerphone,
    color: "text-red-400 bg-red-500/10",
  },
  REMINDER: {
    label: "Reminder",
    icon: HiOutlineBell,
    color: "text-yellow-400 bg-yellow-500/10",
  },
  SYSTEM: {
    label: "System",
    icon: HiOutlineInformationCircle,
    color: "text-gray-400 bg-gray-500/10",
  },
};

// Fallback for unknown types
const getTypeMeta = (type: string) => TYPE_META[type] ?? TYPE_META["SYSTEM"];

// All unique types the filter dropdown can show
const ALL_FILTER_TYPES = [
  { value: "ALL", label: "All Types" },
  { value: "INTERVIEW_INVITE", label: "Invites" },
  { value: "INTERVIEW_UPDATE", label: "Results / Updates" },
  { value: "INTERVIEW_SCHEDULED", label: "Scheduled" },
  { value: "ALERT", label: "Alerts" },
  { value: "REMINDER", label: "Reminders" },
  { value: "SYSTEM", label: "System" },
];

export default function NotificationsPage() {
  // Raw, unfiltered list from the API
  const [allNotifications, setAllNotifications] = useState<NotificationItem[]>(
    [],
  );
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  // Filter state - purely client-side, zero latency
  const [statusFilter, setStatusFilter] = useState<"ALL" | "UNREAD">("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");

  // Tracks notifications that have been marked read in the current session.
  // We gray them out but don't evict them from the "UNREAD" tab until user switches back.
  const [locallyRead, setLocallyRead] = useState<Set<string>>(new Set());

  const loadNotifications = async () => {
    const res = await listNotifications();
    if (res.success && res.data) {
      setAllNotifications(res.data.items);
      setUnreadCount(res.data.unreadCount);
      // Flush locally-read state after a fresh server sync
      setLocallyRead(new Set());
    }
    setIsLoading(false);
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleMarkRead = async (id: string) => {
    // Optimistically gray-out without evicting from the UI
    setLocallyRead((prev) => new Set([...prev, id]));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    await markNotificationRead(id);
    // Sync state from server in the background
    const res = await listNotifications();
    if (res.success && res.data) {
      setAllNotifications(res.data.items);
      setUnreadCount(res.data.unreadCount);
      setLocallyRead(new Set());
    }
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead();
    toast.success("All notifications marked as read");
    loadNotifications();
  };

  // Zero-latency, pure client-side derived filtered list
  const visibleNotifications = useMemo(() => {
    let list = allNotifications;

    // When in UNREAD tab, show items that are EITHER still unread in DB
    // OR were read in this session (so they don't disappear mid-read)
    if (statusFilter === "UNREAD") {
      list = list.filter((n) => !n.read || locallyRead.has(n.id));
    }

    if (typeFilter !== "ALL") {
      list = list.filter((n) => n.type === typeFilter);
    }

    return list;
  }, [allNotifications, statusFilter, typeFilter, locallyRead]);

  const getEmptyMessage = () => {
    if (statusFilter === "UNREAD")
      return "You're all caught up! No unread notifications.";
    if (typeFilter !== "ALL") return `No notifications of this type.`;
    return "No notifications yet.";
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
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">
            Notifications
          </h1>
          {unreadCount > 0 && (
            <p className="text-sm text-[var(--color-text-secondary)] mt-1">
              <span className="font-semibold text-[var(--color-primary)]">
                {unreadCount}
              </span>{" "}
              unread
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

      {/* Filter Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        {/* All / Unread Segmented Toggle */}
        <div className="flex items-center bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-1 gap-1">
          {(["ALL", "UNREAD"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-4 py-1.5 rounded-lg text-sm font-medium transition ${
                statusFilter === s
                  ? "bg-[var(--color-primary)] text-white shadow-sm"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-secondary)]"
              }`}
            >
              {s === "UNREAD" && unreadCount > 0 ? (
                <span className="flex items-center gap-1.5">
                  Unread
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-white/20 text-xs font-bold">
                    {unreadCount}
                  </span>
                </span>
              ) : s === "UNREAD" ? (
                "Unread"
              ) : (
                "All"
              )}
            </button>
          ))}
        </div>

        {/* Type Category Dropdown */}
        <div className="flex items-center gap-2">
          <HiOutlineFilter className="w-4 h-4 text-[var(--color-text-secondary)]" />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none cursor-pointer transition"
          >
            {ALL_FILTER_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        {/* Active filter indicator count */}
        <p className="text-sm text-[var(--color-text-secondary)] ml-auto">
          Showing{" "}
          <span className="font-semibold text-[var(--color-text)]">
            {visibleNotifications.length}
          </span>{" "}
          notification{visibleNotifications.length !== 1 ? "s" : ""}
        </p>
      </div>

      {/* Notification List */}
      {visibleNotifications.length === 0 ? (
        <div className="text-center py-16 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl">
          <HiOutlineBell className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
          <p className="text-[var(--color-text-secondary)]">
            {getEmptyMessage()}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {visibleNotifications.map((notif) => {
            const isLocallyRead = locallyRead.has(notif.id);
            const isEffectivelyRead = notif.read || isLocallyRead;
            const meta = getTypeMeta(notif.type);
            const Icon = meta.icon;

            return (
              <div
                key={notif.id}
                className={`flex items-start gap-4 p-4 rounded-2xl border transition ${
                  isEffectivelyRead
                    ? "bg-[var(--color-bg-secondary)] border-[var(--color-border)] opacity-75"
                    : "bg-[var(--color-primary)]/5 border-[var(--color-primary)]/20"
                }`}
              >
                {/* Type Icon */}
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${meta.color}`}
                >
                  <Icon className="w-4 h-4" />
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <h3
                        className={`text-sm font-semibold truncate ${
                          isEffectivelyRead
                            ? "text-[var(--color-text-secondary)]"
                            : "text-[var(--color-text)]"
                        }`}
                      >
                        {notif.title}
                      </h3>
                      <span
                        className={`hidden sm:inline-flex text-[10px] font-medium px-1.5 py-0.5 rounded-md shrink-0 ${meta.color}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    {notif.createdAt && (
                      <span className="text-xs text-[var(--color-text-secondary)] shrink-0">
                        {new Date(notif.createdAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-[var(--color-text-secondary)] mt-0.5 leading-relaxed">
                    {notif.message}
                  </p>
                </div>

                {/* Mark read button - visible when unread (including optimistically read) */}
                {!isEffectivelyRead ? (
                  <button
                    onClick={() => handleMarkRead(notif.id)}
                    className="text-xs text-[var(--color-primary)] hover:underline shrink-0 mt-0.5"
                  >
                    Mark read
                  </button>
                ) : (
                  <HiOutlineMailOpen className="w-4 h-4 text-[var(--color-text-secondary)]/40 shrink-0 mt-0.5" />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
