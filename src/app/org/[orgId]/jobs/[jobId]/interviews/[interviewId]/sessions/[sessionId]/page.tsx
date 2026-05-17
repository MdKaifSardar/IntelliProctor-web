"use client";

import { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlineArrowLeft,
  HiOutlineClock,
  HiOutlineMail,
  HiOutlineUser,
  HiOutlineVideoCamera,
  HiOutlineMicrophone,
  HiOutlineShieldCheck,
} from "react-icons/hi";
import {
  getSessionReport,
  AnsweredQuestion,
  SessionReport,
  RiskEvent,
} from "@/lib/actions/report/actions";
import { updateCandidateDecisions, bulkAdvanceCandidates } from "@/lib/actions/candidate/actions";
import { scoreSession } from "@/lib/actions/report/score";
import { getJob } from "@/lib/actions/job/actions";
import { RiskScoreBadge } from "@/components/RiskScoreBadge";
import { RiskTimeline } from "@/components/RiskTimeline";
import ConfirmModal from "@/components/ConfirmModal";
import PageHeaderSkeleton from "@/components/ui/Skeleton/PageHeaderSkeleton";
import StatsSkeleton from "@/components/ui/Skeleton/StatsSkeleton";
import TimelineSkeleton from "@/components/ui/Skeleton/TimelineSkeleton";
import QuestionsSkeleton from "@/components/ui/Skeleton/QuestionsSkeleton";

const statusColors: Record<string, string> = {
  INVITED: "bg-yellow-500/10 text-yellow-500",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500",
  SUBMITTED: "bg-green-500/10 text-green-500",
  FLAGGED: "bg-red-500/10 text-red-500",
};

