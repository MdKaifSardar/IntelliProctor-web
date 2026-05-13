"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlineCalendar,
  HiOutlineTrash,
  HiChevronDown,
} from "react-icons/hi";
import {
  updateInterviewStatus,
  updateInterview,
  deleteInterview,
  getInterview,
} from "@/lib/actions/interview/actions";
import { getCurrentUserRole } from "@/lib/actions/org/actions";
import ConfirmModal from "@/components/ConfirmModal";

interface DashboardHeaderProps {
  orgId: string;
  jobId: string;
  interview: any;
  isAdmin: boolean;
}

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  SCHEDULED: "bg-blue-500/10 text-blue-500",
  COMPLETED: "bg-purple-500/10 text-purple-500",
  ARCHIVED: "bg-gray-500/10 text-gray-400",
};

export default function DashboardHeader({
  orgId,
  jobId,
  interview: initialInterview,
  isAdmin,
}: DashboardHeaderProps) {
  const router = useRouter();
  const [interview, setInterview] = useState(initialInterview);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(interview.title);
  const [editStart, setEditStart] = useState(interview.scheduledStart ?? "");
  const [editEnd, setEditEnd] = useState(interview.scheduledEnd ?? "");
  const [saveBusy, setSaveBusy] = useState(false);
  
  const [confirmTargetStatus, setConfirmTargetStatus] = useState<string | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const handleStatusChange = (newStatus: string) => {
    setConfirmTargetStatus(newStatus);
  };

  const executeStatusChange = async () => {
    if (!confirmTargetStatus) return;
    setConfirmBusy(true);
    const result = await updateInterviewStatus(
      orgId,
      jobId,
      interview.id,
      confirmTargetStatus as any
    );
    if (result.success) {
      toast.success("Status updated");
      const intRes = await getInterview(orgId, jobId, interview.id);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      }
      router.refresh();
    } else {
      toast.error(result.error ?? "Failed to update status");
    }
    setConfirmBusy(false);
    setConfirmTargetStatus(null);
  };

  const handleSave = async () => {
    if (!editTitle.trim()) {
      toast.error("Title cannot be empty");
      return;
    }
    setSaveBusy(true);
    const result = await updateInterview(orgId, jobId, interview.id, {
      title: editTitle.trim(),
      scheduled_start: editStart,
      scheduled_end: editEnd,
    } as any);
    
    if (result.success) {
      toast.success("Interview updated");
      setIsEditing(false);
      const intRes = await getInterview(orgId, jobId, interview.id);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      }
      router.refresh();
    } else {
      toast.error(result.error ?? "Failed to update");
    }
    setSaveBusy(false);
  };

  const handleDeleteInterview = async () => {
    setConfirmBusy(true);
    const res = await deleteInterview(orgId, jobId, interview.id);
    if (res.success) {
      toast.success("Interview deleted");
      router.push(`/org/${orgId}/jobs/${jobId}`);
    } else {
      toast.error(res.error ?? "Failed to delete interview");
      setConfirmBusy(false);
    }
  };

  return (
    <>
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
                    {new Date(interview.scheduledStart).toLocaleString("en-GB", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })} — {interview.scheduledEnd ? new Date(interview.scheduledEnd).toLocaleString("en-GB", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }) : "Open"}
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusColors[interview.status] ?? statusColors.DRAFT}`}>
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
              <HiChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-secondary)] pointer-events-none" />
            </div>
          )}
          {isAdmin && (
            <div className="flex gap-2">
              {isEditing ? (
                <>
                  <button onClick={() => setIsEditing(false)} disabled={saveBusy} className="px-4 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium hover:bg-[var(--color-bg-tertiary)] transition">
                    Cancel
                  </button>
                  <button onClick={handleSave} disabled={saveBusy} className="px-4 py-1.5 rounded-lg bg-indigo-500 text-white font-medium text-sm hover:bg-indigo-600 transition">
                    {saveBusy ? "Saving..." : "Save"}
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => setIsEditing(true)}
                    disabled={interview.status === "COMPLETED" || interview.status === "ARCHIVED"}
                    className="px-4 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-30"
                  >
                    Edit
                  </button>
                  <button onClick={() => setShowDeleteConfirm(true)} className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition">
                    <HiOutlineTrash className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        isOpen={!!confirmTargetStatus}
        onCancel={() => setConfirmTargetStatus(null)}
        onConfirm={executeStatusChange}
        title="Update Status"
        message={`Are you sure you want to change the interview status to ${confirmTargetStatus}?`}
        isLoading={confirmBusy}
      />

      <ConfirmModal
        isOpen={showDeleteConfirm}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleDeleteInterview}
        title="Delete Interview"
        message="This will permanently delete the interview and all associated data. This action cannot be undone."
        confirmLabel="Delete Everything"
        isLoading={confirmBusy}
        variant="danger"
      />
    </>
  );
}
