"use client";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import {
  HiOutlineClipboardCheck,
  HiOutlineCalendar,
  HiOutlineSearch,
  HiOutlineOfficeBuilding,
  HiOutlineBriefcase,
  HiOutlineRefresh,
  HiOutlineExclamationCircle,
  HiOutlineClipboardCopy,
  HiOutlineCheck,
  HiOutlineLink,
  HiOutlineLockClosed,
} from "react-icons/hi";
import { toast } from "react-hot-toast";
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
  hmDecision: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  riskScore: number | null;
  interviewCode: string;
  deliveryMethod?: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB";
}

const statusColors: Record<string, string> = {
  INVITED: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  SUBMITTED: "bg-green-500/10 text-green-500 border-green-500/20",
  COMPLETED: "bg-green-500/10 text-green-500 border-green-500/20",
  FLAGGED: "bg-red-500/10 text-red-500 border-red-500/20",
};

const decisionColors: Record<string, string> = {
  ADVANCE: "bg-indigo-500/10 text-indigo-500 border-indigo-500/20",
  REJECT: "bg-red-500/10 text-red-500 border-red-500/20",
  OFFER: "bg-green-500/10 text-green-500 border-green-500/20",
  PENDING: "bg-gray-500/10 text-gray-500 border-gray-500/20",
};

const isLockedStatus = (status: string): boolean => {
  return status !== "INVITED";
};

interface AvailableFilters {
  orgs: string[];
  jobs: string[];
}

function InterviewsSkeleton() {
  return (
    <div className="flex flex-col gap-4">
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
  );
}

