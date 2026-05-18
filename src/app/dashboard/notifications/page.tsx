"use client";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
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
  HiOutlineSearch,
  HiOutlineChevronDown,
  HiOutlineRefresh,
  HiOutlineX,
  HiOutlineTrash,
  HiOutlineClipboardCopy,
  HiOutlineLink,
} from "react-icons/hi";
import ConfirmModal from "@/components/ConfirmModal";
import {
  listNotifications,
  listAllNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  bulkDeleteNotifications,
} from "@/lib/actions/notification/actions";
import NotificationsSkeleton from "@/components/ui/Skeleton/NotificationsSkeleton";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string;
  read: boolean;
  createdAt: string;
}

// ─── Type Metadata ────────────────────────────────────────────────────────────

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

const getTypeMeta = (type: string) => TYPE_META[type] ?? TYPE_META["SYSTEM"];

const ALL_FILTER_TYPES = [
  { value: "ALL", label: "All Types" },
  { value: "INTERVIEW_INVITE", label: "Invites" },
  { value: "INTERVIEW_UPDATE", label: "Results / Updates" },
  { value: "INTERVIEW_SCHEDULED", label: "Scheduled" },
  { value: "ALERT", label: "Alerts" },
  { value: "REMINDER", label: "Reminders" },
  { value: "SYSTEM", label: "System" },
];

type DateFilter = "ALL" | "TODAY" | "THIS_WEEK" | "OLDER";

const DATE_FILTER_OPTIONS: { value: DateFilter; label: string }[] = [
  { value: "ALL", label: "Any Date" },
  { value: "TODAY", label: "Today" },
  { value: "THIS_WEEK", label: "This Week" },
  { value: "OLDER", label: "Older" },
];

