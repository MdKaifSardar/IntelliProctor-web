"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlineUsers,
  HiOutlinePlus,
  HiOutlineUpload,
  HiOutlineX,
  HiOutlineRefresh,
  HiOutlineTrash,
  HiOutlineClipboardCopy,
  HiOutlineCheck,
  HiOutlineChevronDown,
  HiOutlineCog,
  HiOutlineShieldCheck,
  HiOutlineClock,
  HiOutlineEye,
  HiOutlineArrowRight,
  HiOutlineDocumentText,
  HiSortAscending,
  HiSortDescending,
  HiChevronDown,
} from "react-icons/hi";
import { useAppSelector } from "@/store/hooks";
import {
  updateInterview,
  updateInterviewStatus,
  deleteInterview,
  getInterview,
  deleteSession,
  bulkDeleteSessions,
} from "@/lib/actions/interview/actions";
import {
  inviteCandidate,
  bulkInviteCandidates,
  listSessions,
  updateCandidateDecisions,
  bulkAdvanceCandidates,
  notifyCandidates,
} from "@/lib/actions/candidate/actions";
import { getJob } from "@/lib/actions/job/actions";
import InterviewPageHeader from "./InterviewPageHeader";
import ConfirmModal from "@/components/ConfirmModal";
import { InterviewDetail, SessionItem } from "./types";

interface InterviewDashboardViewProps {
  interview: InterviewDetail;
  initialSessions: SessionItem[];
  initialTotalCount: number;
  initialActiveCount: number;
  initialCompletedCount: number;
  orgId: string;
  jobId: string;
  interviewId: string;
  isAdmin: boolean;
}

const statusColors: Record<string, string> = {
  INVITED: "bg-yellow-500/10 text-yellow-500",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500",
  COMPLETED: "bg-purple-500/10 text-purple-500",
  SUBMITTED: "bg-green-500/10 text-green-500",
  FLAGGED: "bg-red-500/10 text-red-500",
};

const hmDecisionColors: Record<string, string> = {
  ADVANCE: "bg-green-500/10 text-green-500 border-green-500/20",
  REJECT: "bg-red-500/10 text-red-500 border-red-500/20",
  OFFER: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  PENDING: "bg-gray-500/10 text-gray-500 border-gray-500/20",
};

