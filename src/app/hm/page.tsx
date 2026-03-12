"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { HiOutlineBriefcase, HiOutlineClipboardCheck } from "react-icons/hi";
import { listAssignedJobs } from "@/lib/actions/hm/actions";

interface HMJob {
  id: string;
  orgId: string;
  orgName: string;
  title: string;
  department: string;
  status: string;
  interviewCount: number;
}

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  PAUSED: "bg-yellow-500/10 text-yellow-500",
  CLOSED: "bg-red-500/10 text-red-500",
};

export default function HMHomePage() {
  const router = useRouter();
  const [jobs, setJobs] = useState<HMJob[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const res = await listAssignedJobs();
      if (res.success && res.data) setJobs(res.data);
      setIsLoading(false);
    })();
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <svg
          className="animate-spin h-6 w-6 text-teal-500"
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
      <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">
        My Assigned Jobs
      </h1>
      <p className="text-[var(--color-text-secondary)] mb-8">
        {jobs.length} job{jobs.length !== 1 ? "s" : ""} assigned to you
      </p>

      {jobs.length === 0 ? (
        <div className="text-center py-16">
          <HiOutlineBriefcase className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
          <p className="text-[var(--color-text-secondary)]">
            No jobs assigned to you yet
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {jobs.map((job) => (
            <button
              key={`${job.orgId}-${job.id}`}
              onClick={() => router.push(`/hm/${job.orgId}/${job.id}`)}
              className="text-left bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 hover:border-teal-500/40 transition group"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-teal-500/10 to-cyan-500/10 flex items-center justify-center">
                  <HiOutlineBriefcase className="w-5 h-5 text-teal-500" />
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                    statusColors[job.status] ?? statusColors.DRAFT
                  }`}
                >
                  {job.status}
                </span>
              </div>
              <h3 className="font-semibold text-[var(--color-text)] group-hover:text-teal-500 transition mb-1">
                {job.title}
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] mb-3">
                {job.orgName}
                {job.department ? ` · ${job.department}` : ""}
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
    </div>
  );
}
