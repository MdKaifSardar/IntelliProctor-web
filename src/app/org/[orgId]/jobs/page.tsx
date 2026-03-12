"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlinePlus,
  HiOutlineBriefcase,
  HiOutlineClipboardCheck,
} from "react-icons/hi";
import { useAppSelector } from "@/store/hooks";
import { listJobs, createJob } from "@/lib/actions/job/actions";

interface Job {
  id: string;
  title: string;
  department: string;
  location: string;
  remote: boolean;
  status: string;
  interviewCount: number;
}

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  PAUSED: "bg-yellow-500/10 text-yellow-500",
  CLOSED: "bg-red-500/10 text-red-500",
};

export default function JobsListPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const currentRole = useAppSelector((s) => s.organization.currentRole);

  const [jobs, setJobs] = useState<Job[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newJobTitle, setNewJobTitle] = useState("");
  const [newJobDept, setNewJobDept] = useState("");
  const [newJobLocation, setNewJobLocation] = useState("");
  const [newJobRemote, setNewJobRemote] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);

  const isAdmin = currentRole === "ORG_OWNER" || currentRole === "ORG_ADMIN";

  const loadJobs = async () => {
    setIsLoading(true);
    const result = await listJobs(orgId);
    if (result.success && result.data) {
      setJobs(result.data);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    loadJobs();
  }, [orgId]);

  const handleCreate = async () => {
    if (!newJobTitle.trim()) {
      toast.error("Title is required");
      return;
    }
    setCreateBusy(true);
    const result = await createJob(orgId, {
      title: newJobTitle.trim(),
      department: newJobDept.trim(),
      location: newJobLocation.trim(),
      remote: newJobRemote,
    });
    if (result.success) {
      toast.success("Job created");
      setShowCreateModal(false);
      setNewJobTitle("");
      setNewJobDept("");
      setNewJobLocation("");
      setNewJobRemote(false);
      loadJobs();
    } else {
      toast.error(result.error ?? "Failed to create job");
    }
    setCreateBusy(false);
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
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Jobs</h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            {jobs.length} job{jobs.length !== 1 ? "s" : ""}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 transition"
          >
            <HiOutlinePlus className="w-4 h-4" />
            New Job
          </button>
        )}
      </div>

      {/* Jobs Grid */}
      {jobs.length === 0 ? (
        <div className="text-center py-16">
          <HiOutlineBriefcase className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-50" />
          <p className="text-[var(--color-text-secondary)]">No jobs yet</p>
          {isAdmin && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="mt-4 text-[var(--color-primary)] hover:underline text-sm font-medium"
            >
              Create your first job
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {jobs.map((job) => (
            <button
              key={job.id}
              onClick={() => router.push(`/org/${orgId}/jobs/${job.id}`)}
              className="text-left bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 hover:border-[var(--color-primary)]/40 transition group"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500/10 to-violet-500/10 flex items-center justify-center">
                  <HiOutlineBriefcase className="w-5 h-5 text-indigo-500" />
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    statusColors[job.status] ?? statusColors.DRAFT
                  }`}
                >
                  {job.status}
                </span>
              </div>
              <h3 className="font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition mb-1">
                {job.title}
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] mb-3">
                {[job.department, job.location, job.remote && "Remote"]
                  .filter(Boolean)
                  .join(" · ") || "No details"}
              </p>
              <div className="flex items-center gap-1 text-xs text-[var(--color-text-secondary)]">
                <HiOutlineClipboardCheck className="w-3.5 h-3.5" />
                {job.interviewCount} interview
                {job.interviewCount !== 1 ? "s" : ""}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-semibold text-[var(--color-text)] mb-5">
              Create New Job
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                  Job Title *
                </label>
                <input
                  type="text"
                  value={newJobTitle}
                  onChange={(e) => setNewJobTitle(e.target.value)}
                  placeholder="e.g. Software Engineer"
                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                  Department
                </label>
                <input
                  type="text"
                  value={newJobDept}
                  onChange={(e) => setNewJobDept(e.target.value)}
                  placeholder="e.g. Engineering"
                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                  Location
                </label>
                <input
                  type="text"
                  value={newJobLocation}
                  onChange={(e) => setNewJobLocation(e.target.value)}
                  placeholder="e.g. San Francisco, CA"
                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                <input
                  type="checkbox"
                  checked={newJobRemote}
                  onChange={(e) => setNewJobRemote(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--color-border)] accent-[var(--color-primary)]"
                />
                Remote position
              </label>
              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] font-medium hover:bg-[var(--color-bg-tertiary)] transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreate}
                  disabled={createBusy}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {createBusy ? "Creating…" : "Create Job"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