function passesDateFilter(createdAt: string, filter: DateFilter): boolean {
  if (filter === "ALL" || !createdAt) return true;
  const d = new Date(createdAt);
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  );
  const startOfWeek = new Date(startOfToday);
  startOfWeek.setDate(startOfToday.getDate() - startOfToday.getDay());
  if (filter === "TODAY") return d >= startOfToday;
  if (filter === "THIS_WEEK") return d >= startOfWeek;
  if (filter === "OLDER") return d < startOfWeek;
  return true;
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function NotificationsPage() {
  // Paginated-mode state (Mode A)
  const [paginatedItems, setPaginatedItems] = useState<NotificationItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const lastDocIdRef = useRef<string | null>(null);

  // Filter-mode state (Mode B — full collection)
  const [allItems, setAllItems] = useState<NotificationItem[]>([]);
  const [isFilterLoading, setIsFilterLoading] = useState(false);
  const [hasFetchedAll, setHasFetchedAll] = useState(false);

  // Shared
  const [unreadCount, setUnreadCount] = useState(0);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [locallyRead, setLocallyRead] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Selection (for bulk delete)
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  // Confirmation Modal State
  const [confirmTarget, setConfirmTarget] = useState<string | "BULK" | null>(
    null,
  );

  // Filters
  const [statusFilter, setStatusFilter] = useState<"ALL" | "UNREAD">("ALL");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState<DateFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const isFiltering =
    statusFilter !== "ALL" ||
    typeFilter !== "ALL" ||
    dateFilter !== "ALL" ||
    debouncedSearch.trim() !== "";

  // ─── Debounce keyword search ──────────────────────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // ─── Remove items from both local lists (optimistic delete) ──────────────
  const removeFromLocal = useCallback((ids: string[]) => {
    const set = new Set(ids);
    setPaginatedItems((prev) => prev.filter((n) => !set.has(n.id)));
    setAllItems((prev) => prev.filter((n) => !set.has(n.id)));
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.delete(id));
      return next;
    });
  }, []);

  // ─── Mode A: Load first page ──────────────────────────────────────────────
  const loadFirstPage = useCallback(async () => {
    setIsInitialLoading(true);
    setPaginatedItems([]);
    lastDocIdRef.current = null;
    setLocallyRead(new Set());
    setSelected(new Set());

    const res = await listNotifications();
    if (res.success && res.data) {
      setPaginatedItems(res.data.items);
      setUnreadCount(res.data.unreadCount);
      setHasMore(res.data.hasMore);
      lastDocIdRef.current = res.data.lastDocId;
    }
    setIsInitialLoading(false);
  }, []);

  // ─── Mode A: Load more pages ──────────────────────────────────────────────
  const loadMore = async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);
    const res = await listNotifications(lastDocIdRef.current ?? undefined);
    if (res.success && res.data) {
      setPaginatedItems((prev) => [...prev, ...res.data!.items]);
      setHasMore(res.data.hasMore);
      lastDocIdRef.current = res.data.lastDocId;
    }
    setIsLoadingMore(false);
  };

  // ─── Mode B: Fetch all when filters active (Cache Locked) ─────────────────
  const prevIsFiltering = useRef(false);
  useEffect(() => {
    const was = prevIsFiltering.current;
    prevIsFiltering.current = isFiltering;

    if (isFiltering && !hasFetchedAll) {
      let cancelled = false;
      const fetch = async () => {
        setIsFilterLoading(true);
        const res = await listAllNotifications();
        if (cancelled) return;
        if (res.success && res.data) {
          setAllItems(res.data.items);
          setUnreadCount(res.data.unreadCount);
          setHasFetchedAll(true);
        } else {
          toast.error(res.error ?? "Failed to load notifications");
        }
        setIsFilterLoading(false);
      };
      fetch();
      return () => {
        cancelled = true;
      };
    } else if (!isFiltering && was) {
      if (!hasFetchedAll) {
        loadFirstPage();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFiltering, hasFetchedAll]);

  useEffect(() => {
    loadFirstPage();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Actions ──────────────────────────────────────────────────────────────

  const handleMarkRead = async (id: string) => {
    setLocallyRead((prev) => new Set([...prev, id]));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    const applyRead = (items: NotificationItem[]) =>
      items.map((n) => (n.id === id ? { ...n, read: true } : n));
    setPaginatedItems((prev) => applyRead(prev));
    setAllItems((prev) => applyRead(prev));
    await markNotificationRead(id);
  };

  const handleCopyLink = (id: string, link: string) => {
    navigator.clipboard.writeText(link);
    setCopiedId(id);
    toast.success("Magic Link copied", { id: "copy-link" });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead();
    setUnreadCount(0);
    setLocallyRead(new Set());
    toast.success("All notifications marked as read");
    if (isFiltering) {
      const res = await listAllNotifications();
      if (res.success && res.data) setAllItems(res.data.items);
    } else {
      loadFirstPage();
    }
  };

  const handleDeleteRequest = (id: string) => {
    setConfirmTarget(id);
  };

  const handleBulkDeleteRequest = () => {
    if (selected.size === 0) return;
    setConfirmTarget("BULK");
  };

  const executeConfirmedAction = async () => {
    if (!confirmTarget) return;

    if (confirmTarget === "BULK") {
      const ids = Array.from(selected);
      setIsBulkDeleting(true);
      removeFromLocal(ids);
      const res = await bulkDeleteNotifications(ids);
      if (!res.success) {
        toast.error(res.error ?? "Failed to delete selected notifications");
        isFiltering
          ? void listAllNotifications().then(
              (r) => r.success && r.data && setAllItems(r.data.items),
            )
          : loadFirstPage();
      } else {
        toast.success(
          `Deleted ${ids.length} notification${ids.length !== 1 ? "s" : ""}`,
        );
      }
      setIsBulkDeleting(false);
    } else {
      const id = confirmTarget;
      removeFromLocal([id]);
      const res = await deleteNotification(id);
      if (!res.success) {
        toast.error(res.error ?? "Failed to delete");
        isFiltering
          ? void listAllNotifications().then(
              (r) => r.success && r.data && setAllItems(r.data.items),
            )
          : loadFirstPage();
      } else {
        toast.success("Notification deleted");
      }
    }
    setConfirmTarget(null);
  };

  const clearAllFilters = () => {
    setStatusFilter("ALL");
    setTypeFilter("ALL");
    setDateFilter("ALL");
    setSearchQuery("");
  };

  // ─── Selection helpers ────────────────────────────────────────────────────

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (
      selected.size === visibleNotifications.length &&
      visibleNotifications.length > 0
    ) {
      setSelected(new Set());
    } else {
      setSelected(new Set(visibleNotifications.map((n) => n.id)));
    }
  };

  // ─── Derived filtered list ────────────────────────────────────────────────
  const sourceItems = hasFetchedAll ? allItems : paginatedItems;

  const visibleNotifications = useMemo(() => {
    let list = sourceItems;
    if (statusFilter === "UNREAD")
      list = list.filter((n) => !n.read || locallyRead.has(n.id));
    if (typeFilter !== "ALL") list = list.filter((n) => n.type === typeFilter);
    if (dateFilter !== "ALL")
      list = list.filter((n) => passesDateFilter(n.createdAt, dateFilter));
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.toLowerCase();
      list = list.filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.message.toLowerCase().includes(q),
      );
    }
    return list;
  }, [
    sourceItems,
    statusFilter,
    typeFilter,
    dateFilter,
    debouncedSearch,
    locallyRead,
  ]);

  const allVisibleSelected =
    visibleNotifications.length > 0 &&
    visibleNotifications.every((n) => selected.has(n.id));

  const activeFilterCount = [
    statusFilter !== "ALL",
    typeFilter !== "ALL",
    dateFilter !== "ALL",
    searchQuery.trim().length > 0,
  ].filter(Boolean).length;

  const getEmptyMessage = () => {
    if (isFilterLoading) return "";
    if (statusFilter === "UNREAD")
      return "You're all caught up! No unread notifications.";
    if (typeFilter !== "ALL") return "No notifications of this type.";
    if (dateFilter !== "ALL") return "No notifications in this time range.";
    if (debouncedSearch.trim())
      return `No notifications matching "${debouncedSearch}".`;
    return "No notifications yet.";
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  if (isInitialLoading) {
    return <NotificationsSkeleton />;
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
        <div className="flex items-center gap-2">
          <button
            onClick={isFiltering ? () => setHasFetchedAll(false) : loadFirstPage}
            className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)] transition"
            title="Refresh"
          >
            <HiOutlineRefresh className="w-5 h-5" />
          </button>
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
      </div>

      {/* Filter Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-2">
        {/* Status Toggle */}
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

        {/* Type Filter */}
        <div className="flex items-center gap-1">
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

        {/* Date Shortcuts */}
        <div className="flex items-center gap-1">
          <HiOutlineCalendar className="w-4 h-4 text-[var(--color-text-secondary)]" />
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilter)}
            className="px-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none cursor-pointer transition"
          >
            {DATE_FILTER_OPTIONS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        {/* Keyword Search */}
        <div className="relative flex-1 min-w-[160px] max-w-xs">
          <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notifications…"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none transition"
          />
        </div>

        {/* Count + mode badge + clear */}
        <div className="ml-auto flex items-center gap-3">
          {isFiltering && (
            <span className="text-xs px-2 py-1 rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)] font-medium">
              {isFilterLoading ? "Loading all…" : "All loaded"}
            </span>
          )}
          <p className="text-sm text-[var(--color-text-secondary)]">
            <span className="font-semibold text-[var(--color-text)]">
              {visibleNotifications.length}
            </span>{" "}
            shown
          </p>
          {activeFilterCount > 0 && (
            <button
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 text-xs text-[var(--color-primary)] hover:underline"
            >
              <HiOutlineX className="w-3 h-3" />
              Clear ({activeFilterCount})
            </button>
          )}
        </div>
      </div>

      {/* Notification List */}
      <div className="mt-4">
        {isFilterLoading && (
          <div className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] mb-3">
            <svg
              className="animate-spin w-4 h-4 text-[var(--color-primary)]"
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
            Loading all notifications for accurate filtering…
          </div>
        )}

        {visibleNotifications.length === 0 && !isFilterLoading ? (
          <div className="text-center py-16 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl">
            <HiOutlineBell className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
            <p className="text-[var(--color-text-secondary)]">
              {getEmptyMessage()}
            </p>
          </div>
        ) : (
          <>
            {/* Select-all row */}
            {visibleNotifications.length > 0 && (
              <div className="flex items-center gap-3 px-1 mb-2">
                <input
                  type="checkbox"
                  id="select-all"
                  checked={allVisibleSelected}
                  onChange={toggleSelectAll}
                  className="w-4 h-4 rounded accent-[var(--color-primary)] cursor-pointer"
                />
                <label
                  htmlFor="select-all"
                  className="text-xs text-[var(--color-text-secondary)] cursor-pointer select-none"
                >
                  Select all visible
                </label>
              </div>
            )}

            <div className="space-y-2">
              {visibleNotifications.map((notif) => {
                const isLocallyRead = locallyRead.has(notif.id);
                const isEffectivelyRead = notif.read || isLocallyRead;
                const isSelected = selected.has(notif.id);
                const meta = getTypeMeta(notif.type);
                const Icon = meta.icon;

                return (
                  <div
                    key={notif.id}
                    className={`flex items-start gap-3 p-4 rounded-2xl border transition ${
                      isSelected
                        ? "border-[var(--color-primary)]/40 bg-[var(--color-primary)]/5"
                        : isEffectivelyRead
                          ? "bg-[var(--color-bg-secondary)] border-[var(--color-border)] opacity-75"
                          : "bg-[var(--color-primary)]/5 border-[var(--color-primary)]/20"
                    }`}
                  >
                    {/* Checkbox */}
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(notif.id)}
                      className="mt-1 w-4 h-4 rounded accent-[var(--color-primary)] cursor-pointer shrink-0"
                    />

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
                            className={`text-sm font-semibold truncate ${isEffectivelyRead ? "text-[var(--color-text-secondary)]" : "text-[var(--color-text)]"}`}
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
                            {new Date(notif.createdAt).toLocaleDateString(
                              "en-IN",
                            )}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[var(--color-text-secondary)] mt-0.5 leading-relaxed">
                        {notif.message}
                      </p>
                      {notif.link && notif.type === "INTERVIEW_INVITE" && notif.link.includes("code=") && (
                        <div className="mt-3 flex items-center gap-3">
                          <a
                            href={notif.link}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-lg transition"
                          >
                            Join Web Interview
                          </a>
                          <button
                            onClick={() => handleCopyLink(notif.id, notif.link)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--color-bg)] border border-[var(--color-border)] hover:border-indigo-500/40 hover:bg-indigo-500/5 text-[var(--color-text-secondary)] hover:text-indigo-500 text-xs font-semibold rounded-lg transition"
                          >
                            {copiedId === notif.id ? (
                              <>
                                <HiOutlineCheckCircle className="w-4 h-4 text-green-500" />
                                Copied!
                              </>
                            ) : (
                              <>
                                <HiOutlineLink className="w-4 h-4" />
                                Copy Magic Link
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Per-item actions */}
                    <div className="flex items-center gap-1 shrink-0 mt-0.5">
                      {!isEffectivelyRead && (
                        <button
                          onClick={() => handleMarkRead(notif.id)}
                          className="text-xs text-[var(--color-primary)] hover:underline px-1"
                          title="Mark as read"
                        >
                          <HiOutlineMailOpen className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteRequest(notif.id)}
                        className="p-1 rounded-lg text-[var(--color-text-secondary)]/50 hover:text-red-400 hover:bg-red-500/10 transition"
                        title="Delete notification"
                      >
                        <HiOutlineTrash className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Load More (paginated mode only) */}
            {!hasFetchedAll && hasMore && (
              <div className="mt-4 flex justify-center">
                <button
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-secondary)] transition disabled:opacity-50"
                >
                  {isLoadingMore ? (
                    <>
                      <svg
                        className="animate-spin w-4 h-4"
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
                      Loading…
                    </>
                  ) : (
                    <>
                      <HiOutlineChevronDown className="w-4 h-4" />
                      Load More
                    </>
                  )}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Sticky Bulk Action Bar ── */}
      {selected.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] shadow-2xl rounded-2xl px-6 py-3 flex items-center gap-5 z-50 animate-in slide-in-from-bottom-5">
          <span className="flex items-center gap-2 text-sm font-medium text-[var(--color-text)]">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[var(--color-primary)] text-white text-xs font-bold">
              {selected.size}
            </span>
            selected
          </span>
          <div className="h-5 w-px bg-[var(--color-border)]" />
          <button
            onClick={handleBulkDeleteRequest}
            disabled={isBulkDeleting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition disabled:opacity-50"
          >
            <HiOutlineTrash className="w-4 h-4" />
            {isBulkDeleting ? "Deleting…" : "Delete Selected"}
          </button>
          <button
            onClick={() => setSelected(new Set())}
            className="p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] rounded-lg transition"
            title="Clear selection"
          >
            <HiOutlineX className="w-5 h-5" />
          </button>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmTarget !== null}
        title={
          confirmTarget === "BULK"
            ? "Delete selected notifications?"
            : "Delete notification?"
        }
        message={
          confirmTarget === "BULK"
            ? `You are about to permanently delete ${selected.size} notifications. This action cannot be undone.`
            : "Are you sure you want to delete this notification? This action cannot be undone."
        }
        confirmLabel="Delete"
        variant="danger"
        isLoading={isBulkDeleting}
        onConfirm={executeConfirmedAction}
        onCancel={() => confirmTarget !== null && setConfirmTarget(null)}
      />
    </div>
  );
}