export default function InterviewsPage() {
  const [allItems, setAllItems] = useState<MyInterview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyCode = (id: string, code: string, deliveryMethod?: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB") => {
    const isWeb = deliveryMethod === "WEB" || deliveryMethod === "AI_INTERVIEW_WEB";
    const textToCopy = isWeb
      ? `${window.location.origin}/candidate/join?code=${code}`
      : code;
      
    navigator.clipboard.writeText(textToCopy);
    setCopiedId(id);
    toast.success(isWeb ? "Magic Link copied" : "Code copied", { id: "copy-code" });
    setTimeout(() => setCopiedId(null), 2000);
  };
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [filterOrg, setFilterOrg] = useState<string>("ALL");
  const [filterJob, setFilterJob] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [availableFilters, setAvailableFilters] = useState<AvailableFilters>({
    orgs: [],
    jobs: [],
  });
  
  const hasFetched = useRef(false);

  const fetchAllData = useCallback(async (force = false) => {
    if (hasFetched.current && !force) return;
    
    setIsLoading(true);
    setFetchError(null);
    const res = await listMyInterviews(1, 500);

    if (res.success && res.data) {
      setAllItems(res.data.items);
      setAvailableFilters(res.data.availableFilters);
      hasFetched.current = true;
    } else if (!res.success) {
      setFetchError(res.error ?? "An unexpected error occurred");
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const { filteredAndSearched, totalCount, totalPages } = useMemo(() => {
    let list = allItems;
    if (filterStatus !== "ALL") list = list.filter((iv) => iv.status === filterStatus);
    if (filterOrg !== "ALL") list = list.filter((iv) => iv.orgName === filterOrg);
    if (filterJob !== "ALL") list = list.filter((iv) => iv.jobTitle === filterJob);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (iv) =>
          iv.interviewTitle.toLowerCase().includes(q) ||
          iv.orgName.toLowerCase().includes(q) ||
          iv.jobTitle.toLowerCase().includes(q)
      );
    }
    const count = list.length;
    return {
      filteredAndSearched: list,
      totalCount: count,
      totalPages: Math.max(1, Math.ceil(count / 10)),
    };
  }, [allItems, filterStatus, filterOrg, filterJob, search]);

  useEffect(() => {
    setPage(1);
  }, [filterStatus, filterOrg, filterJob, search]);

  const safePage = Math.min(page, totalPages);
  const filtered = filteredAndSearched.slice((safePage - 1) * 10, safePage * 10);

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-[var(--color-text)]">
          My Interviews
        </h1>
        <button
          onClick={() => fetchAllData(true)}
          disabled={isLoading}
          className="flex items-center justify-center w-10 h-10 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] disabled:opacity-50 transition cursor-pointer shadow-sm"
          title="Refresh interview list"
        >
          <HiOutlineRefresh className={`w-5 h-5 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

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
          onChange={(e) => {
            setFilterStatus(e.target.value);
            setPage(1);
          }}
          className="px-4 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] shrink-0"
        >
          <option value="ALL">All Status</option>
          <option value="INVITED">Invited</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="COMPLETED">Completed</option>
          <option value="FLAGGED">Flagged</option>
        </select>

        <select
          value={filterOrg}
          onChange={(e) => {
            setFilterOrg(e.target.value);
            setPage(1);
          }}
          className="px-4 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] shrink-0"
        >
          <option value="ALL">All Orgs</option>
          {availableFilters.orgs.map((org) => (
            <option key={org} value={org}>
              {org}
            </option>
          ))}
        </select>

        <select
          value={filterJob}
          onChange={(e) => {
            setFilterJob(e.target.value);
            setPage(1);
          }}
          className="px-4 py-2.5 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] shrink-0"
        >
          <option value="ALL">All Jobs</option>
          {availableFilters.jobs.map((job) => (
            <option key={job} value={job}>
              {job}
            </option>
          ))}
        </select>
      </div>

      <div>
        {isLoading ? (
          <InterviewsSkeleton />
        ) : fetchError ? (
          <div className="flex flex-col items-center justify-center py-20 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl text-center px-6">
            <HiOutlineExclamationCircle className="w-12 h-12 text-red-500 mb-4 opacity-80" />
            <h2 className="text-xl font-semibold text-[var(--color-text)] mb-2">
              Oops! Something went wrong
            </h2>
            <p className="text-[var(--color-text-secondary)] max-w-md mb-6 leading-relaxed">
              {fetchError}
            </p>
            <button
              onClick={() => fetchAllData(true)}
              className="flex items-center gap-2 px-6 py-2.5 bg-[var(--color-primary)] text-white rounded-xl hover:bg-[var(--color-primary-hover)] transition font-medium"
            >
              <HiOutlineRefresh
                className={`w-4 h-4 ${isLoading ? "animate-spin" : ""}`}
              />
              Try Again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl">
            <HiOutlineClipboardCheck className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
            <p className="text-[var(--color-text-secondary)]">
              No interviews found
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {filtered.map((iv) => (
              <div
                key={iv.sessionId}
                className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 hover:border-[var(--color-primary)]/40 transition"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    {/* Header: Title + Status + Actionable Code */}
                    <div className="flex flex-col gap-4">
                      <div className="flex flex-col gap-1">
                        <h3 className="font-semibold text-[var(--color-text)] leading-snug text-lg">
                          {iv.interviewTitle}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider shrink-0 ${
                              statusColors[iv.status] ??
                              "bg-gray-500/10 text-gray-400 border-gray-500/20"
                            }`}
                          >
                            {iv.status.replace("_", " ")}
                          </span>
                          {iv.hmDecision && (
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border uppercase tracking-wider shrink-0 ${
                                decisionColors[iv.hmDecision] ??
                                "bg-gray-500/10 text-gray-400 border-gray-500/20"
                              }`}
                            >
                              {iv.hmDecision}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Info breadcrumb */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--color-text-secondary)]">
                        <span className="flex items-center gap-1.5">
                          <HiOutlineOfficeBuilding className="w-4 h-4 shrink-0 text-[var(--color-primary)]/60" />
                          <span className="font-medium text-[var(--color-text)]">
                            {iv.orgName}
                          </span>
                        </span>
                        <span className="text-[var(--color-border)]">·</span>
                        <span className="flex items-center gap-1.5">
                          <HiOutlineBriefcase className="w-4 h-4 shrink-0 text-[var(--color-primary)]/60" />
                          <span className="font-medium text-[var(--color-text)]">
                            {iv.jobTitle}
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>

                  {isLockedStatus(iv.status) ? (
                    iv.deliveryMethod === "WEB" || iv.deliveryMethod === "AI_INTERVIEW_WEB" ? (
                      <div className="w-fit flex items-center gap-2 px-4 py-3 bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)] text-[var(--color-text-secondary)] opacity-60 cursor-not-allowed select-none">
                        <span className="text-sm font-mono font-bold tracking-wider uppercase">
                          Closed
                        </span>
                        <HiOutlineLockClosed className="w-5 h-5 opacity-60" />
                      </div>
                    ) : (
                      <div className="w-fit flex items-center gap-3 px-4 py-2 bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)] opacity-60 cursor-not-allowed select-none">
                        <div className="flex flex-col">
                          <span className="text-[9px] uppercase tracking-widest font-black opacity-60 leading-none mb-1 text-[var(--color-text-secondary)]">
                            Code Inactive
                          </span>
                          <code className="text-sm font-mono font-bold tracking-wider text-[var(--color-text-secondary)]">
                            {iv.interviewCode}
                          </code>
                        </div>
                        <HiOutlineLockClosed className="w-5 h-5 opacity-60 text-[var(--color-text-secondary)]" />
                      </div>
                    )
                  ) : iv.interviewCode && (iv.deliveryMethod === "WEB" || iv.deliveryMethod === "AI_INTERVIEW_WEB") ? (
                    <div className="flex items-center gap-2">
                      <a
                        href={`/candidate/join?code=${iv.interviewCode}`}
                        className="w-fit flex items-center gap-2 px-4 py-2.5 bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)] group/code relative overflow-hidden transition-all cursor-pointer shadow-sm active:scale-95 hover:border-indigo-500/40 hover:bg-indigo-50/50 dark:hover:bg-indigo-500/5 text-indigo-600 dark:text-indigo-400"
                        title="Click to launch web interview"
                      >
                        <span className="text-sm font-mono font-bold tracking-wider">
                          Join Now ({iv.interviewCode})
                        </span>
                        <HiOutlineLink className="w-5 h-5 text-indigo-600 dark:text-indigo-400 opacity-60 group-hover/code:opacity-100 transition-opacity" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(iv.sessionId, iv.interviewCode, iv.deliveryMethod)}
                        className="p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg)] transition shrink-0"
                        title="Copy Magic Link"
                      >
                        {copiedId === iv.sessionId ? (
                          <HiOutlineCheck className="w-5 h-5 text-green-500" />
                        ) : (
                          <HiOutlineClipboardCopy className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  ) : iv.interviewCode && (
                    <div className="flex items-center gap-2">
                      <a
                        href={`/candidate/join?code=${iv.interviewCode}`}
                        className="w-fit flex items-center gap-3 px-4 py-2 bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)] group/code transition-all cursor-pointer shadow-sm hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-primary)]/5"
                        title="Click to view join instructions"
                      >
                        <div className="flex flex-col">
                          <span className="text-[9px] uppercase tracking-widest font-black opacity-60 leading-none mb-1 text-[var(--color-text-secondary)]">
                            Interview Code
                          </span>
                          <code className="text-sm font-mono font-bold tracking-wider text-[var(--color-text)]">
                            {iv.interviewCode}
                          </code>
                        </div>
                        <HiOutlineLink className="w-4 h-4 text-[var(--color-primary)] opacity-70 group-hover/code:opacity-100" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(iv.sessionId, iv.interviewCode, iv.deliveryMethod)}
                        className="p-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg)] transition shrink-0"
                        title="Copy Join Code"
                      >
                        {copiedId === iv.sessionId ? (
                          <HiOutlineCheck className="w-5 h-5 text-green-500" />
                        ) : (
                          <HiOutlineClipboardCopy className="w-5 h-5" />
                        )}
                      </button>
                    </div>
                  )}

                  {/* Schedule Section */}
                  <div className="flex flex-col md:items-end gap-1.5 shrink-0">
                    {iv.scheduledStart || iv.scheduledEnd ? (
                      <div className="flex flex-col md:items-end gap-1 text-xs text-[var(--color-text-secondary)]">
                        {iv.scheduledStart && (
                          <span className="flex items-center gap-1">
                            <HiOutlineCalendar className="w-3.5 h-3.5 shrink-0 text-[var(--color-primary)]" />
                            <span className="font-medium text-[var(--color-text)]">
                              {new Date(iv.scheduledStart).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                            <span className="text-[var(--color-text-secondary)]">at</span>
                            <span className="font-medium text-[var(--color-text)]">
                              {new Date(iv.scheduledStart).toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </span>
                        )}
                        {iv.scheduledEnd && (
                          <span className="flex items-center gap-1 mt-0.5">
                            <span className="text-[var(--color-text-secondary)]">Ends:</span>
                            <span className="font-medium text-[var(--color-text)]">
                              {new Date(iv.scheduledEnd).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                              })}
                            </span>
                            <span className="text-[var(--color-text-secondary)]">at</span>
                            <span className="font-medium text-[var(--color-text)]">
                              {new Date(iv.scheduledEnd).toLocaleTimeString("en-IN", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-[var(--color-text-secondary)] italic">
                        Not scheduled
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pagination Controls - Outside the min-height container for natural follow but still stable */}
      <div className="mt-8 flex items-center justify-between p-4 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl">
        <span className="text-sm text-[var(--color-text-secondary)]">
          {totalCount > 0 ? (
            <>
              Showing {Math.min((page - 1) * 10 + 1, totalCount)} to{" "}
              {Math.min(page * 10, totalCount)} of {totalCount}
            </>
          ) : (
            "No interviews to show"
          )}
        </span>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1 || isLoading}
            className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-30 disabled:cursor-not-allowed transition"
          >
            Previous
          </button>
          <div className="h-8 w-px bg-[var(--color-border)] mx-1" />
          <span className="text-sm font-semibold text-[var(--color-primary)]">
            Page {page} of {Math.max(1, totalPages)}
          </span>
          <div className="h-8 w-px bg-[var(--color-border)] mx-1" />
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages || totalPages === 0 || isLoading}
            className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-30 disabled:cursor-not-allowed transition"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
