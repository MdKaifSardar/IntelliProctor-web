"use client";

import { useEffect, useState } from "react";
import {
  HiOutlineClipboardCheck,
  HiOutlineCalendar,
  HiOutlineSearch,
  HiOutlineOfficeBuilding,
  HiOutlineBriefcase,
} from "react-icons/hi";
import { listMyInterviews } from "@/lib/actions/session/actions";
import Skeleton from "@/components/ui/Skeleton/Skeleton";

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
  INVITED: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  SUBMITTED: "bg-green-500/10 text-green-500 border-green-500/20",
  FLAGGED: "bg-red-500/10 text-red-500 border-red-500/20",
};

function InterviewsSkeleton() {
  return (
    <div>
      <Skeleton width={160} height={28} className="rounded-lg mb-6" />
      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <Skeleton className="flex-1 h-10 rounded-xl" />
        <Skeleton width={140} height={40} className="rounded-xl" />
      </div>
      {/* Cards */}
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5"
          >
            <div className="flex items-center justify-between mb-3">
              <Skeleton width="45%" height={16} className="rounded-md" />
              <Skeleton width={72} height={22} className="rounded-full" />
            </div>
            <Skeleton width="60%" height={13} className="rounded-md mb-4" />
            <div className="flex flex-wrap gap-4">
              <Skeleton width={140} height={12} className="rounded-md" />
              <Skeleton width={130} height={12} className="rounded-md" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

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

  if (isLoading) return <InterviewsSkeleton />;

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
            placeholder="Search by interview, org, or job…"
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
          />
        </div>
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-4 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] shrink-0"
        >
          <option value="ALL">All Status</option>
          <option value="INVITED">Invited</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="FLAGGED">Flagged</option>
        </select>
      </div>

      {/* Empty state */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl">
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
              className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 hover:border-[var(--color-primary)]/40 transition"
            >
              {/* Top row: title + status badge */}
              <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                <h3 className="font-semibold text-[var(--color-text)] leading-snug">
                  {iv.interviewTitle}
                </h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-medium border shrink-0 ${
                    statusColors[iv.status] ??
                    "bg-gray-500/10 text-gray-400 border-gray-500/20"
                  }`}
                >
                  {iv.status.replace("_", " ")}
                </span>
              </div>

              {/* Org + Job breadcrumb */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--color-text-secondary)] mb-3">
                <span className="flex items-center gap-1">
                  <HiOutlineOfficeBuilding className="w-3.5 h-3.5 shrink-0" />
                  {iv.orgName}
                </span>
                <span className="text-[var(--color-border)]">·</span>
                <span className="flex items-center gap-1">
                  <HiOutlineBriefcase className="w-3.5 h-3.5 shrink-0" />
                  {iv.jobTitle}
                </span>
              </div>

              {/* Schedule */}
              {(iv.scheduledStart || iv.scheduledEnd) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-text-secondary)]">
                  {iv.scheduledStart && (
                    <span className="flex items-center gap-1">
                      <HiOutlineCalendar className="w-3.5 h-3.5 shrink-0" />
                      {new Date(iv.scheduledStart).toLocaleString()}
                    </span>
                  )}
                  {iv.scheduledEnd && (
                    <span className="flex items-center gap-1">
                      → {new Date(iv.scheduledEnd).toLocaleString()}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
