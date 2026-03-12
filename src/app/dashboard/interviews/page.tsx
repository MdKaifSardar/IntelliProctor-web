"use client";

import { useEffect, useState } from "react";
import {
  HiOutlineClipboardCheck,
  HiOutlineCalendar,
  HiOutlineSearch,
} from "react-icons/hi";
import { listMyInterviews } from "@/lib/actions/session/actions";

interface MyInterview {
  sessionId: string;
  interviewId: string;
  interviewTitle: string;
  jobId: string;
  jobTitle: string;
  orgId: string;
  orgName: string;
  status: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  riskScore: number | null;
}

const statusColors: Record<string, string> = {
  INVITED: "bg-yellow-500/10 text-yellow-500",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500",
  SUBMITTED: "bg-green-500/10 text-green-500",
  FLAGGED: "bg-red-500/10 text-red-500",
};

export default function InterviewsPage() {
  const [interviews, setInterviews] = useState<MyInterview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");

  useEffect(() => {
    (async () => {
      const res = await listMyInterviews();
      if (res.success && res.data) setInterviews(res.data);
      setIsLoading(false);
    })();
  }, []);

  const filtered = interviews.filter((iv) => {
    const matchSearch =
      iv.interviewTitle.toLowerCase().includes(search.toLowerCase()) ||
      iv.orgName.toLowerCase().includes(search.toLowerCase()) ||
      iv.jobTitle.toLowerCase().includes(search.toLowerCase());
    const matchStatus = filterStatus === "ALL" || iv.status === filterStatus;
    return matchSearch && matchStatus;
  });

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
      <h1 className="text-2xl font-bold text-[var(--color-text)] mb-6">
        My Interviews
      </h1>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <HiOutlineSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search interviews..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-4 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent"
        >
          <option value="ALL">All Status</option>
          <option value="INVITED">Invited</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="FLAGGED">Flagged</option>
        </select>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="text-center py-16">
          <HiOutlineClipboardCheck className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
          <p className="text-[var(--color-text-secondary)]">
            No interviews found
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((iv) => (
            <div
              key={iv.sessionId}
              className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 hover:border-[var(--color-primary)]/40 transition"
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-[var(--color-text)]">
                  {iv.interviewTitle}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    statusColors[iv.status] ?? "bg-gray-500/10 text-gray-400"
                  }`}
                >
                  {iv.status.replace("_", " ")}
                </span>
              </div>
              <p className="text-sm text-[var(--color-text-secondary)] mb-3">
                {iv.orgName} · {iv.jobTitle}
              </p>
              <div className="flex items-center gap-4 text-xs text-[var(--color-text-secondary)]">
                {iv.scheduledStart && (
                  <span className="flex items-center gap-1">
                    <HiOutlineCalendar className="w-3.5 h-3.5" />
                    {new Date(iv.scheduledStart).toLocaleString()}
                  </span>
                )}
                {iv.scheduledEnd && (
                  <span className="flex items-center gap-1">
                    → {new Date(iv.scheduledEnd).toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
