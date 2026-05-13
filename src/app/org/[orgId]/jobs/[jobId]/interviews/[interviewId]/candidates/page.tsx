"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlineArrowLeft,
  HiOutlineUsers,
  HiOutlinePlus,
  HiOutlineUpload,
  HiOutlineX,
  HiOutlineDocumentText,
  HiOutlineExclamationCircle,
  HiOutlineTrash,
  HiOutlineClipboardCopy,
  HiOutlineCheck,
  HiSelector,
  HiSortAscending,
  HiSortDescending,
  HiChevronDown,
} from "react-icons/hi";
import { useAppSelector } from "@/store/hooks";
import {
  deleteSession,
  bulkDeleteSessions,
  getInterview,
} from "@/lib/actions/interview/actions";
import {
  inviteCandidate,
  bulkInviteCandidates,
  listSessions,
  updateCandidateDecisions,
  bulkAdvanceCandidates,
  notifyCandidates,
} from "@/lib/actions/candidate/actions";
import { parseCandidateCSV } from "@/lib/utils/csv";
import ConfirmModal from "@/components/ConfirmModal";
import TableSkeleton from "@/components/ui/Skeleton/TableSkeleton";

interface SessionItem {
  id: string;
  candidateEmail: string;
  candidateName: string;
  status: string;
  riskScore: number | null;
  startedAt: string | null;
  completedAt: string | null;
  duration: number | null;
  verifiedScore: number | null;
  maxScore: number | null;
  manualScore: number | null;
  hmDecision: string | null;
  createdAt: string | null;
  joinCode?: string;
}

const hmDecisionColors: Record<string, string> = {
  ADVANCE: "bg-green-500/10 text-green-500 border-green-500/20",
  REJECT: "bg-red-500/10 text-red-500 border-red-500/20",
  OFFER: "bg-purple-500/10 text-purple-500 border-purple-500/20",
  PENDING: "bg-gray-500/10 text-gray-500 border-gray-500/20",
};

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  SCHEDULED: "bg-blue-500/10 text-blue-500",
  COMPLETED: "bg-purple-500/10 text-purple-500",
  ARCHIVED: "bg-gray-500/10 text-gray-400",
  INVITED: "bg-yellow-500/10 text-yellow-500",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500",
  SUBMITTED: "bg-green-500/10 text-green-500",
  FLAGGED: "bg-red-500/10 text-red-500",
};

