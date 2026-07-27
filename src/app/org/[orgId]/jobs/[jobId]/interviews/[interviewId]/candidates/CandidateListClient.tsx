"use client";

import { useState, useRef, useEffect, useTransition } from "react";
import { useParams, useRouter, useSearchParams, usePathname } from "next/navigation";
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
  HiOutlineLink,
  HiOutlineExternalLink,
  HiSelector,
  HiSortAscending,
  HiSortDescending,
  HiChevronDown,
  HiOutlineExclamationCircle,
} from "react-icons/hi";
import {
  inviteCandidate,
  bulkInviteCandidates,
  updateCandidateDecisions,
  bulkAdvanceCandidates,
  notifyCandidates,
  revalidateSessions,
} from "@/lib/actions/candidate/actions";
import { deleteSession, bulkDeleteSessions } from "@/lib/actions/interview/actions";
import { parseCandidateCSV } from "@/lib/utils/csv";
import ConfirmModal from "@/components/ConfirmModal";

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

interface CandidateListClientProps {
  orgId: string;
  jobId: string;
  interviewId: string;
  initialSessions: SessionItem[];
  totalCount: number;
  totalPages: number;
  currentPage: number;
  limit: number;
  isAdmin: boolean;
  canInvite: boolean;
  canAdvance: boolean;
  fetchError?: string;
  deliveryMethod?: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB";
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

export default function CandidateListClient({
  orgId,
  jobId,
  interviewId,
  initialSessions,
  totalCount,
  totalPages,
  currentPage,
  limit,
  isAdmin,
  canInvite,
  canAdvance,
  fetchError,
  deliveryMethod = "DESKTOP",
}: CandidateListClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  // Reset manual refresh flag when transition ends
  useEffect(() => {
    if (!isPending) {
      setIsManualRefresh(false);
      setIsResetting(false);
    }
  }, [isPending]);

  // Stale Data Cache Buster
  useEffect(() => {
    if (sessionStorage.getItem("candidateListStale") === "true") {
      sessionStorage.removeItem("candidateListStale");
      startTransition(() => {
        router.refresh();
      });
    }
  }, [router]);

  // Handle Fetch Errors via Toast
  useEffect(() => {
    if (fetchError) {
      toast.error(fetchError, { id: "fetch-error" });
    }
  }, [fetchError]);

  // Local UI State
  const [localSearch, setLocalSearch] = useState(searchParams.get("q") || "");
  const [selectedSessions, setSelectedSessions] = useState<Set<string>>(new Set());
  const [isManualRefresh, setIsManualRefresh] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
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
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [decisionBusy, setDecisionBusy] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [showBulkDecisionConfirm, setShowBulkDecisionConfirm] = useState(false);
  const [pendingBulkDecision, setPendingBulkDecision] = useState<
    "ADVANCE" | "REJECT" | "OFFER" | "PENDING" | null
  >(null);

  // URL State Helpers
  const updateQuery = (updates: Record<string, string | number | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null) params.delete(key);
      else params.set(key, String(value));
    });
    
    // Use startTransition to keep UI responsive while streaming
    startTransition(() => {
      router.push(`?${params.toString()}`);
    });
  };

  // Sync local search with URL when navigating back/forward
  useEffect(() => {
    setLocalSearch(searchParams.get("q") || "");
  }, [searchParams]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const currentQuery = searchParams.get("q") || "";
    const newQuery = localSearch.trim();

    // COST SAVING: If the query hasn't changed, or if both are empty, do nothing.
    if (newQuery === currentQuery) return;
    if (!newQuery && !currentQuery) return;

    updateQuery({ q: newQuery || null, page: 1 });
  };

  const handleClearSearch = () => {
    setLocalSearch("");
    updateQuery({ q: null, page: 1 });
  };

  const handleStatusFilterChange = (val: string) => {
    updateQuery({ status: val === "ALL" ? null : val, page: 1 });
  };

  const handleSortChange = (combinedValue: string) => {
    const [field, dir] = combinedValue.split(":");
    updateQuery({ sort: field, dir, page: 1 });
  };

  const handlePageChange = (val: number) => {
    updateQuery({ page: val });
  };

  const handleRefresh = async () => {
    setIsManualRefresh(true);
    await revalidateSessions(interviewId);
    startTransition(() => {
      router.refresh();
    });
  };

  const handleResetTable = () => {
    setIsResetting(true);
    setLocalSearch("");
    startTransition(() => {
      router.push(pathname);
    });
  };

  const handleLimitChange = (newLimit: number) => {
    updateQuery({ limit: newLimit, page: 1 });
  };

  const hasActiveFilters = searchParams.toString().length > 0;

  // Actions
  const handleCopyCode = (id: string, code: string) => {
    const isWeb = deliveryMethod === "WEB" || deliveryMethod === "AI_INTERVIEW_WEB";
    const textToCopy = isWeb
      ? `${window.location.origin}/candidate/join?code=${code}`
      : code;
      
    navigator.clipboard.writeText(textToCopy);
    setCopiedId(id);
    toast.success(isWeb ? "Magic Link copied" : "Code copied", { id: "copy-code" });
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDeleteSession = async () => {
    if (!sessionToDelete) return;
    setConfirmBusy(true);
    const res = await deleteSession(orgId, jobId, interviewId, sessionToDelete.id);
    if (res.success) {
      toast.success("Session deleted");
      setSessionToDelete(null);
      startTransition(() => {
        router.refresh();
      });
    } else {
      toast.error(res.error ?? "Failed to delete session");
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
      startTransition(() => {
        router.refresh();
      });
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
      startTransition(() => {
        router.refresh();
      });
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
    if (invalid.length > 0) {
      toast.error(`${invalid.length} invalid email(s) skipped`);
    }
    setInviteBusy(true);
    const result = await bulkInviteCandidates(orgId, jobId, interviewId, valid);
    if (result.success && result.data) {
      const { invited, skipped, errors } = result.data;
      toast.success(`Invited ${invited} candidate${invited !== 1 ? "s" : ""}` + (skipped.length > 0 ? `, ${skipped.length} already invited` : ""));
      
      if (errors && errors.length > 0) {
        toast.error(`${errors.length} batch(es) failed. Some candidates may not have been invited.`, { duration: 5000 });
      }

      if (invited > 0) {
        setBulkCSV("");
        setShowInviteModal(false);
        startTransition(() => {
          router.refresh();
        });
      }
    } else {
      toast.error(result.error ?? "Bulk invite failed");
    }
    setInviteBusy(false);
  };

  const handleBulkDecision = (
    decision: "ADVANCE" | "REJECT" | "OFFER" | "PENDING",
  ) => {
    if (selectedSessions.size === 0) return;
    setPendingBulkDecision(decision);
    setShowBulkDecisionConfirm(true);
  };

  const executeBulkDecision = async () => {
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
      let madeChanges = false;

      if (decision === "ADVANCE" && result.data) {
        const { advanced, skipped, failed, errors } = result.data as any;
        toast.success(`Advanced ${advanced} candidate${advanced !== 1 ? "s" : ""}.${skipped > 0 ? ` (${skipped} skipped)` : ""}${failed > 0 ? ` (${failed} failed — next stage closed)` : ""}`);
        if (advanced > 0) madeChanges = true;
        
        if (errors && errors.length > 0) {
          toast.error(`${errors.length} batch(es) failed to process.`, { duration: 5000 });
        }
      } else if (result.data) {
        const { updated, skipped, errors } = result.data as any;
        if (updated > 0) {
          toast.success(`Updated ${updated} candidate${updated !== 1 ? "s" : ""} to ${decision}${skipped > 0 ? ` (${skipped} skipped, incomplete)` : ""}`);
          madeChanges = true;
        } else if (skipped > 0) {
          toast.error(`Skipped ${skipped} candidate(s). Only COMPLETED sessions can be updated.`);
        }
        
        if (errors && errors.length > 0) {
          toast.error(`${errors.length} batch(es) failed to process.`, { duration: 5000 });
        }
      } else {
        toast.success(`Updated candidates to ${decision}`);
        madeChanges = true;
      }

      if (madeChanges) {
        setSelectedSessions(new Set());
        startTransition(() => {
          router.refresh();
        });
      }
    } else {
      toast.error(result.error ?? "Failed to update decisions");
    }
    setDecisionBusy(false);
    setShowBulkDecisionConfirm(false);
    setPendingBulkDecision(null);
  };

  const handleNotifyCandidates = async () => {
    if (selectedSessions.size === 0) return;
    setNotifyBusy(true);
    const result = await notifyCandidates(orgId, jobId, interviewId, Array.from(selectedSessions));
    if (result.success && result.data) {
      const { notified, skipped } = result.data;
      if (notified > 0) {
        toast.success(`Notified ${notified} candidate${notified !== 1 ? "s" : ""} of their current decision.${skipped > 0 ? ` (${skipped} skipped — no account or pending)` : ""}`);
      } else {
        toast(`No candidates were notified. Make sure selected candidates have a non-pending decision and a registered account.`, { icon: "ℹ️" });
      }
      setSelectedSessions(new Set());
    } else {
      toast.error(result.error ?? "Failed to notify candidates");
    }
    setNotifyBusy(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBulkCSV(reader.result as string);
    };
    reader.readAsText(file);
  };

  const getRiskColor = (score: number | null) => {
    if (score === null) return "text-[var(--color-text-secondary)]";
    if (score >= 70) return "text-red-500";
    if (score >= 40) return "text-yellow-500";
    return "text-green-500";
  };

  const toggleSelection = (id: string) => {
    const newSet = new Set(selectedSessions);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedSessions(newSet);
  };

  const toggleAllSelection = () => {
    if (selectedSessions.size === initialSessions.length && initialSessions.length > 0) {
      setSelectedSessions(new Set());
    } else {
      setSelectedSessions(new Set(initialSessions.map((s) => s.id)));
    }
  };

  const AVAILABLE_FORBIDDEN_OBJECTS = [
    "cell phone",
    "book",
    "headphone",
    "headset",
    "tablet",
    "laptop",
    "smart watch",
  ];

  const searchQuery = searchParams.get("q") || "";
  const statusFilter = searchParams.get("status") || "ALL";
  const sortField = searchParams.get("sort") || "createdAt";
  const sortDirection = (searchParams.get("dir") as "asc" | "desc") || "desc";

  return (
    <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-5 gap-4">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-[var(--color-text)]">
            Candidates ({totalCount})
          </h2>
          <button
            onClick={handleRefresh}
            className="p-1 rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] transition border border-transparent hover:border-[var(--color-border)]"
            title="Refresh Live Data"
          >
            <HiOutlineRefresh className={`w-4 h-4 ${isPending ? "animate-spin" : ""}`} />
          </button>

          {hasActiveFilters && (
            <button
              onClick={handleResetTable}
              disabled={isPending}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-danger)] bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl transition-all hover:border-[var(--color-danger)]/30 hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed group"
              title="Clear all filters and sorting"
            >
              <HiOutlineX className={`w-3.5 h-3.5 transition-transform duration-500 ${isResetting && isPending ? "animate-spin" : "group-hover:rotate-90"}`} />
              <span>Reset</span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <form 
            onSubmit={handleSearchSubmit}
            className="relative flex-1 sm:w-64 group"
          >
            <input
              type="text"
              placeholder="Search name, email, code..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-3 pr-10 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none w-full transition"
            />
            {localSearch && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-8 top-1/2 -translate-y-1/2 p-1 text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition"
              >
                <HiOutlineX className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] transition"
              title="Search"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </form>

          <div className="relative w-full sm:w-auto">
            <select
              value={`${sortField}:${sortDirection}`}
              onChange={(e) => handleSortChange(e.target.value)}
              className="appearance-none pl-3 pr-9 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)]/50 focus:outline-none w-full sm:w-auto transition cursor-pointer hover:bg-[var(--color-bg-tertiary)]"
            >
              <option value="createdAt:desc">Newest First</option>
              <option value="createdAt:asc">Oldest First</option>
              <option value="candidateName:asc">Name (A-Z)</option>
              <option value="candidateName:desc">Name (Z-A)</option>
              <option value="verifiedScore:desc">Score (Highest)</option>
              <option value="verifiedScore:asc">Score (Lowest)</option>
              <option value="riskScore:desc">Risk (Highest)</option>
              <option value="riskScore:asc">Risk (Lowest)</option>
            </select>
            <HiChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)] pointer-events-none" />
          </div>

          <div className="relative w-full sm:w-auto">
            <select
              value={statusFilter}
              onChange={(e) => handleStatusFilterChange(e.target.value)}
              className="appearance-none pl-3 pr-9 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)]/50 focus:outline-none w-full sm:w-auto transition cursor-pointer hover:bg-[var(--color-bg-tertiary)]"
            >
              <option value="ALL">All Statuses</option>
              <option value="INVITED">Invited</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>
            <HiChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)] pointer-events-none" />
          </div>
          {canInvite && (
            <button
              onClick={() => setShowInviteModal(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 transition w-full sm:w-auto whitespace-nowrap"
            >
              <HiOutlinePlus className="w-4 h-4" />
              Invite
            </button>
          )}
        </div>
      </div>

      {(initialSessions.length === 0 || fetchError) && !isPending ? (
        <div className="text-center py-16 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl">
          {fetchError ? (
            <HiOutlineExclamationCircle className="w-12 h-12 text-red-500 mx-auto mb-4 opacity-80" />
          ) : (
            <HiOutlineUsers className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-4 opacity-20" />
          )}
          
          <h3 className="text-lg font-semibold text-[var(--color-text)] mb-2">
            {fetchError ? "Failed to load candidates" : "No candidates found"}
          </h3>
          <p className="text-[var(--color-text-secondary)] mb-6 max-w-xs mx-auto">
            {fetchError 
              ? "We encountered an error while fetching the candidate list. This might be due to a network issue or missing configuration."
              : "No candidates match your current search or filters. Try adjusting your criteria."}
          </p>

          <div className="flex items-center justify-center gap-3">
            <button
              onClick={handleRefresh}
              className="flex items-center gap-2 px-4 py-2 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] transition"
            >
              <HiOutlineRefresh className="w-4 h-4" />
              Retry
            </button>
            {hasActiveFilters && (
              <button
                onClick={handleResetTable}
                className="flex items-center gap-2 px-4 py-2 bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 rounded-xl text-sm font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 transition"
              >
                <HiOutlineX className="w-4 h-4" />
                Clear All Filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl overflow-hidden relative flex flex-col ${initialSessions.length > 0 ? "min-h-[400px]" : "min-h-fit"}`}>
          {/* Subtle Top Progress Bar for Sort/Search/Page */}
          {isPending && !isManualRefresh && (
            <div className="absolute top-0 left-0 right-0 z-20 h-[2px] overflow-hidden bg-[var(--color-bg-secondary)]">
              <div className="h-full w-full bg-[var(--color-primary)] animate-progress-indeterminate origin-left" />
            </div>
          )}

          {/* ── "Hard" Loading Overlay (Only for Manual Refresh) ── */}
          {isPending && isManualRefresh && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[var(--color-bg)]/50 backdrop-blur-[2px] rounded-2xl transition-all animate-in fade-in duration-200">
              <div className="flex flex-col items-center gap-3 p-5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl shadow-2xl scale-95 animate-in zoom-in-95 duration-200">
                <div className="w-8 h-8 border-2 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin" />
                <div className="flex flex-col items-center">
                  <p className="text-sm font-semibold text-[var(--color-text)]">
                    Refreshing Data
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    Syncing with Firestore...
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ── Table Area ── */}
          <div className="overflow-x-auto flex-1 min-h-[200px]">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr className="border-b border-[var(--color-border)]">
                  <th className="w-12 px-4 py-3 text-left">
                    <input
                      type="checkbox"
                      className="rounded border-[var(--color-border)] text-[var(--color-primary)] focus:ring-[var(--color-primary)] cursor-pointer"
                      checked={initialSessions.length > 0 && selectedSessions.size === initialSessions.length}
                      onChange={toggleAllSelection}
                    />
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                    Candidate
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">Status</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">Join Code</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">Invite Sent</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">Score</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase text-center">Risk Score</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase text-center">Decision</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {initialSessions.map((s) => (
                  <tr key={s.id} className={`transition ${selectedSessions.has(s.id) ? "bg-[var(--color-primary)]/5" : "hover:bg-[var(--color-bg-tertiary)]"}`}>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        className="rounded border-[var(--color-border)] text-[var(--color-primary)] focus:ring-[var(--color-primary)] cursor-pointer"
                        checked={selectedSessions.has(s.id)}
                        onChange={() => toggleSelection(s.id)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[var(--color-text)]">{s.candidateName}</p>
                      <p className="text-sm text-[var(--color-text-secondary)]">{s.candidateEmail}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${statusColors[s.status] ?? "bg-gray-500/10 text-gray-400"}`}>
                        {s.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {s.joinCode ? (
                        <div className="flex items-center gap-1.5 w-fit">
                          <a
                            href={`/candidate/join?code=${s.joinCode}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 bg-[var(--color-bg-tertiary)] rounded-lg border border-[var(--color-border)] transition group/link ${
                              deliveryMethod === "WEB" || deliveryMethod === "AI_INTERVIEW_WEB"
                                ? "hover:border-indigo-500/50 hover:bg-indigo-500/10 text-indigo-400" 
                                : "hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-primary)]/10 text-[var(--color-text)]"
                            }`}
                            title="Click to open Magic Link in new tab"
                          >
                            <HiOutlineExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70 group-hover/link:opacity-100" />
                            <code className="text-sm font-mono font-bold tracking-wider">{s.joinCode}</code>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(s.id, s.joinCode!)}
                            className="p-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg)] transition shrink-0"
                            title={deliveryMethod === "WEB" || deliveryMethod === "AI_INTERVIEW_WEB" ? "Copy Magic Link" : "Copy Join Code"}
                          >
                            {copiedId === s.id ? (
                              <HiOutlineCheck className="w-4 h-4 text-green-500" />
                            ) : (
                              <HiOutlineClipboardCopy className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <span className="text-sm text-[var(--color-text-secondary)]">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-[var(--color-text-secondary)] whitespace-nowrap">
                      {s.createdAt ? new Date(s.createdAt).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {s.status === "COMPLETED" || s.status === "FLAGGED" ? (
                        <div className="flex flex-col gap-0.5 whitespace-nowrap">
                          <span className="font-semibold text-[var(--color-text)] text-sm">{s.manualScore !== null ? s.manualScore : (s.verifiedScore ?? 0)} / {s.maxScore ?? 0}</span>
                          {s.manualScore !== null && <span className="text-[10px] text-[var(--color-primary)] font-medium uppercase tracking-wider">Manual</span>}
                        </div>
                      ) : <span className="text-sm text-[var(--color-text-secondary)]">—</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`font-semibold ${getRiskColor(s.riskScore)}`}>{s.riskScore !== null ? `${s.riskScore}%` : "—"}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap ${hmDecisionColors[s.hmDecision ?? "PENDING"]}`}>
                        {s.hmDecision ?? "PENDING"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {(s.status === "COMPLETED" || s.status === "FLAGGED") && (
                          <button
                            onClick={() => router.push(`/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${s.id}`)}
                            className="text-sm text-[var(--color-primary)] hover:underline font-medium whitespace-nowrap"
                          >
                            View Report
                          </button>
                        )}
                        {isAdmin && (
                          <button onClick={() => setSessionToDelete(s)} className="p-1 text-red-500 hover:bg-red-500/10 rounded-lg transition" title="Delete Session">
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

          {/* --- Pagination --- */}
          {totalCount > 0 && (
            <div className="p-4 border-t border-[var(--color-border)] flex flex-wrap items-center justify-between gap-4 bg-[var(--color-bg-tertiary)]/30">
              <div className="flex items-center gap-4">
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Showing <span className="text-[var(--color-text)] font-medium">{Math.min(totalCount, (currentPage - 1) * 10 + 1)}</span> to{" "}
                  <span className="text-[var(--color-text)] font-medium">{Math.min(totalCount, currentPage * 10)}</span> of{" "}
                  <span className="text-[var(--color-text)] font-medium">{totalCount}</span> candidates
                </p>
                
                <div className="flex items-center gap-2 ml-4">
                  <span className="text-xs text-[var(--color-text-secondary)]">Rows per page:</span>
                  <div className="relative">
                    <select 
                      value={limit} 
                      onChange={(e) => handleLimitChange(Number(e.target.value))}
                      disabled={isPending}
                      className="appearance-none bg-[var(--color-bg)] border border-[var(--color-border)] rounded-lg pl-2 pr-7 py-1 text-xs text-[var(--color-text)] outline-none cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition-all focus:ring-1 focus:ring-[var(--color-primary)]"
                    >
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                      <option value={100}>100</option>
                    </select>
                    <HiChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-secondary)] pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1 || isPending}
                  className="px-4 py-2 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  Previous
                </button>
                <span className="text-sm font-medium text-[var(--color-text)] px-3 py-1 bg-[var(--color-bg-tertiary)] rounded-lg border border-[var(--color-border)]">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages || isPending}
                  className="px-4 py-2 text-sm font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold text-[var(--color-text)]">Invite Candidates</h3>
              <button onClick={() => setShowInviteModal(false)} className="p-1 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition">
                <HiOutlineX className="w-5 h-5" />
              </button>
            </div>
            <div className="flex gap-1 bg-[var(--color-bg)] rounded-xl p-1 mb-5">
              <button onClick={() => setInviteTab("single")} className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${inviteTab === "single" ? "bg-[var(--color-bg-secondary)] text-[var(--color-text)] shadow-sm" : "text-[var(--color-text-secondary)]"}`}>Single Invite</button>
              <button onClick={() => setInviteTab("bulk")} className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${inviteTab === "bulk" ? "bg-[var(--color-bg-secondary)] text-[var(--color-text)] shadow-sm" : "text-[var(--color-text-secondary)]"}`}>Bulk / CSV</button>
            </div>
            {inviteTab === "single" ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">Email Address *</label>
                  <input type="email" value={singleEmail} onChange={(e) => setSingleEmail(e.target.value)} placeholder="candidate@example.com" className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">Name (optional)</label>
                  <input type="text" value={singleName} onChange={(e) => setSingleName(e.target.value)} placeholder="John Doe" className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition" />
                </div>
                <button onClick={handleSingleInvite} disabled={inviteBusy} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 transition">{inviteBusy ? "Inviting…" : "Send Invite"}</button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">Paste emails or upload CSV</label>
                  <textarea value={bulkCSV} onChange={(e) => setBulkCSV(e.target.value)} placeholder={`one@example.com\ntwo@example.com\nor comma-separated`} rows={5} className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition resize-none font-mono text-sm" />
                </div>
                <button onClick={() => fileInputRef.current?.click()} className="w-full py-2.5 rounded-xl border border-dashed border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] transition flex items-center justify-center gap-2 text-sm">
                  <HiOutlineUpload className="w-4 h-4" /> Upload CSV File
                </button>
                <input ref={fileInputRef} type="file" accept=".csv,.txt" onChange={handleFileUpload} className="hidden" />
                {bulkCSV && <p className="text-xs text-[var(--color-text-secondary)]">{parseCandidateCSV(bulkCSV).valid.length} valid email(s) found</p>}
                <button onClick={handleBulkInvite} disabled={inviteBusy || !bulkCSV.trim()} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 transition">{inviteBusy ? "Inviting…" : "Invite All"}</button>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal isOpen={sessionToDelete !== null} title="Delete Candidate session?" message={`This will permanently delete the session for ${sessionToDelete?.candidateName} (${sessionToDelete?.candidateEmail}). Their interview code will be deactivated, and all telemetry will be lost.`} confirmLabel="Delete Session" variant="danger" isLoading={confirmBusy} onConfirm={handleDeleteSession} onCancel={() => !confirmBusy && setSessionToDelete(null)} />
      <ConfirmModal isOpen={showBulkDeleteConfirm} title={`Bulk Delete ${selectedSessions.size} Sessions?`} message={`Are you absolutely sure you want to permanently delete ${selectedSessions.size} selected session(s)?`} confirmLabel="Yes, Delete All Selected" variant="danger" isLoading={confirmBusy} onConfirm={handleBulkDelete} onCancel={() => !confirmBusy && setShowBulkDeleteConfirm(false)} />
      <ConfirmModal isOpen={showBulkDecisionConfirm} title={`Bulk Action: ${pendingBulkDecision}?`} message={`You are about to change the status of ${selectedSessions.size} selected candidate(s) to "${pendingBulkDecision}".`} confirmLabel={`Yes, ${pendingBulkDecision || "Confirm"}`} variant={pendingBulkDecision === "REJECT" ? "danger" : "warning"} isLoading={decisionBusy} onConfirm={executeBulkDecision} onCancel={() => !decisionBusy && setShowBulkDecisionConfirm(false)} />

      {/* Sticky Bulk Action Bar */}
      {selectedSessions.size > 0 && (
        <div className="fixed bottom-0 md:bottom-6 left-0 md:left-1/2 md:-translate-x-1/2 w-full md:w-[calc(100%-2rem)] md:max-w-fit bg-[var(--color-bg-secondary)] border-t md:border border-[var(--color-border)] shadow-2xl rounded-t-3xl md:rounded-2xl px-4 md:px-6 py-4 md:py-4 flex flex-col md:flex-row items-center justify-center gap-4 md:gap-6 z-50 animate-in slide-in-from-bottom-5">
          <div className="flex items-center justify-between w-full md:w-auto gap-4">
            <div className="flex items-center gap-2 shrink-0">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[var(--color-primary)] text-white text-xs font-bold shrink-0">{selectedSessions.size}</span>
              <span className="text-sm font-medium text-[var(--color-text)] whitespace-nowrap">{selectedSessions.size === 1 ? "Candidate" : "Candidates"} Selected</span>
            </div>
            <div className="flex md:hidden items-center gap-2">
              <button onClick={handleNotifyCandidates} disabled={notifyBusy || decisionBusy} className="p-2 rounded-xl text-blue-400 bg-blue-500/10 border border-blue-500/20 disabled:opacity-50 transition" title="Notify"><HiOutlineUpload className="w-5 h-5 rotate-180" /></button>
              {isAdmin && <button onClick={() => setShowBulkDeleteConfirm(true)} className="p-2 text-red-500 bg-red-500/10 border border-red-500/20 rounded-xl transition hover:bg-red-500/20" title="Bulk Delete"><HiOutlineTrash className="w-5 h-5" /></button>}
              <button onClick={() => setSelectedSessions(new Set())} className="p-2 text-[var(--color-text-secondary)] bg-[var(--color-bg-tertiary)] rounded-xl transition" title="Clear"><HiOutlineX className="w-5 h-5" /></button>
            </div>
          </div>
          <div className="hidden md:block h-6 w-px bg-[var(--color-border)] shrink-0" />
          <div className="grid grid-cols-2 sm:grid-cols-4 md:flex items-center gap-2 sm:gap-3 w-full md:w-auto">
            <button onClick={() => handleBulkDecision("REJECT")} disabled={decisionBusy || notifyBusy} className="px-4 py-2 rounded-xl text-sm font-semibold text-red-500 bg-red-500/10 hover:bg-red-500/20 transition disabled:opacity-50 w-full md:w-auto">Reject</button>
            <button onClick={() => handleBulkDecision("PENDING")} disabled={decisionBusy || notifyBusy} className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-500 bg-gray-500/10 hover:bg-gray-500/20 transition disabled:opacity-50 w-full md:w-auto">Pending</button>
            {canAdvance && <button onClick={() => handleBulkDecision("ADVANCE")} disabled={decisionBusy || notifyBusy} className="px-4 py-2 rounded-xl text-sm font-semibold text-green-500 bg-green-500/10 hover:bg-green-500/20 transition disabled:opacity-50 w-full md:w-auto">Advance</button>}
            <button onClick={() => handleBulkDecision("OFFER")} disabled={decisionBusy || notifyBusy} className="px-4 py-2 rounded-xl text-sm font-semibold text-purple-500 bg-purple-500/10 hover:bg-purple-500/20 transition disabled:opacity-50 w-full md:w-auto">Offer</button>
          </div>
          <div className="hidden md:block h-6 w-px bg-[var(--color-border)] shrink-0" />
          <button onClick={handleNotifyCandidates} disabled={notifyBusy || decisionBusy} className="hidden md:flex px-4 py-2 rounded-xl text-sm font-semibold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 transition disabled:opacity-50 whitespace-nowrap shrink-0" title="Notify Candidates">{notifyBusy ? "Notifying…" : "📩 Notify Candidates"}</button>
          {isAdmin && <button onClick={() => setShowBulkDeleteConfirm(true)} className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-red-500 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition shrink-0" title="Bulk Delete"><HiOutlineTrash className="w-5 h-5" /> Bulk Delete</button>}
          <button onClick={() => setSelectedSessions(new Set())} className="hidden md:flex p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] rounded-lg transition shrink-0" title="Clear selection"><HiOutlineX className="w-5 h-5" /></button>
        </div>
      )}
    </div>
  );
}
