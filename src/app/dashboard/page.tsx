"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  HiOutlineClipboardCheck,
  HiOutlineClock,
  HiOutlineCheckCircle,
  HiOutlineExclamationCircle,
  HiOutlineCalendar,
  HiOutlineLockClosed,
  HiOutlineClipboardCopy,
  HiOutlineCheck,
} from "react-icons/hi";
import { listMyInterviews } from "@/lib/actions/session/actions";
import toast from "react-hot-toast";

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
  interviewCode: string;
  deliveryMethod: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB";
}

const statusIcons: Record<string, typeof HiOutlineClock> = {
  INVITED: HiOutlineClock,
  IN_PROGRESS: HiOutlineClipboardCheck,
  SUBMITTED: HiOutlineCheckCircle,
  COMPLETED: HiOutlineCheckCircle,
  FLAGGED: HiOutlineExclamationCircle,
};

const statusColors: Record<string, string> = {
  INVITED: "bg-yellow-500/10 text-yellow-500",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500",
  SUBMITTED: "bg-green-500/10 text-green-500",
  COMPLETED: "bg-green-500/10 text-green-500",
  FLAGGED: "bg-red-500/10 text-red-500",
};

export default function DashboardHome() {
  const router = useRouter();
  const [interviews, setInterviews] = useState<MyInterview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast.success("Code copied", { id: "copy-code" });
    setTimeout(() => setCopiedId(null), 2000);
  };

  useEffect(() => {
    (async () => {
      const res = await listMyInterviews(1, 500);
      if (res.success && res.data) setInterviews(res.data.items);
      setIsLoading(false);
    })();
  }, []);

  const upcoming = interviews.filter(
    (i) => i.status === "INVITED",
  );
  const completed = interviews.filter(
    (i) => i.status === "COMPLETED" || i.status === "SUBMITTED" || i.status === "FLAGGED",
  );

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
      <h1 className="text-2xl font-bold text-[var(--color-text)] mb-2">
        Welcome back 👋
      </h1>
      <p className="text-[var(--color-text-secondary)] mb-8">
        Here&apos;s an overview of your interviews.
      </p>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        {[
          {
            label: "Total",
            value: interviews.length,
            color: "from-indigo-500/10 to-violet-500/10",
            text: "text-indigo-500",
          },
          {
            label: "Upcoming",
            value: upcoming.length,
            color: "from-yellow-500/10 to-orange-500/10",
            text: "text-yellow-500",
          },
          {
            label: "Completed",
            value: completed.length,
            color: "from-green-500/10 to-emerald-500/10",
            text: "text-green-500",
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className={`bg-gradient-to-br ${stat.color} rounded-2xl p-5 border border-[var(--color-border)]`}
          >
            <p className="text-sm text-[var(--color-text-secondary)]">
              {stat.label}
            </p>
            <p className={`text-3xl font-bold mt-1 ${stat.text}`}>
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {/* Upcoming Interviews */}
      <h2 className="text-lg font-semibold text-[var(--color-text)] mb-4">
        Upcoming Interviews
      </h2>
      {upcoming.length === 0 ? (
        <div className="text-center py-10 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl mb-8">
          <HiOutlineCalendar className="w-10 h-10 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
          <p className="text-[var(--color-text-secondary)]">
            No upcoming interviews
          </p>
        </div>
      ) : (
        <div className="space-y-3 mb-8">
          {upcoming.map((iv) => {
            const Icon = statusIcons[iv.status] ?? HiOutlineClock;
            return (
              <div
                key={iv.sessionId}
                className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                    <Icon className="w-5 h-5 text-indigo-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-[var(--color-text)] leading-snug text-base sm:text-lg">
                      {iv.interviewTitle}
                    </h3>
                    <p className="text-sm text-[var(--color-text-secondary)] mt-1 break-words">
                      {iv.orgName} · {iv.jobTitle}
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:items-end gap-3 w-full sm:w-auto border-t border-[var(--color-border)]/50 pt-4 sm:border-t-0 sm:pt-0">
                  <div className="flex items-center gap-3 flex-wrap sm:justify-end">
                    {iv.scheduledStart && (
                      <span className="text-xs text-[var(--color-text-secondary)] flex items-center gap-1.5">
                        <HiOutlineCalendar className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                        {new Date(iv.scheduledStart).toLocaleDateString("en-IN")}
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider shrink-0 ${
                        statusColors[iv.status] ?? ""
                      }`}
                    >
                      {iv.status.replace("_", " ")}
                    </span>
                  </div>
                  {/* Action Area */}
                  {iv.status !== "INVITED" ? (
                    iv.deliveryMethod === "WEB" || iv.deliveryMethod === "AI_INTERVIEW_WEB" ? (
                      <div className="flex items-center justify-center gap-1.5 px-3 py-2 w-full sm:w-auto bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] text-xs font-semibold rounded-xl border border-[var(--color-border)] cursor-not-allowed opacity-65 select-none">
                        <span>Closed</span>
                        <HiOutlineLockClosed className="w-3.5 h-3.5" />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between sm:justify-start gap-2 w-full sm:w-auto bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] px-4 py-2 rounded-xl opacity-65 cursor-not-allowed select-none">
                        <span className="text-xs text-[var(--color-text-secondary)]">Code Inactive:</span>
                        <code className="text-xs font-mono font-bold text-[var(--color-text-secondary)] tracking-wider">{iv.interviewCode}</code>
                        <HiOutlineLockClosed className="w-3.5 h-3.5 text-[var(--color-text-secondary)]" />
                      </div>
                    )
                  ) : iv.deliveryMethod === "WEB" || iv.deliveryMethod === "AI_INTERVIEW_WEB" ? (
                    <Link
                      href={`/candidate/join?code=${iv.interviewCode}`}
                      className="w-full sm:w-auto text-center px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition shadow-sm active:scale-98 flex items-center justify-center"
                    >
                      Start Web Interview
                    </Link>
                  ) : (
                    <div
                      onClick={() => handleCopyCode(iv.sessionId, iv.interviewCode)}
                      className="w-full sm:w-auto flex items-center justify-between sm:justify-start gap-3 bg-[var(--color-bg-primary)] border border-[var(--color-border)] px-4 py-2 rounded-xl hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-primary)]/5 cursor-pointer transition group/copy select-none shadow-sm"
                      title="Click to copy code"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--color-text-secondary)]">Desktop Code:</span>
                        <code className="text-sm font-bold text-[var(--color-text)] tracking-wider">{iv.interviewCode}</code>
                      </div>
                      <div>
                        {copiedId === iv.sessionId ? (
                          <HiOutlineCheck className="w-4 h-4 text-green-500" />
                        ) : (
                          <HiOutlineClipboardCopy className="w-4 h-4 text-[var(--color-text-secondary)] opacity-40 group-hover/copy:opacity-100 transition" />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent Results */}
      {completed.length > 0 && (
        <>
          <h2 className="text-lg font-semibold text-[var(--color-text)] mb-4">
            Recent Results
          </h2>
          <div className="space-y-3">
            {completed.slice(0, 5).map((iv) => (
              <div
                key={iv.sessionId}
                className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center justify-between"
              >
                <div>
                  <h3 className="font-semibold text-[var(--color-text)]">
                    {iv.interviewTitle}
                  </h3>
                  <p className="text-sm text-[var(--color-text-secondary)]">
                    {iv.orgName} · {iv.jobTitle}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    statusColors[iv.status] ?? ""
                  }`}
                >
                  {iv.status}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