export default function InterviewDashboardView({
  interview: initialInterview,
  initialSessions,
  initialTotalCount,
  initialActiveCount,
  initialCompletedCount,
  orgId,
  jobId,
  interviewId,
  isAdmin,
}: InterviewDashboardViewProps) {
  const router = useRouter();
  const [interview, setInterview] = useState(initialInterview);
  
  // Header & Config State
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(interview.title);
  const [editStart, setEditStart] = useState(interview.scheduledStart || "");
  const [editEnd, setEditEnd] = useState(interview.scheduledEnd || "");
  const [saveBusy, setSaveBusy] = useState(false);
  const [confirmTargetStatus, setConfirmTargetStatus] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Candidate Table State
  const [sessions, setSessions] = useState<SessionItem[]>(initialSessions);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [activeCount, setActiveCount] = useState(initialActiveCount);
  const [completedCount, setCompletedCount] = useState(initialCompletedCount);
  const [isTableLoading, setIsTableLoading] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  
  const [currentPage, setCurrentPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortField, setSortField] = useState("createdAt");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [totalPages, setTotalPages] = useState(Math.ceil(initialTotalCount / 10));

  const [selectedSessions, setSelectedSessions] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteTab, setInviteTab] = useState<"single" | "bulk">("single");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleName, setSingleName] = useState("");
  const [bulkCSV, setBulkCSV] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [sessionToDelete, setSessionToDelete] = useState<SessionItem | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [showBulkDecisionConfirm, setShowBulkDecisionConfirm] = useState(false);
  const [pendingBulkDecision, setPendingBulkDecision] = useState<string | null>(null);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);

  const queryCache = useRef<Record<string, any>>({});
  const activeFetchKey = useRef<string>("");

  const fetchCandidates = useCallback(async (
    page = currentPage, 
    search = searchQuery, 
    status = statusFilter, 
    sField = sortField, 
    sDir = sortDirection,
    silent = false
  ) => {
    const fetchKey = `${page}-${search}-${status}-${sField}-${sDir}`;
    if (queryCache.current[fetchKey] && !silent) {
        const cached = queryCache.current[fetchKey];
        setSessions(cached.items);
        setTotalPages(cached.totalPages);
        setTotalCount(cached.totalCount);
        setActiveCount(cached.activeCount);
        setCompletedCount(cached.completedCount);
        return;
    }

    if (!silent) setIsTableLoading(true);
    else setIsRevalidating(true);
    
    activeFetchKey.current = fetchKey;

    const res = await listSessions(orgId, jobId, interviewId, {
      page,
      limit,
      search,
      status: status === "ALL" ? undefined : status as any,
      sortField: sField as any,
      sortDirection: sDir
    });

    if (activeFetchKey.current !== fetchKey) return;

    if (res.success && res.data) {
      setSessions(res.data.items);
      setTotalPages(res.data.totalPages);
      setTotalCount(res.data.totalCount);
      setActiveCount(res.data.activeCount);
      setCompletedCount(res.data.completedCount);
      queryCache.current[fetchKey] = res.data;
    }
    
    setIsTableLoading(false);
    setIsRevalidating(false);
  }, [orgId, jobId, interviewId, limit, currentPage, searchQuery, statusFilter, sortField, sortDirection]);

  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  // Handlers
  const handleSave = async () => {
    setSaveBusy(true);
    const res = await updateInterview(orgId, jobId, interviewId, {
      title: editTitle,
      scheduled_start: editStart,
      scheduled_end: editEnd,
    } as any);
    if (res.success) {
      toast.success("Updated");
      setIsEditing(false);
      setInterview(prev => ({ ...prev, title: editTitle, scheduledStart: editStart, scheduledEnd: editEnd }));
      router.refresh();
    }
    setSaveBusy(false);
  };

  const executeStatusChange = async () => {
    if (!confirmTargetStatus) return;
    setConfirmBusy(true);
    const res = await updateInterviewStatus(orgId, jobId, interviewId, confirmTargetStatus as any);
    if (res.success) {
      setInterview(prev => ({ ...prev, status: confirmTargetStatus }));
      router.refresh();
    }
    setConfirmBusy(false);
    setConfirmTargetStatus(null);
  };

  const handleDeleteInterview = async () => {
    setConfirmBusy(true);
    const res = await deleteInterview(orgId, jobId, interviewId);
    if (res.success) router.push(`/org/${orgId}/jobs/${jobId}`);
    setConfirmBusy(false);
  };

  const handleSingleInvite = async () => {
    if (!singleEmail.trim()) return toast.error("Email is required");
    setInviteBusy(true);
    const res = await inviteCandidate(orgId, jobId, interviewId, singleEmail.trim(), singleName.trim());
    if (res.success) {
      toast.success("Invitation sent");
      setShowInviteModal(false);
      setSingleEmail("");
      setSingleName("");
      queryCache.current = {};
      fetchCandidates(1, "", "ALL");
    } else {
      toast.error(res.error ?? "Failed to invite");
    }
    setInviteBusy(false);
  };

  const handleBulkInvite = async () => {
    const emails = bulkCSV.split(/[\n,]+/).map(e => e.trim()).filter(Boolean);
    if (emails.length === 0) return toast.error("No valid emails found");
    setInviteBusy(true);
    const res = await bulkInviteCandidates(orgId, jobId, interviewId, emails);
    if (res.success) {
      toast.success(`Invited ${res.data?.invited} candidates`);
      setShowInviteModal(false);
      setBulkCSV("");
      queryCache.current = {};
      fetchCandidates(1, "", "ALL");
    } else {
      toast.error(res.error ?? "Failed to invite");
    }
    setInviteBusy(false);
  };

  const handleDeleteSession = async () => {
    if (!sessionToDelete) return;
    setConfirmBusy(true);
    const res = await deleteSession(orgId, jobId, interviewId, sessionToDelete.id);
    if (res.success) {
      toast.success("Candidate removed");
      queryCache.current = {};
      fetchCandidates();
    } else {
      toast.error(res.error ?? "Failed to delete");
    }
    setConfirmBusy(false);
    setSessionToDelete(null);
  };

  const handleBulkDelete = async () => {
    setConfirmBusy(true);
    const res = await bulkDeleteSessions(orgId, jobId, interviewId, Array.from(selectedSessions));
    if (res.success) {
      toast.success("Sessions deleted");
      setSelectedSessions(new Set());
      queryCache.current = {};
      fetchCandidates();
    }
    setConfirmBusy(false);
    setShowBulkDeleteConfirm(false);
  };

  const executeBulkDecision = async () => {
    if (!pendingBulkDecision) return;
    setDecisionBusy(true);
    const result = pendingBulkDecision === "ADVANCE" 
      ? await bulkAdvanceCandidates(orgId, jobId, interviewId, Array.from(selectedSessions))
      : await updateCandidateDecisions(orgId, jobId, interviewId, Array.from(selectedSessions), pendingBulkDecision as any);
    
    if (result.success) {
      toast.success("Decisions updated");
      setSelectedSessions(new Set());
      queryCache.current = {};
      fetchCandidates();
    }
    setDecisionBusy(false);
    setShowBulkDecisionConfirm(false);
  };

  const handleNotifyCandidates = async () => {
    setNotifyBusy(true);
    const result = await notifyCandidates(orgId, jobId, interviewId, Array.from(selectedSessions));
    if (result.success) toast.success("Candidates notified");
    setNotifyBusy(false);
    setSelectedSessions(new Set());
  };

  const toggleSelection = (id: string) => {
    const newSet = new Set(selectedSessions);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedSessions(newSet);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <InterviewPageHeader
        interview={interview}
        sessions={sessions}
        totalCount={totalCount}
        activeCount={activeCount}
        completedCount={completedCount}
        orgId={orgId}
        jobId={jobId}
        interviewId={interviewId}
        isAdmin={isAdmin}
        router={router}
        isEditing={isEditing}
        setIsEditing={setIsEditing}
        editTitle={editTitle}
        setEditTitle={setEditTitle}
        editStart={editStart}
        setEditStart={setEditStart}
        editEnd={editEnd}
        setEditEnd={setEditEnd}
        saveBusy={saveBusy}
        handleSave={handleSave}
        handleStatusChange={setConfirmTargetStatus}
        setShowDeleteConfirm={setShowDeleteConfirm}
        enterEditMode={() => setIsEditing(true)}
      />

      {/* Config Summary Section (Compact) */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 mb-6 flex flex-wrap items-center gap-6 shadow-sm">
         <div className="flex items-center gap-3 pr-6 border-r border-[var(--color-border)]">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-primary)]/10 flex items-center justify-center shrink-0">
               <HiOutlineCog className="w-5 h-5 text-[var(--color-primary)]" />
            </div>
            <h2 className="text-sm font-bold text-[var(--color-text)]">Interview Config</h2>
         </div>
         
         {[
           { icon: HiOutlineShieldCheck, label: "Modules", value: interview.config?.active_modules?.join(", ") || "None" },
           { icon: HiOutlineClock, label: "Time Limit", value: `${interview.config?.time_limit_minutes || 0}m` },
           { icon: HiOutlineEye, label: "Face Detection", value: interview.config?.detect_multiple_faces ? "On" : "Off" },
           { icon: HiOutlineShieldCheck, label: "Audio", value: interview.config?.audio_enabled ? "Active" : "Off" }
         ].map((item, i) => (
           <div key={i} className="flex items-center gap-2.5">
              <item.icon className="w-4 h-4 text-[var(--color-text-secondary)]" />
              <div>
                <p className="text-[9px] uppercase tracking-wider font-bold text-[var(--color-text-secondary)] leading-none mb-0.5">{item.label}</p>
                <p className="text-xs font-bold text-[var(--color-text)] leading-none">{item.value}</p>
              </div>
           </div>
         ))}

         {isAdmin && (
           <button 
             onClick={() => router.push(`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`)}
             className="ml-auto flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-text)] hover:border-[var(--color-primary)]/40 transition-all group"
           >
             <HiOutlineDocumentText className="w-4 h-4 text-[var(--color-text-secondary)] group-hover:text-[var(--color-primary)]" />
             Manage Questions
           </button>
         )}
      </div>

      {/* Candidate Management Table */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-5 gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-[var(--color-text)]">
              Candidate List ({totalCount})
            </h2>
            {isRevalidating ? (
              <span className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)] bg-[var(--color-bg)] px-2 py-1 rounded-md border border-[var(--color-border)]">
                <svg className="animate-spin h-3 w-3 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                Syncing...
              </span>
            ) : (
              <button
                onClick={() => fetchCandidates(currentPage, searchQuery, statusFilter, sortField, sortDirection, true)}
                className="p-1 rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)] transition border border-transparent hover:border-[var(--color-border)]"
              >
                <HiOutlineRefresh className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <input
              type="text"
              placeholder="Search..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] outline-none w-full sm:w-48"
            />
            <div className="relative w-full sm:w-auto">
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
                className="appearance-none pl-3 pr-9 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)]/50 outline-none w-full sm:w-auto cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="INVITED">Invited</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
              <HiChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)] pointer-events-none" />
            </div>
            {isAdmin && (
              <button
                onClick={() => setShowInviteModal(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 transition w-full sm:w-auto"
              >
                <HiOutlinePlus className="w-4 h-4" />
                Invite
              </button>
            )}
          </div>
        </div>

        {sessions.length === 0 && !isTableLoading ? (
          <div className="text-center py-20">
            <HiOutlineUsers className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-20" />
            <p className="text-[var(--color-text-secondary)] text-sm">No candidates found.</p>
          </div>
        ) : (
          <div className="relative">
            {isTableLoading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--color-bg-secondary)]/80 backdrop-blur-sm rounded-xl">
                <svg className="animate-spin h-8 w-8 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
              </div>
            )}

            <div className="overflow-x-auto min-h-[300px]">
              <table className="w-full min-w-[900px]">
                <thead>
                  <tr className="border-b border-[var(--color-border)]">
                    <th className="w-12 px-4 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={sessions.length > 0 && selectedSessions.size === sessions.length}
                        onChange={() => {
                           if (selectedSessions.size === sessions.length) setSelectedSessions(new Set());
                           else setSelectedSessions(new Set(sessions.map(s => s.id)));
                        }}
                        className="rounded border-[var(--color-border)] text-[var(--color-primary)] cursor-pointer"
                      />
                    </th>
                    {[
                      { label: "Candidate", field: "candidateName" },
                      { label: "Status", field: "" },
                      { label: "Join Code", field: "" },
                      { label: "Invite Sent", field: "createdAt" },
                      { label: "Score", field: "verifiedScore" },
                      { label: "Risk", field: "riskScore" },
                      { label: "Decision", field: "" },
                    ].map((col) => (
                      <th
                        key={col.label}
                        onClick={() => col.field && (setSortField(col.field), setSortDirection(prev => prev === "asc" ? "desc" : "asc"))}
                        className={`text-left px-4 py-3 text-xs font-bold text-[var(--color-text-secondary)] uppercase ${col.field ? "cursor-pointer hover:bg-[var(--color-bg-tertiary)]" : ""}`}
                      >
                        <div className="flex items-center gap-1">
                          {col.label}
                          {col.field === sortField && (sortDirection === "asc" ? <HiSortAscending className="w-3.5 h-3.5" /> : <HiSortDescending className="w-3.5 h-3.5" />)}
                        </div>
                      </th>
                    ))}
                    <th className="text-right px-4 py-3 text-xs font-bold text-[var(--color-text-secondary)] uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {sessions.map((s) => (
                    <tr key={s.id} className={`transition ${selectedSessions.has(s.id) ? "bg-[var(--color-primary)]/5" : "hover:bg-[var(--color-bg-tertiary)]"}`}>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedSessions.has(s.id)}
                          onChange={() => toggleSelection(s.id)}
                          className="rounded border-[var(--color-border)] text-[var(--color-primary)] cursor-pointer"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[var(--color-text)] text-sm">{s.candidateName}</p>
                        <p className="text-[10px] text-[var(--color-text-secondary)]">{s.candidateEmail}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider ${statusColors[s.status] || "bg-gray-500/10 text-gray-400"}`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {s.joinCode ? (
                          <div onClick={() => {
                             navigator.clipboard.writeText(s.joinCode!);
                             setCopiedId(s.id);
                             toast.success("Code copied");
                             setTimeout(() => setCopiedId(null), 2000);
                          }} className="flex items-center gap-2 px-2 py-1 bg-[var(--color-bg-tertiary)] rounded-lg border border-[var(--color-border)] cursor-pointer hover:border-[var(--color-primary)] transition w-fit min-w-[90px] justify-center">
                            <code className="text-[10px] font-mono font-bold">{s.joinCode}</code>
                            {copiedId === s.id ? <HiOutlineCheck className="w-3 h-3 text-green-500" /> : <HiOutlineClipboardCopy className="w-3 h-3 text-[var(--color-text-secondary)]" />}
                          </div>
                        ) : "—"}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--color-text-secondary)] whitespace-nowrap">
                        {s.createdAt ? new Date(s.createdAt).toLocaleDateString("en-GB") : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {(s.status === "COMPLETED" || s.status === "FLAGGED") ? (
                          <div className="flex flex-col">
                            <span className="font-bold text-sm">{s.manualScore !== null ? s.manualScore : (s.verifiedScore || 0)} / {s.maxScore || 0}</span>
                          </div>
                        ) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`font-bold text-sm ${s.riskScore && s.riskScore >= 70 ? "text-red-500" : s.riskScore && s.riskScore >= 40 ? "text-yellow-500" : "text-green-500"}`}>
                          {s.riskScore !== null ? `${s.riskScore}%` : "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${hmDecisionColors[s.hmDecision || "PENDING"]}`}>
                          {s.hmDecision || "PENDING"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {(s.status === "COMPLETED" || s.status === "FLAGGED") && (
                            <button onClick={() => router.push(`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${s.id}`)} className="text-xs text-[var(--color-primary)] font-bold hover:underline">
                              Report
                            </button>
                          )}
                          {isAdmin && (
                            <button onClick={() => setSessionToDelete(s)} className="p-1.5 text-red-500 hover:bg-red-500/10 rounded-lg transition">
                              <HiOutlineTrash className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-6 border-t border-[var(--color-border)] mt-4 gap-4">
               <p className="text-xs text-[var(--color-text-secondary)]">
                  Showing <span className="font-bold text-[var(--color-text)]">{(currentPage - 1) * limit + 1}</span> to <span className="font-bold text-[var(--color-text)]">{Math.min(currentPage * limit, totalCount)}</span> of <span className="font-bold text-[var(--color-text)]">{totalCount}</span>
               </p>
               <div className="flex items-center gap-2">
                 <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage <= 1 || isTableLoading} className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-xs font-bold disabled:opacity-30">Previous</button>
                 <span className="text-xs font-bold px-2">{currentPage} / {totalPages || 1}</span>
                 <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage >= totalPages || isTableLoading} className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-xs font-bold disabled:opacity-30">Next</button>
               </div>
            </div>
          </div>
        )}
      </div>

      {/* Modals & Bulk Actions Overlay */}
      {selectedSessions.size > 0 && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] shadow-2xl rounded-2xl px-6 py-4 flex items-center gap-6 z-50 animate-in slide-in-from-bottom-5">
          <div className="flex items-center gap-3">
            <span className="w-6 h-6 rounded-full bg-[var(--color-primary)] text-white text-xs font-bold flex items-center justify-center">{selectedSessions.size}</span>
            <span className="text-sm font-bold">Selected</span>
          </div>
          <div className="h-6 w-px bg-[var(--color-border)]" />
          <div className="flex gap-2">
            {["REJECT", "PENDING", "ADVANCE", "OFFER"].map(d => (
              <button key={d} onClick={() => { setPendingBulkDecision(d); setShowBulkDecisionConfirm(true); }} className={`px-4 py-2 rounded-xl text-xs font-bold transition ${d === "REJECT" ? "text-red-500 bg-red-500/10 hover:bg-red-500/20" : "text-[var(--color-text)] bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)]"}`}>{d}</button>
            ))}
          </div>
          <button onClick={() => setShowBulkDeleteConfirm(true)} className="p-2 text-red-500 hover:bg-red-500/10 rounded-xl transition"><HiOutlineTrash className="w-5 h-5" /></button>
          <button onClick={() => setSelectedSessions(new Set())} className="p-2 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] rounded-xl transition"><HiOutlineX className="w-5 h-5" /></button>
        </div>
      )}

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-6 w-full max-w-lg shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-[var(--color-text)]">Invite Candidates</h3>
              <button onClick={() => setShowInviteModal(false)} className="p-2 rounded-xl hover:bg-[var(--color-bg-tertiary)] transition"><HiOutlineX className="w-6 h-6" /></button>
            </div>
            <div className="flex gap-1 bg-[var(--color-bg)] rounded-2xl p-1 mb-6">
              <button onClick={() => setInviteTab("single")} className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${inviteTab === "single" ? "bg-[var(--color-bg-secondary)] text-[var(--color-text)] shadow-sm" : "text-[var(--color-text-secondary)]"}`}>Single Invite</button>
              <button onClick={() => setInviteTab("bulk")} className={`flex-1 py-2.5 rounded-xl text-sm font-bold transition ${inviteTab === "bulk" ? "bg-[var(--color-bg-secondary)] text-[var(--color-text)] shadow-sm" : "text-[var(--color-text-secondary)]"}`}>Bulk CSV</button>
            </div>
            {inviteTab === "single" ? (
              <div className="space-y-4">
                <input type="email" value={singleEmail} onChange={(e) => setSingleEmail(e.target.value)} placeholder="Email Address" className="w-full px-5 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition" />
                <input type="text" value={singleName} onChange={(e) => setSingleName(e.target.value)} placeholder="Full Name (Optional)" className="w-full px-5 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition" />
                <button onClick={handleSingleInvite} disabled={inviteBusy} className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-bold hover:opacity-90 transition disabled:opacity-50">{inviteBusy ? "Inviting..." : "Send Invitation"}</button>
              </div>
            ) : (
              <div className="space-y-4">
                <textarea value={bulkCSV} onChange={(e) => setBulkCSV(e.target.value)} placeholder={`email1@test.com\nemail2@test.com`} rows={6} className="w-full px-5 py-3 rounded-2xl bg-[var(--color-bg)] border border-[var(--color-border)] outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition resize-none font-mono text-sm" />
                <button onClick={() => fileInputRef.current?.click()} className="w-full py-3 rounded-2xl border-2 border-dashed border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition flex items-center justify-center gap-2 font-bold text-sm"><HiOutlineUpload className="w-5 h-5" /> Upload CSV</button>
                <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => {
                   const file = e.target.files?.[0];
                   if (!file) return;
                   const reader = new FileReader();
                   reader.onload = (ev) => setBulkCSV(ev.target?.result as string);
                   reader.readAsText(file);
                }} />
                <button onClick={handleBulkInvite} disabled={inviteBusy || !bulkCSV.trim()} className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-bold hover:opacity-90 transition disabled:opacity-50">{inviteBusy ? "Inviting..." : "Invite All Candidates"}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modals */}
      <ConfirmModal isOpen={confirmTargetStatus !== null} title="Update Status?" message={`Change status to ${confirmTargetStatus}?`} confirmLabel="Update" variant="warning" isLoading={confirmBusy} onConfirm={executeStatusChange} onCancel={() => setConfirmTargetStatus(null)} />
      <ConfirmModal isOpen={showDeleteConfirm} title="Delete Interview?" message="This will delete ALL data for this interview. This cannot be undone." confirmLabel="Delete Everything" variant="danger" isLoading={confirmBusy} onConfirm={handleDeleteInterview} onCancel={() => setShowDeleteConfirm(false)} />
      <ConfirmModal isOpen={sessionToDelete !== null} title="Delete Candidate?" message={`Remove ${sessionToDelete?.candidateName} from this interview?`} confirmLabel="Delete" variant="danger" isLoading={confirmBusy} onConfirm={handleDeleteSession} onCancel={() => setSessionToDelete(null)} />
      <ConfirmModal isOpen={showBulkDeleteConfirm} title={`Delete ${selectedSessions.size} Sessions?`} message="Permanently delete all selected candidate data?" confirmLabel="Bulk Delete" variant="danger" isLoading={confirmBusy} onConfirm={handleBulkDelete} onCancel={() => setShowBulkDeleteConfirm(false)} />
      <ConfirmModal isOpen={showBulkDecisionConfirm} title="Bulk Action" message={`Update ${selectedSessions.size} candidates to ${pendingBulkDecision}?`} confirmLabel="Proceed" variant="warning" isLoading={decisionBusy} onConfirm={executeBulkDecision} onCancel={() => setShowBulkDecisionConfirm(false)} />
    </div>
  );
}