export default function SessionReportPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;
  const interviewId = params.interviewId as string;
  const sessionId = params.sessionId as string;

  const [report, setReport] = useState<SessionReport | null>(null);

  // Loading & Fetching
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  // Pagination & Filtering
  const [eventPage, setEventPage] = useState(1);
  const [eventLimit, setEventLimit] = useState(10);
  const [severityFilter, setSeverityFilter] = useState("ALL");

  // Custom Scoring State
  const [scores, setScores] = useState<Record<string, number>>({});
  const [isScoring, setIsScoring] = useState(false);
  const [decisionBusy, setDecisionBusy] = useState(false);

  // Used to prevent re-initializing scores on page changes
  const [scoresInitialized, setScoresInitialized] = useState(false);
  const [canAdvance, setCanAdvance] = useState(false);

  const [showDecisionConfirm, setShowDecisionConfirm] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<"ADVANCE" | "REJECT" | "OFFER" | "PENDING" | null>(null);
  const [expandedEval, setExpandedEval] = useState<string | null>(null);
  const [openQuestions, setOpenQuestions] = useState<Set<string>>(new Set());

  const toggleQuestion = (id: string) => {
    setOpenQuestions(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDecisionClick = (decision: "ADVANCE" | "REJECT" | "OFFER" | "PENDING") => {
    setPendingDecision(decision);
    setShowDecisionConfirm(true);
  };

  const executeDecision = async () => {
    if (!pendingDecision || !report) return;
    const decision = pendingDecision;
    setDecisionBusy(true);

    let result;
    if (decision === "ADVANCE") {
      result = await bulkAdvanceCandidates(orgId, jobId, interviewId, [sessionId]);
    } else {
      result = await updateCandidateDecisions(orgId, jobId, interviewId, [sessionId], decision);
    }

    if (result.success) {
      if (decision === "ADVANCE" && result.data) {
        const { advanced, skipped, failed } = result.data as any;
        if (advanced > 0) {
          toast.success("Candidate advanced and invited to the next stage!");
          setReport(prev => prev ? { ...prev, hmDecision: decision } : null);
        } else if (skipped > 0) {
          toast.error("Advancement skipped. Ensure the session is submitted/completed.");
        } else if (failed > 0) {
          toast.error("Failed to invite for the next stage. Check stage settings.");
        }
      } else if (result.data) {
        const { updated, skipped } = result.data as any;
        if (updated > 0) {
          toast.success(`Decision successfully updated to ${decision}`);
          setReport(prev => prev ? { ...prev, hmDecision: decision } : null);
        } else if (skipped > 0) {
          toast.error("Decision skipped. Ensure the session is submitted/completed.");
        }
      } else {
        toast.success(`Decision successfully updated to ${decision}`);
        setReport(prev => prev ? { ...prev, hmDecision: decision } : null);
      }
      
      sessionStorage.setItem("candidateListStale", "true");
    } else {
      toast.error(result.error ?? "Failed to update decision");
    }
    
    setDecisionBusy(false);
    setShowDecisionConfirm(false);
    setPendingDecision(null);
  };


  const loadReport = async () => {
    // Only show full page spinner on initial load
    if (!report) setIsInitialLoad(true);
    const res = await getSessionReport(orgId, jobId, interviewId, sessionId);
    if (res.success && res.data) {
      setReport(res.data);

      // Check if advancement is possible
      const jobRes = await getJob(orgId, jobId);
      if (jobRes.success && jobRes.data) {
        const stageIds = jobRes.data.stageIds || [];
        const idx = stageIds.indexOf(interviewId);
        setCanAdvance(idx !== -1 && idx < stageIds.length - 1);
      }
      if (!scoresInitialized) {
        const initialScores: Record<string, number> = {};
        res.data.questions.forEach((q) => {
          if (q.score !== null && q.score !== undefined) {
            initialScores[q.id] = q.score;
          }
        });
        setScores(initialScores);
        setScoresInitialized(true);
      }
    } else {
      toast.error(res.error ?? "Report not found");
      router.back();
    }
    setIsInitialLoad(false);
  };

  useEffect(() => {
    loadReport();
  }, [orgId, jobId, interviewId, sessionId]);

  const handleSeverityChange = (val: string) => {
    setSeverityFilter(val);
    setEventPage(1);
  };

  const {
    paginatedEvents,
    totalFilteredPages,
    totalFilteredEvents,
    validPage,
  } = useMemo(() => {
    if (!report || !report.riskEvents)
      return {
        paginatedEvents: [],
        totalFilteredPages: 1,
        totalFilteredEvents: 0,
        validPage: 1,
      };

    // 1. Filter
    let filtered = report.riskEvents;
    if (severityFilter !== "ALL") {
      filtered = filtered.filter((e) => e.severity === severityFilter);
    }

    // 2. Count
    const count = filtered.length;
    const pages = Math.ceil(count / eventLimit) || 1;

    // 3. Clamp Page (Handles edge case where filter reduces pages below current page)
    const clampedPage = Math.max(1, Math.min(eventPage, pages));

    // 4. Slice
    const startIndex = (clampedPage - 1) * eventLimit;
    const paginated = filtered.slice(startIndex, startIndex + eventLimit);

    return {
      paginatedEvents: paginated,
      totalFilteredPages: pages,
      totalFilteredEvents: count,
      validPage: clampedPage,
    };
  }, [report, severityFilter, eventPage, eventLimit]);

  const formatDuration = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}m ${s}s`;
  };

  if (isInitialLoad || !report) {
    return (
      <div>
        <button
          onClick={() => router.back()}
          className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6"
        >
          <HiOutlineArrowLeft className="w-4 h-4" />
          Back
        </button>

        <PageHeaderSkeleton />
        <StatsSkeleton />
        <TimelineSkeleton />
        <QuestionsSkeleton />
      </div>
    );
  }

  const severityCounts = report.severityCounts ?? {};

  return (
    <div>
      <button
        onClick={() => router.back()}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6"
      >
        <HiOutlineArrowLeft className="w-4 h-4" />
        Back
      </button>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 text-left">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold text-[var(--color-text)] truncate">
            Session Report
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1 truncate">
            {report.interviewTitle} · {report.jobTitle}
          </p>
        </div>
        <span
          className={`px-3 py-1 rounded-full text-xs font-medium ${
            statusColors[report.status] ?? "bg-gray-500/10 text-gray-400"
          }`}
        >
          {report.status}
        </span>
      </div>

      {/* Top Cards (Bento Grid) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {/* Candidate Info */}
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center">
              <HiOutlineUser className="w-5 h-5 text-indigo-500" />
            </div>
            <div>
              <p className="font-semibold text-[var(--color-text)]">
                {report.candidateName}
              </p>
              <p className="text-xs text-[var(--color-text-secondary)] flex items-center gap-1 min-w-0">
                <HiOutlineMail className="w-3 h-3 flex-shrink-0" />
                <span className="truncate">{report.candidateEmail}</span>
              </p>
            </div>
          </div>
          {report.duration !== null && (
            <p className="text-sm text-[var(--color-text-secondary)] flex items-center gap-1">
              <HiOutlineClock className="w-3.5 h-3.5" />
              Duration: {formatDuration(report.duration)}
            </p>
          )}
        </div>

        {/* Risk Score */}
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center justify-center">
          <RiskScoreBadge score={report.riskScore} size="lg" />
        </div>

        {/* Event Summary */}
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
            Event Summary
          </h3>
          <div className="space-y-2">
            {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((sev) => {
              const count = severityCounts[sev] ?? 0;
              if (count === 0) return null;
              const colors: Record<string, string> = {
                CRITICAL: "text-red-500",
                HIGH: "text-orange-500",
                MEDIUM: "text-yellow-500",
                LOW: "text-green-500",
              };
              return (
                <div
                  key={sev}
                  className="flex items-center justify-between text-sm"
                >
                  <span className={`font-medium ${colors[sev]}`}>{sev}</span>
                  <span className="text-[var(--color-text)] font-semibold">
                    {count}
                  </span>
                </div>
              );
            })}
            {report.riskEvents.length === 0 && (
              <p className="text-sm text-[var(--color-text-secondary)]">
                No events
              </p>
            )}
          </div>
        </div>

        {/* Setup Verification Card */}
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5">
          <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3 flex items-center gap-2">
            Setup Audit
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <HiOutlineVideoCamera className="w-4 h-4" /> Camera
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${report.preflight?.camera ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                {report.preflight?.camera ? "PASSED" : "FAILED"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <HiOutlineMicrophone className="w-4 h-4" /> Microphone
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${report.preflight?.microphone ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                {report.preflight?.microphone ? "PASSED" : "FAILED"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                <HiOutlineShieldCheck className="w-4 h-4" /> Calibration
              </span>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${report.preflight?.calibration_completed ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                {report.preflight?.calibration_completed ? "PASSED" : "FAILED"}
              </span>
            </div>
          </div>
        </div>

        {/* Interview Score Card */}
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex flex-col justify-center">
          <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
            Interview Score
          </h3>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-bold text-[var(--color-text)]">
              {report.manualScore !== null
                ? report.manualScore
                : report.maxScore
                  ? Math.round(
                      ((report.verifiedScore || 0) / report.maxScore) * 100,
                    )
                  : "—"}
            </span>
            <span className="text-lg text-[var(--color-text-secondary)] font-medium">
              %
            </span>
          </div>
          {report.manualScore !== null ? (
            <p className="text-[10px] text-green-500 font-medium mt-1 uppercase tracking-tight">
              Verified by Admin
            </p>
          ) : report.isGraded ? (
            <p className="text-[10px] text-blue-500 font-medium mt-1 uppercase tracking-tight">
              Auto-Graded
            </p>
          ) : null}
        </div>

        {/* HM Decision Card */}
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 flex flex-col justify-center shadow-sm">
          <h3 className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
            Final Decision
          </h3>
          {report.hmDecision && report.hmDecision !== "PENDING" ? (
             <div className="flex items-center gap-2 mb-3">
               <span className={`px-2.5 py-1 text-[10px] font-bold rounded-md w-fit whitespace-nowrap border ${
                  report.hmDecision === 'ADVANCE' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                  report.hmDecision === 'REJECT' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                  report.hmDecision === 'OFFER' ? 'bg-purple-500/10 text-purple-500 border-purple-500/20' :
                  'bg-gray-500/10 text-gray-500 border-gray-500/20'
               }`}>{report.hmDecision}</span>
             </div>
          ) : (
             <div className="flex items-center gap-2 mb-3">
               <span className="px-2.5 py-1 text-[10px] font-bold rounded-md w-fit whitespace-nowrap bg-orange-500/10 text-orange-500 border border-orange-500/20 animate-pulse uppercase tracking-wider">ACTION REQUIRED</span>
             </div>
          )}
          <select 
            disabled={decisionBusy}
            value={report.hmDecision ?? "PENDING"} 
            onChange={(e) => handleDecisionClick(e.target.value as any)}
            className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] text-sm rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] disabled:opacity-50 cursor-pointer"
          >
            <option value="PENDING">Pending (Reset)</option>
            <option value="ADVANCE" disabled={!canAdvance && (report.hmDecision !== "ADVANCE")}>
              Advance Phase {!canAdvance && "(Last Stage)"}
            </option>
            <option value="REJECT">Reject Candidate</option>
            <option value="OFFER">Make Offer</option>
          </select>
        </div>
      </div>

      <ConfirmModal
        isOpen={showDecisionConfirm}
        title="Confirm Decision"
        message={`Are you sure you want to set the decision for ${report.candidateName} to ${pendingDecision}?${
          pendingDecision === "ADVANCE"
            ? " The candidate will be invited to the next interview stage immediately."
            : ""
        }`}
        onConfirm={executeDecision}
        onCancel={() => {
          setShowDecisionConfirm(false);
          setPendingDecision(null);
        }}
        confirmLabel="Apply Decision"
        isLoading={decisionBusy}
      />

      {/* Timeline */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-5 gap-4">
          <h2 className="text-lg font-semibold text-[var(--color-text)]">
            Risk Events Timeline ({report.totalRiskEvents})
          </h2>
          <select
            value={severityFilter}
            onChange={(e) => handleSeverityChange(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none transition cursor-pointer"
          >
            <option value="ALL">All Severities</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        <div className="relative">
          <RiskTimeline events={paginatedEvents} />
        </div>        {/* Pagination Controls */}
        {totalFilteredEvents > 0 && (
          <div className="flex flex-col lg:flex-row items-center justify-between mt-6 pt-4 border-t border-[var(--color-border)] gap-6">
            <p className="text-sm text-[var(--color-text-secondary)] text-center lg:text-left">
              Showing{" "}
              <span className="font-semibold text-[var(--color-text)]">
                {totalFilteredEvents === 0
                  ? 0
                  : (validPage - 1) * eventLimit + 1}
              </span>{" "}
              to{" "}
              <span className="font-semibold text-[var(--color-text)]">
                {Math.min(validPage * eventLimit, totalFilteredEvents)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-[var(--color-text)]">
                {totalFilteredEvents}
              </span>{" "}
              events
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-4 w-full lg:w-auto">
              <div className="flex items-center gap-2 justify-center">
                <label className="text-sm text-[var(--color-text-secondary)]">
                  Items:
                </label>
                <select
                  value={eventLimit}
                  onChange={(e) => {
                    setEventLimit(Number(e.target.value));
                    setEventPage(1);
                  }}
                  className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-md px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
              <div className="flex items-center gap-2 justify-center w-full sm:w-auto">
                <button
                  onClick={() => setEventPage((p) => Math.max(1, p - 1))}
                  disabled={validPage <= 1}
                  className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-30 disabled:cursor-not-allowed transition shrink-0"
                >
                  Previous
                </button>
                <p className="text-sm text-[var(--color-text)] font-medium px-2 whitespace-nowrap min-w-[60px] text-center">
                  {validPage} / {totalFilteredPages}
                </p>
                <button
                  onClick={() =>
                    setEventPage((p) => Math.min(totalFilteredPages, p + 1))
                  }
                  disabled={validPage >= totalFilteredPages}
                  className="flex-1 sm:flex-none px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-30 disabled:cursor-not-allowed transition shrink-0"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-6 text-left">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold text-[var(--color-text)] whitespace-nowrap">
              Interview Submission
            </h2>
            <div className="flex flex-wrap gap-2">
              {report.manualScore !== null && (
                <span className="text-[10px] font-medium bg-green-500/10 text-green-500 px-2.5 py-1 rounded-full border border-green-500/20 whitespace-nowrap">
                  Verified: {report.manualScore}%
                </span>
              )}
              {report.isGraded && (
                <span className="text-[10px] font-medium bg-blue-500/10 text-blue-500 px-2.5 py-1 rounded-full border border-blue-500/20 whitespace-nowrap">
                  Auto: {report.verifiedScore ?? 0} / {report.maxScore ?? 0}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={async () => {
              if (isScoring) return;
              setIsScoring(true);

              const res = await scoreSession(
                orgId,
                jobId,
                interviewId,
                sessionId,
                scores,
              );
              if (res.success) {
                toast.success(`Score saved: ${res.data?.interviewScore}%`);
                // Update local state to reflect change immediately
                setReport((prev) =>
                  prev
                    ? {
                        ...prev,
                        manualScore:
                          res.data?.interviewScore ?? prev.manualScore,
                        isGraded: true, // Mark as graded if it wasn't
                      }
                    : null,
                );
              } else {
                toast.error(res.error ?? "Failed to save score");
              }
              setIsScoring(false);
            }}
            disabled={isScoring}
            className="px-4 py-2 bg-[var(--color-primary)] text-white rounded-lg text-sm font-medium hover:bg-opacity-90 transition disabled:opacity-50"
          >
            {isScoring ? "Saving..." : "Save Scores"}
          </button>
        </div>

        {report.questions.length === 0 ? (
          <p className="text-[var(--color-text-secondary)] text-sm">
            No questions were configured for this interview.
          </p>
        ) : (
          <div className="space-y-6">
            {report.questions.map((q, idx) => {
              // --- POLYGLOT-SAFE RENDERING LOGIC ---
              let ansString: string | React.ReactNode = "No answer provided";
              
              if (q.answer) {
                if (Array.isArray(q.answer)) {
                  // Multi-select
                  ansString = q.answer.join(", ");
                } else if (q.type === "CODE") {
                    const ans = q.answer as any;
                    const evaluations = ans?.evaluations || [];
                    const active = ans?.active_work || [];
                    const best = ans?.best_evaluation;
                    const isQuestionOpen = openQuestions.has(q.id);
                  
                    ansString = (
                      <div className="space-y-4">
                        {/* Accordion Toggle Header */}
                        <button 
                          onClick={() => toggleQuestion(q.id)}
                          className={`w-full flex items-center justify-between p-4 sm:p-5 rounded-xl border transition-all ${
                            isQuestionOpen 
                              ? 'bg-[var(--color-primary)]/5 border-[var(--color-primary)] shadow-sm' 
                              : 'bg-[var(--color-bg-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]/30'
                          }`}
                        >
                          <div className="flex items-center gap-4">
                            <div className={`p-2 rounded-lg ${isQuestionOpen ? 'bg-[var(--color-primary)] text-white' : 'bg-black/20 text-[var(--color-text-secondary)]'}`}>
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
                              </svg>
                            </div>
                            <div className="text-left">
                              <span className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-[0.15em] block leading-none mb-2">Coding Report</span>
                              <span className="text-sm font-semibold text-[var(--color-text)]">
                                {evaluations.length} Attempts • {best ? `${best.score}% Best Score` : 'No submissions'}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                             <div className="flex -space-x-2">
                               {Array.from(new Set(evaluations.map((e: any) => e.lang).filter(Boolean))).map((lang: any) => (
                                 <div key={lang} className="w-6 h-6 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] flex items-center justify-center text-[8px] font-bold uppercase text-[var(--color-text-secondary)] shadow-sm">
                                   {String(lang || "").slice(0, 2)}
                                 </div>
                               ))}
                             </div>
                             <svg 
                               className={`w-5 h-5 text-[var(--color-text-secondary)] transition-transform duration-300 ${isQuestionOpen ? 'rotate-180' : ''}`} 
                               fill="none" stroke="currentColor" viewBox="0 0 24 24"
                             >
                               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                             </svg>
                          </div>
                        </button>

                        {/* Accordion Content */}
                        {isQuestionOpen && (
                          <div className="space-y-6 pt-2 animate-in fade-in slide-in-from-top-2 duration-300">
                            {/* 1. Best Submission Highlight */}
                            {best ? (
                              <div className="p-4 rounded-xl bg-green-500/5 border border-green-500/20 shadow-sm">
                                <div className="flex items-center justify-between mb-3">
                                  <div className="flex items-center gap-2">
                                    <span className="p-1.5 rounded bg-green-500 text-white">
                                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" d="M5 13l4 4L19 7"></path></svg>
                                    </span>
                                    <span className="text-xs font-bold text-green-500 uppercase tracking-widest">
                                      Best Submission
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3">
                                     <span className="text-[10px] font-mono text-green-500/60 uppercase">{best.lang}</span>
                                     <span className="text-sm font-bold text-green-500">{best.score}%</span>
                                  </div>
                                </div>
                                <pre className="text-sm font-mono text-[var(--color-text)] bg-black/40 p-4 rounded-xl overflow-x-auto border border-white/5 leading-relaxed shadow-inner">
                                  {best.code || active.find((a: any) => a.lang === (best.lang || "python"))?.code || "Code snapshot not available"}
                                </pre>
                              </div>
                            ) : (
                              <div className="p-4 rounded-xl bg-yellow-500/5 border border-yellow-500/20 text-center">
                                <span className="text-xs text-yellow-500 font-medium">No formal submissions evaluated yet.</span>
                              </div>
                            )}

                            {/* 2. All Scored Evaluations */}
                            {evaluations.length > 0 && (
                              <div className="space-y-3">
                                <h4 className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-widest px-1">
                                  Evaluated Attempts ({evaluations.length})
                                </h4>
                                <div className="flex flex-col gap-3">
                                  {evaluations.map((ev: any) => (
                                    <div 
                                      key={`${ev.lang}-${ev.timestamp}`} 
                                      className={`p-4 rounded-xl border transition-all cursor-pointer ${
                                        expandedEval === `${q.id}-${ev.timestamp}` 
                                          ? 'bg-[var(--color-bg)] border-[var(--color-primary)] shadow-lg scale-[1.01]' 
                                          : 'bg-[var(--color-bg-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]/40 shadow-sm'
                                      }`}
                                      onClick={() => setExpandedEval(expandedEval === `${q.id}-${ev.timestamp}` ? null : `${q.id}-${ev.timestamp}`)}
                                    >
                                      <div className="flex justify-between items-center mb-2">
                                        <div className="flex items-center gap-3">
                                          <span className="text-xs font-mono font-bold text-[var(--color-text)] uppercase tracking-tight">{ev.lang || "Code"}</span>
                                          <span className={`text-sm font-black ${ev.score >= 80 ? 'text-green-500' : 'text-yellow-500'}`}>
                                            {ev.score}%
                                          </span>
                                        </div>
                                        <div className="flex items-center gap-3">
                                           <div className="text-[11px] font-medium text-[var(--color-text-secondary)] opacity-80">
                                             {new Date(ev.timestamp).toLocaleString()}
                                           </div>
                                           <svg 
                                             className={`w-4 h-4 text-[var(--color-text-secondary)] transition-transform duration-300 ${expandedEval === `${q.id}-${ev.timestamp}` ? 'rotate-180' : ''}`} 
                                             fill="none" stroke="currentColor" viewBox="0 0 24 24"
                                           >
                                             <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                                           </svg>
                                        </div>
                                      </div>
                                      
                                      {/* Expanded Details */}
                                      {expandedEval === `${q.id}-${ev.timestamp}` && (
                                        <div className="mt-4 pt-4 border-t border-[var(--color-border)] space-y-5 animate-in fade-in slide-in-from-top-2 duration-300">
                                          {/* Code Snapshot */}
                                          <div>
                                            <div className="flex items-center justify-between mb-2">
                                              <span className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-[0.1em]">Executed Code</span>
                                              {ev.code && <span className="text-[9px] text-[var(--color-primary)] opacity-60 font-mono">Immutable Snapshot</span>}
                                            </div>
                                            <pre className="text-xs font-mono text-[var(--color-text)] bg-black/50 p-3 rounded-lg border border-white/5 overflow-x-auto max-h-60 leading-relaxed">
                                              {ev.code || "Snapshot not available for legacy records"}
                                            </pre>
                                          </div>

                                          {/* Test Results Breakdown */}
                                          {ev.testResults && ev.testResults.length > 0 && (
                                            <div>
                                              <span className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-[0.1em] block mb-2">Test Case Results</span>
                                              <div className="grid grid-cols-1 gap-2">
                                                {ev.testResults.map((tr: any, i: number) => (
                                                  <div key={i} className="flex items-center justify-between text-[11px] sm:text-xs bg-black/30 p-3 sm:p-4 rounded-lg border border-white/5 shadow-inner">
                                                    <span className="text-[var(--color-text-secondary)] font-medium">Test Case #{i + 1}</span>
                                                    <div className="flex items-center gap-2">
                                                      {tr.passed ? (
                                                        <span className="text-green-500 font-bold flex items-center gap-1">
                                                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd"></path></svg>
                                                          PASSED
                                                        </span>
                                                      ) : (
                                                        <span className="text-red-500 font-bold flex items-center gap-1">
                                                          <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd"></path></svg>
                                                          FAILED
                                                        </span>
                                                      )}
                                                    </div>
                                                  </div>
                                                ))}
                                              </div>
                                            </div>
                                          )}

                                          {/* Logs */}
                                          <div>
                                            <span className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-[0.1em] block mb-2">Detailed Logs</span>
                                            <pre className="text-xs font-mono text-[var(--color-text-secondary)] bg-black/30 p-3 rounded-lg whitespace-pre-wrap max-h-40 overflow-y-auto border border-white/5 opacity-80">
                                              {ev.logs || "No logs captured"}
                                            </pre>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* 3. Drafts */}
                            <div className="space-y-3">
                              <h4 className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-widest px-1">
                                Current Drafts ({active.length})
                              </h4>
                              <div className="space-y-3">
                                {active.map((work: any) => (
                                  <div key={`${work.lang}-draft`} className="relative group">
                                     <div className="absolute top-2 right-3 text-[9px] font-mono text-[var(--color-text-secondary)] group-hover:text-[var(--color-text)] transition uppercase bg-black/40 px-2 py-0.5 rounded border border-white/5">
                                       {work.lang}
                                     </div>
                                     <pre className="p-4 rounded-xl bg-black/20 text-xs font-mono text-[var(--color-text-secondary)] overflow-x-auto border border-[var(--color-border)]/50 group-hover:border-[var(--color-primary)]/20 transition-colors leading-relaxed">
                                       {work.code}
                                     </pre>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  } else if (typeof q.answer === "object" && q.answer !== null && !Array.isArray(q.answer)) {
                  // New TEXT answer with AI Feedback
                  const textAns = q.answer as any;
                  ansString = (
                    <div className="space-y-4 w-full">
                      <div className="bg-[var(--color-bg)] rounded-lg p-3 border border-[var(--color-border)]/50">
                        <span className="text-[10px] text-[var(--color-text-secondary)] uppercase font-bold tracking-wider block mb-2">Candidate's Text</span>
                        <pre className="text-sm text-[var(--color-text)] whitespace-pre-wrap font-mono">{textAns.text || "No text provided"}</pre>
                      </div>
                      {textAns.ai_feedback && (
                        <div className="p-3 rounded-lg bg-blue-500/5 border border-blue-500/20 shadow-sm mt-3">
                          <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest block mb-2 flex items-center gap-1.5">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                            AI Evaluation
                          </span>
                          <p className="text-sm text-[var(--color-text)] leading-relaxed">{textAns.ai_feedback}</p>
                        </div>
                      )}
                    </div>
                  );
                } else {
                  // Simple String (Legacy MCQ/Text)
                  ansString = String(q.answer);
                }
              }

              let autoVerify = null;
              if (scores[q.id] === undefined) {
                autoVerify = (
                  <span className="text-xs font-semibold text-yellow-500 bg-yellow-500/10 px-2 py-0.5 rounded-full ml-3">
                    Pending Scoring
                  </span>
                );
              }

              return (
                <div
                  key={q.id}
                  className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]"
                >
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-4">
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-semibold text-[var(--color-text-secondary)] tracking-wider uppercase">
                        Q{idx + 1} • {q.type} • {q.points ?? 10}pt
                      </span>
                      <h3 className="text-sm font-medium text-[var(--color-text)] mt-1 break-words">
                        {q.text} {autoVerify}
                      </h3>
                    </div>

                    {/* Scoring Input */}
                    <div className="flex items-center gap-2">
                      <span className="text-sm text-[var(--color-text-secondary)]">
                        Score:
                      </span>
                      <input
                        type="number"
                        min="0"
                        max={q.points ?? 10}
                        value={scores[q.id] ?? ""}
                        onChange={(e) => {
                          const valStr = e.target.value.trim();
                          if (valStr === "") {
                            setScores((s) => {
                              const newScores = { ...s };
                              delete newScores[q.id];
                              return newScores;
                            });
                            return;
                          }

                          let val = parseInt(valStr);
                          if (isNaN(val)) return;

                          // Clamp between 0 and max points locally for good UX
                          const maxPts = q.points ?? 10;
                          val = Math.max(0, Math.min(maxPts, val));

                          setScores((s) => ({
                            ...s,
                            [q.id]: val,
                          }));
                        }}
                        className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-md px-2 py-1 w-16 text-center text-sm text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)]"
                        placeholder={`/${q.points ?? 10}`}
                      />
                    </div>
                  </div>

                  <div className="mt-4 p-3 rounded-xl bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]">
                    <span className="text-[10px] text-[var(--color-text-secondary)] uppercase block mb-3 font-bold tracking-wider px-1">
                      Candidate Data
                    </span>
                    <div className="relative w-full">
                      {typeof ansString === "string" ? (
                        <pre className="text-sm text-[var(--color-text)] whitespace-pre-wrap font-mono overflow-x-auto bg-[var(--color-bg)] p-3 rounded-lg border border-[var(--color-border)]/50">
                          {ansString}
                        </pre>
                      ) : (
                        ansString
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
