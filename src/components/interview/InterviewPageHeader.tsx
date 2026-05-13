"use client";

import {
  HiOutlineArrowLeft,
  HiOutlineCalendar,
  HiOutlineUsers,
  HiOutlineClock,
  HiOutlineShieldCheck,
  HiOutlineExclamationCircle,
  HiChevronDown,
  HiOutlineTrash,
} from "react-icons/hi";
import { InterviewDetail, SessionItem } from "./types";
import PageHeaderSkeleton from "@/components/ui/Skeleton/PageHeaderSkeleton";
import StatsSkeleton from "@/components/ui/Skeleton/StatsSkeleton";

interface InterviewPageHeaderProps {
  interview: InterviewDetail | null;
  sessions: SessionItem[];
  totalCount: number;
  activeCount: number;
  completedCount: number;
  orgId: string;
  jobId: string;
  interviewId: string;
  isAdmin: boolean;
  router: any;
  isEditing: boolean;
  setIsEditing: (val: boolean) => void;
  editTitle: string;
  setEditTitle: (val: string) => void;
  editStart: string;
  setEditStart: (val: string) => void;
  editEnd: string;
  setEditEnd: (val: string) => void;
  saveBusy: boolean;
  handleSave: () => void;
  handleStatusChange: (status: string) => void;
  setShowDeleteConfirm: (val: boolean) => void;
  enterEditMode: () => void;
}

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  SCHEDULED: "bg-blue-500/10 text-blue-500",
  COMPLETED: "bg-purple-500/10 text-purple-500",
  ARCHIVED: "bg-gray-500/10 text-gray-400",
};

export default function InterviewPageHeader({
  interview,
  sessions,
  totalCount,
  activeCount,
  completedCount,
  orgId,
  jobId,
  interviewId,
  isAdmin,
  router,
  isEditing,
  setIsEditing,
  editTitle,
  setEditTitle,
  editStart,
  setEditStart,
  editEnd,
  setEditEnd,
  saveBusy,
  handleSave,
  handleStatusChange,
  setShowDeleteConfirm,
  enterEditMode,
}: InterviewPageHeaderProps) {
  if (!interview) {
    return (
      <>
        <div className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] mb-6">
          <HiOutlineArrowLeft className="w-4 h-4" />
          Back to Job
        </div>
        <PageHeaderSkeleton />
        <StatsSkeleton />
      </>
    );
  }

  return (
    <div className="pb-8">
      {/* Back */}
      <button
        onClick={() => router.push(`/org/${orgId}/jobs/${jobId}`)}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6"
      >
        <HiOutlineArrowLeft className="w-4 h-4" />
        Back to Job
      </button>

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-8">
        <div className="flex-1 min-w-0">
          {isEditing ? (
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="text-2xl font-bold text-[var(--color-text)] bg-transparent border-b-2 border-[var(--color-primary)] outline-none w-full pb-1 mb-2"
            />
          ) : (
            <h1 className="text-2xl font-bold text-[var(--color-text)]">
              {interview.title}
            </h1>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-[var(--color-text-secondary)]">
            {isEditing ? (
              <div className="flex items-center gap-2 flex-wrap">
                <HiOutlineCalendar className="w-4 h-4" />
                <input
                  type="datetime-local"
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                  className="px-2 py-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
                <span>—</span>
                <input
                  type="datetime-local"
                  value={editEnd}
                  onChange={(e) => setEditEnd(e.target.value)}
                  className="px-2 py-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>
            ) : (
              <>
                {interview.scheduledStart && (
                  <span className="flex items-center gap-1">
                    <HiOutlineCalendar className="w-4 h-4" />
                    {new Date(interview.scheduledStart).toLocaleString(
                      "en-GB",
                      {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      }
                    )}{" "}
                    —{" "}
                    {interview.scheduledEnd
                      ? new Date(interview.scheduledEnd).toLocaleString(
                          "en-GB",
                          {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )
                      : "Open"}
                  </span>
                )}
              </>
            )}
            <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
              <HiOutlineUsers className="w-4 h-4" />
              <span>
                {interview.candidateCount} candidate
                {interview.candidateCount !== 1 ? "s" : ""}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`px-3 py-1 rounded-full text-xs font-medium ${
              statusColors[interview.status] ?? statusColors.DRAFT
            }`}
          >
            {interview.status}
          </span>
          {isAdmin && !isEditing && (
            <div className="relative inline-block group/ivheader">
              <select
                value={interview.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)]/50 focus:outline-none transition-all cursor-pointer hover:border-[var(--color-primary)]/40 min-w-[110px]"
              >
                <option value="DRAFT">Draft</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="ACTIVE">Active</option>
                <option value="COMPLETED">Completed</option>
                <option value="ARCHIVED">Archived</option>
              </select>
              <HiChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-secondary)] pointer-events-none group-hover/ivheader:text-[var(--color-text)] transition-colors" />
            </div>
          )}
          {isAdmin && (
            <>
              {isEditing ? (
                <div className="flex gap-2">
                  <button
                    onClick={() => setIsEditing(false)}
                    disabled={saveBusy}
                    className="px-4 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saveBusy}
                    className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 transition"
                  >
                    {saveBusy ? "Saving…" : "Save"}
                  </button>
                </div>
              ) : (
                <button
                  onClick={enterEditMode}
                  disabled={
                    interview.status === "COMPLETED" ||
                    interview.status === "ARCHIVED"
                  }
                  title={
                    interview.status === "COMPLETED" ||
                    interview.status === "ARCHIVED"
                      ? "Cannot edit completed or archived interviews"
                      : "Edit interview"
                  }
                  className="px-4 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  Edit
                </button>
              )}
            </>
          )}
          {isAdmin && !isEditing && (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition"
              title="Delete Interview"
            >
              <HiOutlineTrash className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center">
            <HiOutlineUsers className="w-6 h-6 text-indigo-500" />
          </div>
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Total Candidates
            </p>
            <p className="text-2xl font-bold text-[var(--color-text)]">
              {interview.candidateCount}
            </p>
          </div>
        </div>

        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
            <HiOutlineClock className="w-6 h-6 text-blue-500" />
          </div>
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Total Duration
            </p>
            <p className="text-2xl font-bold text-[var(--color-text)]">
              {interview.config?.time_limit_minutes || 0}m
            </p>
          </div>
        </div>

        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
          <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center">
            <HiOutlineShieldCheck className="w-6 h-6 text-green-500" />
          </div>
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Active Sessions
            </p>
            <p className="text-2xl font-bold text-[var(--color-text)]">
              {activeCount}
            </p>
          </div>
        </div>

        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
            <HiOutlineExclamationCircle className="w-6 h-6 text-purple-500" />
          </div>
          <div>
            <p className="text-sm text-[var(--color-text-secondary)]">
              Completion Rate
            </p>
            <p className="text-2xl font-bold text-[var(--color-text)]">
              {totalCount > 0
                ? Math.round((completedCount / totalCount) * 100)
                : 0}
              %
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