export default function CandidateManagementPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;
  const interviewId = params.interviewId as string;
  const currentRole = useAppSelector((s) => s.organization.currentRole);

  const [interview, setInterview] = useState<any>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [isTableLoading, setIsTableLoading] = useState(false);

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortField, setSortField] = useState("createdAt");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("desc");
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const [isRevalidating, setIsRevalidating] = useState(false);
  const queryCache = useRef<Record<string, any>>({});
  const activeFetchKey = useRef<string>("");

  // Invite states
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteTab, setInviteTab] = useState<"single" | "bulk">("single");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleName, setSingleName] = useState("");
  const [bulkCSV, setBulkCSV] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [confirmBusy, setConfirmBusy] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<SessionItem | null>(null);
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [selectedSessions, setSelectedSessions] = useState<Set<string>>(new Set());
  
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [showBulkDecisionConfirm, setShowBulkDecisionConfirm] = useState(false);
  const [pendingBulkDecision, setPendingBulkDecision] = useState<"ADVANCE" | "REJECT" | "OFFER" | "PENDING" | null>(null);

  const isAdmin = currentRole === "ORG_OWNER" || currentRole === "ORG_ADMIN";
  const canInvite = isAdmin || currentRole === "HIRING_MANAGER";

  useEffect(() => {
    const fetchInterviewData = async () => {
      const res = await getInterview(orgId, jobId, interviewId);
      if (res.success && res.data) {
        setInterview(res.data);
      }
      setIsInitialLoad(false);
    };
    fetchInterviewData();
  }, [orgId, jobId, interviewId]);

  const fetchCandidates = async (
    page: number = currentPage,
    search: string = searchQuery,
    status: string = statusFilter,
    sField: string = sortField,
    sDir: "asc" | "desc" = sortDirection,
    forceRefresh: boolean = false,
    fetchLimit: number = limit,
  ) => {
    const cacheKey = JSON.stringify({ page, limit: fetchLimit, search, status, sField, sDir });
    activeFetchKey.current = cacheKey;

    if (!forceRefresh && queryCache.current[cacheKey]) {
      const cached = queryCache.current[cacheKey];
      setSessions(cached.items);
      setTotalPages(cached.totalPages);
      setTotalCount(cached.totalCount);
      setCurrentPage(cached.currentPage);
      return;
    }

    if (forceRefresh) setIsRevalidating(true);
    else setIsTableLoading(true);

    const sessRes = await listSessions(orgId, jobId, interviewId, page, fetchLimit, search, status, sField, sDir);
    if (activeFetchKey.current !== cacheKey) return;

    if (sessRes.success && sessRes.data) {
      queryCache.current[cacheKey] = sessRes.data;
      setSessions(sessRes.data.items);
      setTotalPages(sessRes.data.totalPages);
      setTotalCount(sessRes.data.totalCount);
      setCurrentPage(sessRes.data.currentPage);
    }
    setIsTableLoading(false);
    setIsRevalidating(false);
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchCandidates(currentPage, searchQuery, statusFilter, sortField, sortDirection, false, limit);
    }, 300);
    return () => clearTimeout(timer);
  }, [currentPage, limit, searchQuery, statusFilter, sortField, sortDirection]);

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast.success("Code copied");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      setBulkCSV(text);
      toast.success("CSV file loaded");
    };
    reader.readAsText(file);
    // Reset input
    e.target.value = "";
  };

  const handleDeleteSession = async () => {
    if (!sessionToDelete) return;
    setConfirmBusy(true);
    const res = await deleteSession(orgId, jobId, interviewId, sessionToDelete.id);
    if (res.success) {
      toast.success("Session deleted");
      setSessionToDelete(null);
      queryCache.current = {};
      fetchCandidates(currentPage, searchQuery, statusFilter, sortField, sortDirection, true, limit);
      router.refresh(); // Sync Dashboard
    } else {
      toast.error(res.error ?? "Failed to delete");
    }
    setConfirmBusy(false);
  };

  const handleBulkDelete = async () => {
    if (selectedSessions.size === 0) return;
    setConfirmBusy(true);
    const res = await bulkDeleteSessions(orgId, jobId, interviewId, Array.from(selectedSessions));
    if (res.success) {
      toast.success(`Deleted ${selectedSessions.size} sessions`);
      setSelectedSessions(new Set());
      setShowBulkDeleteConfirm(false);
      queryCache.current = {};
      fetchCandidates(currentPage, searchQuery, statusFilter, sortField, sortDirection, true, limit);
      router.refresh(); // Sync Dashboard
    } else {
      toast.error(res.error ?? "Failed to bulk delete");
    }
    setConfirmBusy(false);
  };

  const handleSingleInvite = async () => {
    if (!singleEmail.trim()) {
      toast.error("Email is required");
      return;
    }
    setInviteBusy(true);
    const result = await inviteCandidate(orgId, jobId, interviewId, singleEmail.trim(), singleName.trim() || undefined);
    if (result.success) {
      toast.success("Candidate invited!");
      setSingleEmail("");
      setSingleName("");
      setShowInviteModal(false);
      queryCache.current = {};
      fetchCandidates(1, searchQuery, statusFilter, sortField, sortDirection, true, limit);
      router.refresh(); // Sync Dashboard
    } else {
      toast.error(result.error ?? "Failed to invite");
    }
    setInviteBusy(false);
  };

  const handleBulkInvite = async () => {
    const { valid, invalid } = parseCandidateCSV(bulkCSV);
    if (valid.length === 0) {
      toast.error("No valid emails found");
      return;
    }
    setInviteBusy(true);
    const result = await bulkInviteCandidates(orgId, jobId, interviewId, valid);
    if (result.success && result.data) {
      toast.success(`Invited ${result.data.invited} candidates`);
      setBulkCSV("");
      setShowInviteModal(false);
      queryCache.current = {};
      fetchCandidates(1, searchQuery, statusFilter, sortField, sortDirection, true, limit);
      router.refresh(); // Sync Dashboard
    } else {
      toast.error(result.error ?? "Bulk invite failed");
    }
    setInviteBusy(false);
  };

  const handleBulkDecision = async () => {
    if (!pendingBulkDecision || selectedSessions.size === 0) return;
    const decision = pendingBulkDecision;
    setDecisionBusy(true);

    let result;
    if (decision === "ADVANCE") {
      result = await bulkAdvanceCandidates(orgId, jobId, interviewId, Array.from(selectedSessions));
    } else {
      result = await updateCandidateDecisions(orgId, jobId, interviewId, Array.from(selectedSessions), decision);
    }

    if (result.success) {
      toast.success("Decisions updated");
      setSelectedSessions(new Set());
      queryCache.current = {};
      fetchCandidates(currentPage, searchQuery, statusFilter, sortField, sortDirection, true, limit);
      router.refresh();
    } else {
      toast.error(result.error ?? "Failed to update");
    }
    setDecisionBusy(false);
    setShowBulkDecisionConfirm(false);
  };

  const handleNotifyCandidates = async () => {
    if (selectedSessions.size === 0) return;
    setNotifyBusy(true);
    const result = await notifyCandidates(orgId, jobId, interviewId, Array.from(selectedSessions));
    if (result.success) {
      toast.success("Candidates notified");
      setSelectedSessions(new Set());
    } else {
      toast.error(result.error ?? "Failed to notify");
    }
    setNotifyBusy(false);
  };

  const getRiskColor = (score: number | null) => {
    if (score === null) return "text-[var(--color-text-secondary)]";
    if (score >= 70) return "text-red-500";
    if (score >= 40) return "text-yellow-500";
    return "text-green-500";
  };

  if (isInitialLoad) return <div className="p-8"><TableSkeleton /></div>;

  return (
    <div className="pb-8 max-w-7xl mx-auto">
      <button
        onClick={() => router.push(`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}`)}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6 group"
      >
        <HiOutlineArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
        Back to Dashboard
      </button>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">Manage Candidates</h1>
          <p className="text-[var(--color-text-secondary)] text-sm mt-1">
            Invite and manage candidates for <span className="text-[var(--color-text)] font-semibold">{interview?.title}</span>
          </p>
        </div>
        {canInvite && (
          <button
            onClick={() => setShowInviteModal(true)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-xl font-medium hover:from-indigo-600 hover:to-violet-700 transition shadow-lg shadow-indigo-500/20"
          >
            <HiOutlinePlus className="w-5 h-5" />
            Invite Candidates
          </button>
        )}
      </div>

      {/* Bulk Actions Bar */}
      {selectedSessions.size > 0 && (
        <div className="bg-indigo-500/10 border border-indigo-500/20 rounded-2xl p-4 mb-6 flex flex-wrap items-center justify-between gap-4 animate-in fade-in zoom-in duration-300">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-indigo-500">
              {selectedSessions.size} candidates selected
            </span>
            <button
              onClick={() => setSelectedSessions(new Set())}
              className="text-xs text-[var(--color-text-secondary)] hover:text-indigo-500 transition"
            >
              Clear selection
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setPendingBulkDecision("ADVANCE"); setShowBulkDecisionConfirm(true); }}
              className="px-3 py-1.5 bg-green-500 text-white text-xs font-medium rounded-lg hover:bg-green-600 transition"
            >
              Advance
            </button>
            <button
              onClick={() => { setPendingBulkDecision("REJECT"); setShowBulkDecisionConfirm(true); }}
              className="px-3 py-1.5 bg-red-500 text-white text-xs font-medium rounded-lg hover:bg-red-600 transition"
            >
              Reject
            </button>
            <button
              onClick={handleNotifyCandidates}
              disabled={notifyBusy}
              className="px-3 py-1.5 bg-indigo-500 text-white text-xs font-medium rounded-lg hover:bg-indigo-600 transition disabled:opacity-50"
            >
              {notifyBusy ? "Notifying..." : "Notify"}
            </button>
            <button
              onClick={() => setShowBulkDeleteConfirm(true)}
              className="p-1.5 bg-red-500/10 text-red-500 rounded-lg hover:bg-red-500/20 transition"
            >
              <HiOutlineTrash className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Filters & Search */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 mb-6">
        <div className="flex flex-col lg:flex-row gap-4">
          <div className="flex-1 relative">
            <input
              type="text"
              placeholder="Search by name or email..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:ring-2 focus:ring-indigo-500/50 outline-none transition"
            />
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-secondary)]">
              <HiSelector className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setCurrentPage(1); }}
              className="px-4 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:ring-2 focus:ring-indigo-500/50 outline-none transition cursor-pointer"
            >
              <option value="ALL">All Status</option>
              <option value="INVITED">Invited</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="COMPLETED">Completed</option>
              <option value="FLAGGED">Flagged</option>
            </select>
            <div className="flex items-center gap-1 p-1 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl">
              {[10, 25, 50].map((v) => (
                <button
                  key={v}
                  onClick={() => { setLimit(v); setCurrentPage(1); }}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition ${limit === v ? "bg-indigo-500 text-white" : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"}`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-sm">
        {isTableLoading ? (
          <div className="p-8"><TableSkeleton /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--color-bg-tertiary)] border-b border-[var(--color-border)]">
                  <th className="p-4 w-10">
                    <input
                      type="checkbox"
                      checked={selectedSessions.size === sessions.length && sessions.length > 0}
                      onChange={() => {
                        if (selectedSessions.size === sessions.length && sessions.length > 0) setSelectedSessions(new Set());
                        else setSelectedSessions(new Set(sessions.map(s => s.id)));
                      }}
                      className="rounded border-[var(--color-border)] text-indigo-500 focus:ring-indigo-500/50"
                    />
                  </th>
                  <th className="p-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider cursor-pointer group" onClick={() => {
                    if (sortField === "candidateName") setSortDirection(sortDirection === "asc" ? "desc" : "asc");
                    else { setSortField("candidateName"); setSortDirection("asc"); }
                    setCurrentPage(1);
                  }}>
                    <div className="flex items-center gap-1">
                      Candidate
                      {sortField === "candidateName" ? (sortDirection === "asc" ? <HiSortAscending className="w-3.5 h-3.5" /> : <HiSortDescending className="w-3.5 h-3.5" />) : <HiSelector className="w-3.5 h-3.5 opacity-0 group-hover:opacity-50 transition" />}
                    </div>
                  </th>
                  <th className="p-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">Status</th>
                  <th className="p-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">Risk / Score</th>
                  <th className="p-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">Joined</th>
                  <th className="p-4 text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-[var(--color-text-secondary)]">
                      <div className="flex flex-col items-center gap-2">
                        <HiOutlineUsers className="w-10 h-10 opacity-20" />
                        <p>No candidates found matching your criteria.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  sessions.map((session) => (
                    <tr key={session.id} className="hover:bg-indigo-500/5 transition-colors group/row">
                      <td className="p-4">
                        <input
                          type="checkbox"
                          checked={selectedSessions.has(session.id)}
                          onChange={() => {
                            const newSet = new Set(selectedSessions);
                            if (newSet.has(session.id)) newSet.delete(session.id);
                            else newSet.add(session.id);
                            setSelectedSessions(newSet);
                          }}
                          className="rounded border-[var(--color-border)] text-indigo-500 focus:ring-indigo-500/50"
                        />
                      </td>
                      <td className="p-4">
                        <div className="flex flex-col">
                          <span className="font-semibold text-[var(--color-text)]">{session.candidateName || "Pending Invite"}</span>
                          <span className="text-xs text-[var(--color-text-secondary)]">{session.candidateEmail}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex flex-col gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold w-fit ${statusColors[session.status] || statusColors.DRAFT}`}>
                            {session.status}
                          </span>
                          {session.hmDecision && (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold w-fit border ${hmDecisionColors[session.hmDecision] || hmDecisionColors.PENDING}`}>
                              {session.hmDecision}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex flex-col gap-0.5">
                          {session.riskScore !== null ? (
                            <span className={`text-sm font-bold ${getRiskColor(session.riskScore)}`}>
                              Risk: {session.riskScore}%
                            </span>
                          ) : (
                            <span className="text-xs text-[var(--color-text-secondary)]">No Risk Data</span>
                          )}
                          {session.verifiedScore !== null && (
                            <span className="text-xs text-[var(--color-text)]">
                              Score: {session.verifiedScore} / {session.maxScore || 100}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-sm text-[var(--color-text-secondary)]">
                        {session.startedAt ? new Date(session.startedAt).toLocaleDateString() : (session.createdAt ? new Date(session.createdAt).toLocaleDateString() : "-")}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          {session.joinCode && (
                            <button
                              onClick={() => handleCopyCode(session.id, session.joinCode!)}
                              className="p-1.5 rounded-lg bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-indigo-500 transition"
                              title="Copy Join Code"
                            >
                              {copiedId === session.id ? <HiOutlineCheck className="w-4 h-4 text-green-500" /> : <HiOutlineClipboardCopy className="w-4 h-4" />}
                            </button>
                          )}
                          <button
                            onClick={() => router.push(`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${session.id}`)}
                            className="p-1.5 rounded-lg bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-indigo-500 transition"
                            title="View Report"
                          >
                            <HiOutlineDocumentText className="w-4 h-4" />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => setSessionToDelete(session)}
                              className="p-1.5 rounded-lg bg-[var(--color-bg-tertiary)] text-red-400 hover:text-red-500 transition opacity-0 group-hover/row:opacity-100"
                              title="Delete Session"
                            >
                              <HiOutlineTrash className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="p-4 bg-[var(--color-bg-tertiary)] border-t border-[var(--color-border)] flex items-center justify-between">
          <p className="text-xs text-[var(--color-text-secondary)]">
            Showing <span className="font-medium text-[var(--color-text)]">{sessions.length}</span> of <span className="font-medium text-[var(--color-text)]">{totalCount}</span> candidates
          </p>
          <div className="flex items-center gap-2">
            <button
              disabled={currentPage === 1}
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              className="px-3 py-1 rounded-lg border border-[var(--color-border)] text-xs font-medium hover:bg-[var(--color-bg)] transition disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-xs font-medium text-[var(--color-text)] px-2">
              Page {currentPage} of {totalPages || 1}
            </span>
            <button
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              className="px-3 py-1 rounded-lg border border-[var(--color-border)] text-xs font-medium hover:bg-[var(--color-bg)] transition disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden scale-in-center">
            <div className="p-6 border-b border-[var(--color-border)] flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[var(--color-text)]">Invite Candidates</h3>
                <p className="text-xs text-[var(--color-text-secondary)]">Add individuals or bulk upload via CSV</p>
              </div>
              <button onClick={() => setShowInviteModal(false)} className="p-2 rounded-xl hover:bg-[var(--color-bg-tertiary)] transition text-[var(--color-text-secondary)]">
                <HiOutlineX className="w-5 h-5" />
              </button>
            </div>

            <div className="flex p-1 bg-[var(--color-bg-tertiary)] m-6 rounded-xl">
              <button
                onClick={() => setInviteTab("single")}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${inviteTab === "single" ? "bg-[var(--color-bg-secondary)] text-indigo-500 shadow-sm" : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"}`}
              >
                Single Invite
              </button>
              <button
                onClick={() => setInviteTab("bulk")}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition ${inviteTab === "bulk" ? "bg-[var(--color-bg-secondary)] text-indigo-500 shadow-sm" : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"}`}
              >
                Bulk Upload
              </button>
            </div>

            <div className="px-6 pb-8">
              {inviteTab === "single" ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase ml-1">Candidate Name (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. John Doe"
                      value={singleName}
                      onChange={(e) => setSingleName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:ring-2 focus:ring-indigo-500/50 outline-none transition"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase ml-1">Candidate Email</label>
                    <input
                      type="email"
                      placeholder="john@example.com"
                      value={singleEmail}
                      onChange={(e) => setSingleEmail(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm focus:ring-2 focus:ring-indigo-500/50 outline-none transition"
                    />
                  </div>
                  <button
                    onClick={handleSingleInvite}
                    disabled={inviteBusy}
                    className="w-full py-3 mt-4 bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-xl font-bold hover:from-indigo-600 hover:to-violet-700 transition shadow-lg shadow-indigo-500/20 disabled:opacity-50"
                  >
                    {inviteBusy ? "Inviting..." : "Send Invitation"}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-[var(--color-border)] rounded-2xl p-8 flex flex-col items-center gap-3 cursor-pointer hover:border-indigo-500/50 hover:bg-indigo-500/5 transition group"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <HiOutlineUpload className="w-6 h-6 text-indigo-500" />
                    </div>
                    <div className="text-center">
                      <p className="text-sm font-semibold text-[var(--color-text)]">Click to upload CSV</p>
                      <p className="text-xs text-[var(--color-text-secondary)] mt-1">Format: email, name (optional)</p>
                    </div>
                    <input type="file" ref={fileInputRef} onChange={handleFileUpload} accept=".csv" className="hidden" />
                  </div>
                  {bulkCSV && (
                    <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-3 flex items-center justify-between">
                      <span className="text-xs font-medium text-green-600">CSV Loaded Successfully</span>
                      <button onClick={() => setBulkCSV("")} className="text-green-600 hover:text-green-700"><HiOutlineX className="w-4 h-4" /></button>
                    </div>
                  )}
                  <button
                    onClick={handleBulkInvite}
                    disabled={inviteBusy || !bulkCSV}
                    className="w-full py-3 mt-2 bg-gradient-to-r from-indigo-500 to-violet-600 text-white rounded-xl font-bold hover:from-indigo-600 hover:to-violet-700 transition shadow-lg shadow-indigo-500/20 disabled:opacity-50"
                  >
                    {inviteBusy ? "Inviting..." : "Send Bulk Invitations"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <ConfirmModal
        isOpen={!!sessionToDelete}
        onCancel={() => setSessionToDelete(null)}
        onConfirm={handleDeleteSession}
        title="Delete Session"
        message={`Are you sure you want to delete the session for ${sessionToDelete?.candidateEmail}? This action cannot be undone.`}
        confirmLabel="Delete"
        isLoading={confirmBusy}
        variant="danger"
      />

      <ConfirmModal
        isOpen={showBulkDeleteConfirm}
        onCancel={() => setShowBulkDeleteConfirm(false)}
        onConfirm={handleBulkDelete}
        title="Bulk Delete"
        message={`Are you sure you want to delete ${selectedSessions.size} sessions? This will permanently remove all data for these candidates.`}
        confirmLabel="Delete All"
        isLoading={confirmBusy}
        variant="danger"
      />

      <ConfirmModal
        isOpen={showBulkDecisionConfirm}
        onCancel={() => setShowBulkDecisionConfirm(false)}
        onConfirm={handleBulkDecision}
        title="Update Decisions"
        message={`Update ${selectedSessions.size} candidates to '${pendingBulkDecision}'?`}
        confirmLabel="Update"
        isLoading={decisionBusy}
      />
    </div>
  );
}
