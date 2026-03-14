"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlineArrowLeft,
  HiOutlineCalendar,
  HiOutlineUsers,
  HiOutlineClipboardCheck,
} from "react-icons/hi";
import { getAssignedJob } from "@/lib/actions/hm/actions";
import { listSessions } from "@/lib/actions/candidate/actions";

interface HMJobDetail {
  id: string;
  orgId: string;
  orgName: string;
  title: string;
  description: string;
  department: string;
  location: string;
  remote: boolean;
  status: string;
  interviews: {
    id: string;
    title: string;
    status: string;
    scheduledStart: string | null;
    candidateCount: number;
  }[];
}

interface SessionItem {
  id: string;
  candidateEmail: string;
  candidateName: string;
  status: string;
  riskScore: number | null;
}

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  SCHEDULED: "bg-blue-500/10 text-blue-500",
  COMPLETED: "bg-purple-500/10 text-purple-500",
  PAUSED: "bg-yellow-500/10 text-yellow-500",
  INVITED: "bg-yellow-500/10 text-yellow-500",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500",
  SUBMITTED: "bg-green-500/10 text-green-500",
  FLAGGED: "bg-red-500/10 text-red-500",
};

export default function HMJobDetailPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;

  const [job, setJob] = useState<HMJobDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [expandedInterview, setExpandedInterview] = useState<string | null>(
    null,
  );
  const [interviewSessions, setInterviewSessions] = useState<
    Record<string, SessionItem[]>
  >({});

  useEffect(() => {
    (async () => {
      const res = await getAssignedJob(orgId, jobId);
      if (res.success && res.data) {
        setJob(res.data);
      } else {
        toast.error(res.error ?? "Job not found");
        router.push("/hm");
      }
      setIsLoading(false);
    })();
  }, [orgId, jobId]);

  const toggleInterview = async (interviewId: string) => {
    if (expandedInterview === interviewId) {
      setExpandedInterview(null);
      return;
    }
    setExpandedInterview(interviewId);

    if (!interviewSessions[interviewId]) {
      const res = await listSessions(orgId, jobId, interviewId);
      if (res.success && res.data) {
        setInterviewSessions((prev) => ({
          ...prev,
          [interviewId]: res.data!.items,
        }));
      }
    }
  };

  const getRiskColor = (score: number | null) => {
    if (score === null) return "text-[var(--color-text-secondary)]";
    if (score >= 70) return "text-red-500";
    if (score >= 40) return "text-yellow-500";
    return "text-green-500";
  };

  if (isLoading || !job) {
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
      <button
        onClick={() => router.push("/hm")}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6"
      >
        <HiOutlineArrowLeft className="w-4 h-4" />
        Back to Jobs
      </button>

      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">
            {job.title}
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            {[job.orgName, job.department, job.location, job.remote && "Remote"]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-medium ${
            statusColors[job.status] ?? statusColors.DRAFT
          }`}
        >
          {job.status}
        </span>
      </div>

      {job.description && (
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
            Description
          </h2>
          <p className="text-[var(--color-text)] whitespace-pre-wrap">
            {job.description}
          </p>
        </div>
      )}

      <h2 className="text-lg font-semibold text-[var(--color-text)] mb-4">
        Interviews ({job.interviews.length})
      </h2>

      {job.interviews.length === 0 ? (
        <div className="text-center py-10 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl">
          <HiOutlineClipboardCheck className="w-10 h-10 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
          <p className="text-[var(--color-text-secondary)]">
            No interviews yet
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {job.interviews.map((iv) => (
            <div key={iv.id}>
              <button
                onClick={() => toggleInterview(iv.id)}
                className="w-full text-left bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 hover:border-teal-500/40 transition"
              >
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-semibold text-[var(--color-text)]">
                    {iv.title}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                      statusColors[iv.status] ?? statusColors.DRAFT
                    }`}
                  >
                    {iv.status}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-sm text-[var(--color-text-secondary)]">
                  {iv.scheduledStart && (
                    <span className="flex items-center gap-1">
                      <HiOutlineCalendar className="w-3.5 h-3.5" />
                      {new Date(iv.scheduledStart).toLocaleDateString("en-IN")}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <HiOutlineUsers className="w-3.5 h-3.5" />
                    {iv.candidateCount} candidate
                    {iv.candidateCount !== 1 ? "s" : ""}
                  </span>
                </div>
              </button>

              {/* Expanded candidates */}
              {expandedInterview === iv.id && (
                <div className="mt-2 ml-4 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl overflow-hidden">
                  {!interviewSessions[iv.id] ? (
                    <div className="p-4 text-center text-sm text-[var(--color-text-secondary)]">
                      Loading candidates…
                    </div>
                  ) : interviewSessions[iv.id].length === 0 ? (
                    <div className="p-4 text-center text-sm text-[var(--color-text-secondary)]">
                      No candidates
                    </div>
                  ) : (
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-[var(--color-border)]">
                          <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                            Candidate
                          </th>
                          <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                            Status
                          </th>
                          <th className="text-left px-4 py-2.5 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                            Risk
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)]">
                        {interviewSessions[iv.id].map((s) => (
                          <tr
                            key={s.id}
                            className="hover:bg-[var(--color-bg-tertiary)] transition"
                          >
                            <td className="px-4 py-2.5">
                              <p className="text-sm font-medium text-[var(--color-text)]">
                                {s.candidateName}
                              </p>
                              <p className="text-xs text-[var(--color-text-secondary)]">
                                {s.candidateEmail}
                              </p>
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${
                                  statusColors[s.status] ??
                                  "bg-gray-500/10 text-gray-400"
                                }`}
                              >
                                {s.status}
                              </span>
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`font-semibold text-sm ${getRiskColor(
                                  s.riskScore,
                                )}`}
                              >
                                {s.riskScore !== null ? `${s.riskScore}%` : "—"}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
