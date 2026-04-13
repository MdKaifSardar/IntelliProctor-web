"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlineArrowLeft,
  HiOutlineUserAdd,
  HiOutlineX,
  HiOutlineUsers,
} from "react-icons/hi";
import ConfirmModal from "@/components/ConfirmModal";
import {
  getJob,
  assignManager,
  unassignManager,
} from "@/lib/actions/job/actions";
import { listOrgMembers } from "@/lib/actions/org/actions";
import JobDetailSkeleton from "@/components/ui/Skeleton/JobDetailSkeleton";

interface OrgMember {
  uid: string;
  email: string;
  displayName: string;
  role: string;
}

export default function ManagersPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;

  const [jobTitle, setJobTitle] = useState("");
  const [assignedManagerIds, setAssignedManagerIds] = useState<string[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showAssignDropdown, setShowAssignDropdown] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{ uid: string; name: string } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    const [jobRes, membersRes] = await Promise.all([
      getJob(orgId, jobId),
      listOrgMembers(orgId),
    ]);

    if (jobRes.success && jobRes.data) {
      setJobTitle(jobRes.data.title);
      setAssignedManagerIds(jobRes.data.assignedManagers || []);
    } else {
      toast.error(jobRes.error ?? "Job not found");
      router.push(`/org/${orgId}/jobs/${jobId}`);
      return;
    }

    if (membersRes.success && membersRes.data) {
      setOrgMembers(membersRes.data);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    loadData();
  }, [orgId, jobId]);

  const availableManagers = orgMembers.filter(
    (m) =>
      m.role === "HIRING_MANAGER" && !assignedManagerIds.includes(m.uid)
  );

  const assignedManagerDetails = orgMembers.filter((m) =>
    assignedManagerIds.includes(m.uid)
  );

  const handleAssign = async (managerUid: string) => {
    setAssignBusy(true);
    const res = await assignManager(orgId, jobId, managerUid);
    if (res.success) {
      toast.success("Manager assigned");
      setAssignedManagerIds((prev) => [...prev, managerUid]);
    } else {
      toast.error(res.error ?? "Failed to assign");
    }
    setAssignBusy(false);
    setShowAssignDropdown(false);
  };

  const executeUnassign = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);
    const res = await unassignManager(orgId, jobId, confirmTarget.uid);
    if (res.success) {
      toast.success("Manager unassigned");
      setAssignedManagerIds((prev) => prev.filter((id) => id !== confirmTarget.uid));
    } else {
      toast.error(res.error ?? "Failed to unassign");
    }
    setConfirmBusy(false);
    setConfirmTarget(null);
  };

  if (isLoading) {
    return <JobDetailSkeleton />;
  }

  return (
    <div className="max-w-4xl mx-auto">
      <button
        onClick={() => router.push(`/org/${orgId}/jobs/${jobId}`)}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6"
      >
        <HiOutlineArrowLeft className="w-4 h-4" />
        Back to Job Details
      </button>

      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">
          Manage Hiring Team
        </h1>
        <p className="text-[var(--color-text-secondary)] mt-1">
          Assign hiring managers to <span className="text-[var(--color-text)] font-medium">{jobTitle}</span>
        </p>
      </div>

      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)]">
              <HiOutlineUsers className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[var(--color-text)]">
                Assigned Managers
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {assignedManagerDetails.length} manager{assignedManagerDetails.length !== 1 ? "s" : ""} assigned
              </p>
            </div>
          </div>
          
          <div className="relative">
            <button
              onClick={() => setShowAssignDropdown(!showAssignDropdown)}
              disabled={availableManagers.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white text-sm font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition shadow-sm"
            >
              <HiOutlineUserAdd className="w-4 h-4" />
              Assign Manager
            </button>
            
            {showAssignDropdown && (
              <div className="absolute right-0 top-full mt-2 w-72 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-2xl shadow-2xl z-20 py-2 max-h-64 overflow-y-auto">
                <div className="px-3 py-2 border-b border-[var(--color-border)] mb-1">
                  <p className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wider">
                    Available Hiring Managers
                  </p>
                </div>
                {availableManagers.length === 0 ? (
                  <div className="px-4 py-3 text-center">
                    <p className="text-xs text-[var(--color-text-secondary)]">No more hiring managers available</p>
                  </div>
                ) : (
                  availableManagers.map((m) => (
                    <button
                      key={m.uid}
                      onClick={() => handleAssign(m.uid)}
                      disabled={assignBusy}
                      className="w-full text-left px-4 py-3 hover:bg-[var(--color-bg-tertiary)] transition group"
                    >
                      <p className="text-sm font-medium text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition">
                        {m.displayName || m.email}
                      </p>
                      <p className="text-[10px] text-[var(--color-text-secondary)]">
                        {m.email}
                      </p>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {assignedManagerDetails.length === 0 ? (
          <div className="text-center py-12 border-2 border-dashed border-[var(--color-border)] rounded-2xl">
            <p className="text-sm text-[var(--color-text-secondary)]">
              No hiring managers assigned to this job yet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {assignedManagerDetails.map((m) => (
              <div
                key={m.uid}
                className="flex items-center justify-between bg-[var(--color-bg)] rounded-2xl px-5 py-4 border border-[var(--color-border)] hover:border-[var(--color-primary)]/30 transition group"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-800 dark:to-gray-700 flex items-center justify-center text-sm font-bold text-[var(--color-text-secondary)]">
                    {(m.displayName || m.email).charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--color-text)]">
                      {m.displayName || m.email}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {m.email}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setConfirmTarget({ uid: m.uid, name: m.displayName || m.email })}
                  className="p-2 rounded-xl text-red-400 hover:bg-red-500/10 transition opacity-0 group-hover:opacity-100"
                  title="Remove manager"
                >
                  <HiOutlineX className="w-5 h-5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        isOpen={confirmTarget !== null}
        title={`Remove ${confirmTarget?.name}?`}
        message="This manager will no longer have access to this job and its interviews. You can re-assign them later if needed."
        confirmLabel="Remove"
        variant="warning"
        isLoading={confirmBusy}
        onConfirm={executeUnassign}
        onCancel={() => !confirmBusy && setConfirmTarget(null)}
      />
    </div>
  );
}
