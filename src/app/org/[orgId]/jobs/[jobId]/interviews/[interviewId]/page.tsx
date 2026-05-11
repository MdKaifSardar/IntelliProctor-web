// This component handles the detailed view and management of a specific interview.
"use client";

import { useEffect, useState, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlineArrowLeft,
  HiOutlineUsers,
  HiOutlineCog,
  HiOutlineCalendar,
  HiOutlineShieldCheck,
  HiOutlineEye,
  HiOutlineVolumeUp,
  HiOutlineClock,
  HiOutlineDeviceMobile,
  HiOutlinePlus,
  HiOutlineUpload,
  HiOutlineX,
  HiOutlineDocumentText,
  HiOutlineExclamationCircle,
  HiOutlineRefresh,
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
  getInterview,
  updateInterviewStatus,
  updateInterview,
  deleteInterview,
  deleteSession,
  bulkDeleteSessions,
} from "@/lib/actions/interview/actions";
import { getJob } from "@/lib/actions/job/actions";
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
import PageHeaderSkeleton from "@/components/ui/Skeleton/PageHeaderSkeleton";
import StatsSkeleton from "@/components/ui/Skeleton/StatsSkeleton";
import TableSkeleton from "@/components/ui/Skeleton/TableSkeleton";

interface InterviewDetail {
  id: string;
  title: string;
  status: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  candidateCount: number;
  config: {
    active_modules: string[];
    detect_multiple_faces: boolean;
    forbidden_objects: string[];
    confidence_threshold: number;
    audio_enabled: boolean;
    noise_sensitivity: number;
    gaze_sensitivity: number;
    face_absence_timeout: number;
    alert_cooldown: number;
    risk_weights: {
      multiple_faces: number;
      no_face: number;
      gaze: number;
      audio: number;
    };
    time_limit_minutes: number;
    shuffle_options: boolean;
    blueprint?: { groupId: string; count: number }[];
  };
  bufferMinutes: number;
}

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

export default function InterviewDetailPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;
  const interviewId = params.interviewId as string;
  const currentRole = useAppSelector((s) => s.organization.currentRole);

  const [interview, setInterview] = useState<InterviewDetail | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);

  // Loading States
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

  // SWR State
  const [isRevalidating, setIsRevalidating] = useState(false);
  const queryCache = useRef<Record<string, any>>({});
  const activeFetchKey = useRef<string>("");
  const [job, setJob] = useState<any>(null);
  const [canAdvance, setCanAdvance] = useState(false);

  // Invite states
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteTab, setInviteTab] = useState<"single" | "bulk">("single");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleName, setSingleName] = useState("");
  const [bulkCSV, setBulkCSV] = useState("");
  const [inviteBusy, setInviteBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast.success("Code copied", { id: "copy-code" });
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Edit mode states
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");
  const [editModules, setEditModules] = useState<string[]>([]);
  const [editDetectMultipleFaces, setEditDetectMultipleFaces] = useState(true);
  const [editForbidden, setEditForbidden] = useState<string[]>([]);
  const [editConfidence, setEditConfidence] = useState(0.5);
  const [editAudioEnabled, setEditAudioEnabled] = useState(true);
  const [editNoiseSens, setEditNoiseSens] = useState(0.01);
  const [editGazeSens, setEditGazeSens] = useState(0.2);
  const [editFaceTimeout, setEditFaceTimeout] = useState(1);
  const [editAlertCooldown, setEditAlertCooldown] = useState(2);
  const [editTimeLimit, setEditTimeLimit] = useState(60);
  const [editWeights, setEditWeights] = useState({
    multiple_faces: 0.8,
    no_face: 0.6,
    gaze: 0.5,
    audio: 0.7,
  });
  const [saveBusy, setSaveBusy] = useState(false);

  const [confirmTargetStatus, setConfirmTargetStatus] = useState<string | null>(
    null,
  );
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<SessionItem | null>(
    null,
  );
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  // Bulk Actions State
  const [selectedSessions, setSelectedSessions] = useState<Set<string>>(
    new Set(),
  );
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [showBulkDecisionConfirm, setShowBulkDecisionConfirm] = useState(false);
  const [pendingBulkDecision, setPendingBulkDecision] = useState<
    "ADVANCE" | "REJECT" | "OFFER" | "PENDING" | null
  >(null);

  const AVAILABLE_FORBIDDEN_OBJECTS = [
    "cell phone",
    "book",
    "headphone",
    "headset",
    "tablet",
    "laptop",
    "smart watch",
  ];

  const isAdmin = currentRole === "ORG_OWNER" || currentRole === "ORG_ADMIN";
  const canInvite = isAdmin || currentRole === "HIRING_MANAGER";

  // Runs exactly once on mount to get static interview details
  useEffect(() => {
    const fetchInterview = async () => {
      const [intRes, jobRes] = await Promise.all([
        getInterview(orgId, jobId, interviewId),
        getJob(orgId, jobId),
      ]);

      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      } else {
        toast.error(intRes.error ?? "Interview not found");
        router.push(`/org/${orgId}/jobs/${jobId}`);
        return;
      }

      if (jobRes.success && jobRes.data) {
        setJob(jobRes.data);
        const stages = jobRes.data.stageIds || [];
        const idx = stages.indexOf(interviewId);
        // Can only advance if the interview is IN the pipeline and is NOT the last stage
        const canAdv = idx !== -1 && idx < stages.length - 1;
        setCanAdvance(canAdv);
      }
      setIsInitialLoad(false);
    };
    fetchInterview();
  }, [orgId, jobId, interviewId, router]);

  const handleDeleteInterview = async () => {
    setConfirmBusy(true);
    const res = await deleteInterview(orgId, jobId, interviewId);
    if (res.success) {
      toast.success("Interview deleted");
      router.push(`/org/${orgId}/jobs/${jobId}`);
    } else {
      toast.error(res.error ?? "Failed to delete interview");
      setConfirmBusy(false);
    }
  };

  const handleDeleteSession = async () => {
    if (!sessionToDelete) return;
    setConfirmBusy(true);
    const res = await deleteSession(
      orgId,
      jobId,
      interviewId,
      sessionToDelete.id,
    );
    if (res.success) {
      toast.success("Session deleted");
      setSessionToDelete(null);
      // Optimistic Update: Decrement local count
      setInterview(prev => prev ? { ...prev, candidateCount: Math.max(0, prev.candidateCount - 1) } : null);
      // Refresh list
      queryCache.current = {};
      fetchCandidates(
        currentPage,
        searchQuery,
        statusFilter,
        sortField,
        sortDirection,
        true,
        limit,
      );
      // Also refresh interview detail to update count
      const intRes = await getInterview(orgId, jobId, interviewId);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      }
    } else {
      toast.error(res.error ?? "Failed to delete session");
    }
    setConfirmBusy(false);
  };

  const handleBulkDelete = async () => {
    if (selectedSessions.size === 0) return;
    setConfirmBusy(true);
    const res = await bulkDeleteSessions(
      orgId,
      jobId,
      interviewId,
      Array.from(selectedSessions),
    );
    if (res.success) {
      toast.success(`Deleted ${selectedSessions.size} sessions`);
      const countDeleted = selectedSessions.size;
      setSelectedSessions(new Set());
      setShowBulkDeleteConfirm(false);
      // Optimistic Update: Decrement local count
      setInterview(prev => prev ? { ...prev, candidateCount: Math.max(0, prev.candidateCount - countDeleted) } : null);
      // Refresh list
      queryCache.current = {};
      fetchCandidates(
        currentPage,
        searchQuery,
        statusFilter,
        sortField,
        sortDirection,
        true,
        limit,
      );
      // Refresh interview detail
      const intRes = await getInterview(orgId, jobId, interviewId);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      }
    } else {
      toast.error(res.error ?? "Failed to bulk delete");
    }
    setConfirmBusy(false);
  };

  // Runs on pagination/filter changes
  const fetchCandidates = async (
    page: number = currentPage,
    search: string = searchQuery,
    status: string = statusFilter,
    sField: string = sortField,
    sDir: "asc" | "desc" = sortDirection,
    forceRefresh: boolean = false,
    fetchLimit: number = limit,
  ) => {
    const cacheKey = JSON.stringify({
      page,
      limit: fetchLimit,
      search,
      status,
      sField,
      sDir,
    });
    activeFetchKey.current = cacheKey;

    if (!forceRefresh && queryCache.current[cacheKey]) {
      const cached = queryCache.current[cacheKey];
      setSessions(cached.items);
      setTotalPages(cached.totalPages);
      setTotalCount(cached.totalCount);
      setCurrentPage(cached.currentPage);
      setIsRevalidating(false);
      setIsTableLoading(false);
      return; // DO NOT SEND NETWORK REQUEST - Preserving strict user caching requirement!
    }

    if (forceRefresh) setIsRevalidating(true);
    else setIsTableLoading(true);

    const sessRes = await listSessions(
      orgId,
      jobId,
      interviewId,
      page,
      fetchLimit,
      search,
      status,
      sField,
      sDir,
    );

    // Escape hatch: If the user navigated away from this request while it was fetching, abort!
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
      let forceRefresh = false;
      if (
        typeof window !== "undefined" &&
        sessionStorage.getItem("candidateListStale") === "true"
      ) {
        sessionStorage.removeItem("candidateListStale");
        queryCache.current = {};
        forceRefresh = true;
      }

      fetchCandidates(
        currentPage,
        searchQuery,
        statusFilter,
        sortField,
        sortDirection,
        forceRefresh,
        limit,
      );
    }, 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    currentPage,
    limit,
    searchQuery,
    statusFilter,
    sortField,
    sortDirection,
    isInitialLoad,
  ]);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const handleStatusFilterChange = (val: string) => {
    setStatusFilter(val);
    setCurrentPage(1);
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("desc");
    }
    setCurrentPage(1);
  };

  const handleStatusChange = (newStatus: string) => {
    // Stage the status update and open the confirmation modal
    setConfirmTargetStatus(newStatus);
  };

  const executeStatusChange = async () => {
    if (!confirmTargetStatus) return;
    setConfirmBusy(true);
    const result = await updateInterviewStatus(
      orgId,
      jobId,
      interviewId,
      confirmTargetStatus as
        | "DRAFT"
        | "SCHEDULED"
        | "ACTIVE"
        | "COMPLETED"
        | "ARCHIVED",
    );
    if (result.success) {
      toast.success("Status updated");
      const intRes = await getInterview(orgId, jobId, interviewId);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      }
    } else {
      toast.error(result.error ?? "Failed to update status");
    }
    setConfirmBusy(false);
    setConfirmTargetStatus(null);
  };

  const toggleSelection = (id: string) => {
    const newSet = new Set(selectedSessions);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedSessions(newSet);
  };

  const toggleAllSelection = () => {
    if (selectedSessions.size === sessions.length && sessions.length > 0) {
      setSelectedSessions(new Set());
    } else {
      setSelectedSessions(new Set(sessions.map((s) => s.id)));
    }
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
      result = await bulkAdvanceCandidates(
        orgId,
        jobId,
        interviewId,
        Array.from(selectedSessions),
      );
    } else {
      result = await updateCandidateDecisions(
        orgId,
        jobId,
        interviewId,
        Array.from(selectedSessions),
        decision,
      );
    }

    if (result.success) {
      if (decision === "ADVANCE" && result.data) {
        const { advanced, skipped, failed } = result.data as any;
        toast.success(
          `Advanced ${advanced} candidate${advanced !== 1 ? "s" : ""}.${
            skipped > 0 ? ` (${skipped} skipped)` : ""
          }${failed > 0 ? ` (${failed} failed — next stage closed)` : ""}`,
        );
      } else {
        toast.success(
          `Updated ${selectedSessions.size} candidates to ${decision}`,
        );
      }
      setSelectedSessions(new Set());
      // Refresh without resetting page
      queryCache.current = {};
      fetchCandidates(
        currentPage,
        searchQuery,
        statusFilter,
        sortField,
        sortDirection,
        true,
        limit,
      );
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

    const result = await notifyCandidates(
      orgId,
      jobId,
      interviewId,
      Array.from(selectedSessions),
    );

    if (result.success && result.data) {
      const { notified, skipped } = result.data;
      if (notified > 0) {
        toast.success(
          `Notified ${notified} candidate${notified !== 1 ? "s" : ""} of their current decision.${
            skipped > 0 ? ` (${skipped} skipped — no account or pending)` : ""
          }`,
        );
      } else {
        toast(
          `No candidates were notified. Make sure selected candidates have a non-pending decision and a registered account.`,
          { icon: "ℹ️" },
        );
      }
      setSelectedSessions(new Set());
    } else {
      toast.error(result.error ?? "Failed to notify candidates");
    }
    setNotifyBusy(false);
  };

  const enterEditMode = () => {
    if (!interview) return;
    setEditTitle(interview.title);
    setEditStart(interview.scheduledStart ?? "");
    setEditEnd(interview.scheduledEnd ?? "");
    const defaults = {
      active_modules: ["face", "object", "audio"],
      detect_multiple_faces: true,
      forbidden_objects: ["cell phone", "book"],
      confidence_threshold: 0.5,
      audio_enabled: true,
      noise_sensitivity: 0.01,
      gaze_sensitivity: 0.2,
      face_absence_timeout: 1,
      alert_cooldown: 2,
      time_limit_minutes: 60,
      risk_weights: {
        multiple_faces: 0.8,
        no_face: 0.6,
        gaze: 0.5,
        audio: 0.7,
      },
      shuffle_options: false,
    };

    const config = interview.config || {};
    setEditModules(config.active_modules ?? defaults.active_modules);
    setEditDetectMultipleFaces(
      config.detect_multiple_faces ?? defaults.detect_multiple_faces,
    );
    setEditForbidden(config.forbidden_objects ?? defaults.forbidden_objects);
    setEditConfidence(
      config.confidence_threshold ?? defaults.confidence_threshold,
    );
    setEditAudioEnabled(config.audio_enabled ?? defaults.audio_enabled);
    setEditNoiseSens(config.noise_sensitivity ?? defaults.noise_sensitivity);
    setEditGazeSens(config.gaze_sensitivity ?? defaults.gaze_sensitivity);
    setEditFaceTimeout(
      config.face_absence_timeout ?? defaults.face_absence_timeout,
    );
    setEditAlertCooldown(config.alert_cooldown ?? defaults.alert_cooldown);
    setEditTimeLimit(config.time_limit_minutes ?? defaults.time_limit_minutes);
    setEditWeights({
      ...defaults.risk_weights,
      ...(config.risk_weights || {}),
    });
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (!interview) return;
    if (!editTitle.trim()) {
      toast.error("Title cannot be empty");
      return;
    }
    if (!editStart || !editEnd) {
      toast.error("Start and end dates are required");
      return;
    }
    if (new Date(editEnd) <= new Date(editStart)) {
      toast.error("Scheduled end must be after scheduled start");
      return;
    }
    setSaveBusy(true);

    const isLocked =
      interview.status === "COMPLETED" || interview.status === "ARCHIVED";
    const isActive = interview.status === "ACTIVE";

    const payload: Record<string, unknown> = {
      title: editTitle.trim(),
      scheduled_start: editStart,
      scheduled_end: editEnd,
    };

    // Only send config if not active (backend will reject but we avoid the round-trip)
    if (!isLocked && !isActive) {
      payload.config = {
        active_modules: editModules,
        detect_multiple_faces: editDetectMultipleFaces,
        forbidden_objects: editForbidden,
        confidence_threshold: editConfidence,
        audio_enabled: editAudioEnabled,
        noise_sensitivity: editNoiseSens,
        gaze_sensitivity: editGazeSens,
        face_absence_timeout: editFaceTimeout,
        alert_cooldown: editAlertCooldown,
        time_limit_minutes: editTimeLimit,
        shuffle_options: interview.config.shuffle_options,
        blueprint: interview.config.blueprint,
        risk_weights: editWeights,
      };
    }

    const result = await updateInterview(
      orgId,
      jobId,
      interviewId,
      payload as any,
    );
    if (result.success) {
      toast.success("Interview updated");
      setIsEditing(false);
      // Re-fetch interview details to update the UI
      const intRes = await getInterview(orgId, jobId, interviewId);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      }
    } else {
      toast.error(result.error ?? "Failed to update");
    }
    setSaveBusy(false);
  };

  const handleSingleInvite = async () => {
    if (!singleEmail.trim()) {
      toast.error("Email is required");
      return;
    }
    setInviteBusy(true);
    const result = await inviteCandidate(
      orgId,
      jobId,
      interviewId,
      singleEmail.trim(),
      singleName.trim() || undefined,
    );
    if (result.success) {
      toast.success("Candidate invited!");
      setSingleEmail("");
      setSingleName("");
      setShowInviteModal(false);
      // Optimistic Update: Increment local count
      setInterview(prev => prev ? { ...prev, candidateCount: (prev.candidateCount || 0) + 1 } : null);
      // Invalidate cache and fetch fresh list
      queryCache.current = {};
      fetchCandidates(
        1,
        searchQuery,
        statusFilter,
        sortField,
        sortDirection,
        true,
        limit,
      );
      // Also refresh interview detail to update metadata
      const intRes = await getInterview(orgId, jobId, interviewId);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      }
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
      const { invited, skipped } = result.data;
      toast.success(
        `Invited ${invited} candidate${invited !== 1 ? "s" : ""}` +
          (skipped.length > 0 ? `, ${skipped.length} already invited` : ""),
      );
      setBulkCSV("");
      setShowInviteModal(false);
      // Optimistic Update: Increment local count
      setInterview(prev => prev ? { ...prev, candidateCount: (prev.candidateCount || 0) + invited } : null);
      // Invalidate cache and fetch fresh list
      queryCache.current = {};
      fetchCandidates(
        1,
        searchQuery,
        statusFilter,
        sortField,
        sortDirection,
        true,
        limit,
      );
      // Refresh interview detail
      const intRes = await getInterview(orgId, jobId, interviewId);
      if (intRes.success && intRes.data) {
        setInterview(intRes.data);
      }
    } else {
      toast.error(result.error ?? "Bulk invite failed");
    }
    setInviteBusy(false);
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

  // Deferred config mapping to prevent crashing while interview is actively downloading
  const am = interview?.config?.active_modules || [];
  const configItems = interview
    ? [
        {
          icon: HiOutlineCog,
          label: "Active Modules",
          value:
            am.length > 0
              ? `${am.join(", ").toUpperCase()}${
                  am.includes("face") && interview.config.detect_multiple_faces
                    ? " (+ MULTI-FACE)"
                    : ""
                }`
              : "None",
        },
        // Only show if Object Detection is On
        ...(am.includes("object")
          ? [
              {
                icon: HiOutlineDeviceMobile,
                label: "Forbidden Objects",
                value:
                  interview.config.forbidden_objects?.length > 0
                    ? interview.config.forbidden_objects.join(", ")
                    : "None",
              },
              {
                icon: HiOutlineShieldCheck,
                label: "Confidence Threshold",
                value: `${((interview.config.confidence_threshold || 0.5) * 100).toFixed(0)}%`,
              },
            ]
          : []),
        // Only show if Face Detection is On
        ...(am.includes("face")
          ? [
              {
                icon: HiOutlineEye,
                label: "Gaze Sensitivity",
                value: (interview.config.gaze_sensitivity ?? 0.2).toFixed(2),
              },
              {
                icon: HiOutlineClock,
                label: "Face Absence Timeout",
                value: `${interview.config.face_absence_timeout ?? 5}s`,
              },
            ]
          : []),
        // Audio
        ...(am.includes("audio")
          ? [
              {
                icon: HiOutlineVolumeUp,
                label: "Audio Monitoring",
                value: interview.config.audio_enabled
                  ? `On (sensitivity: ${(interview.config.noise_sensitivity ?? 0.01).toFixed(3)})`
                  : "Off",
              },
            ]
          : []),
        // Universal settings
        {
          icon: HiOutlineClock,
          label: "Time Limit",
          value: `${interview.config.time_limit_minutes ?? 60} mins`,
        },
        {
          icon: HiOutlineExclamationCircle,
          label: "Alert Cooldown",
          value: `${interview.config.alert_cooldown ?? 2}s`,
        },
        // Only show Risk Weights if at least one returned weight string is valid to prevent empty rendering
        ...(() => {
          if (!interview.config.risk_weights) return [];
          const weightsStr = Object.entries(interview.config.risk_weights)
            .filter(([k]) => {
              if (
                k.includes("face") ||
                k === "gaze" ||
                k === "multiple_faces" ||
                k === "no_face"
              ) {
                return am.includes("face");
              }
              if (k === "audio") {
                return am.includes("audio");
              }
              if (k === "phone" || k === "headphone") {
                return am.includes("object");
              }
              return true;
            })
            .map(([k, v]) => `${k.replace("_", " ")}: ${v}`)
            .join(", ");

          return weightsStr
            ? [
                {
                  icon: HiOutlineShieldCheck,
                  label: "Risk Weights",
                  value: weightsStr,
                },
              ]
            : [];
        })(),
      ]
    : [];

  return (
    <div className="pb-8">
      {/* Back */}
      <button
        onClick={() => router.push(`/org/${orgId}/jobs/${jobId}`)}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6"
      >
        <HiOutlineArrowLeft className="w-4 h-4" />
        Back to Job
      </button>

      {/* Conditionally render header and config blocks vs skeletons */}
      {!interview ? (
        <>
          <PageHeaderSkeleton />
          <StatsSkeleton />
        </>
      ) : (
        <>
          {/* Header */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-8">
            <div className="flex-1 min-w-0">
              {isEditing ? (
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="text-2xl font-bold text-[var(--color-text)] bg-transparent border-b-2 border-[var(--color-primary)] outline-none w-full pb-1 mb-2"
                />
              ) : (
                <h1 className="text-2xl font-bold text-[var(--color-text)]">
                  {interview.title}
                </h1>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-sm text-[var(--color-text-secondary)]">
                {isEditing ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <HiOutlineCalendar className="w-4 h-4" />
                    <input
                      type="datetime-local"
                      value={editStart}
                      onChange={(e) => setEditStart(e.target.value)}
                      className="px-2 py-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                    />
                    <span>—</span>
                    <input
                      type="datetime-local"
                      value={editEnd}
                      onChange={(e) => setEditEnd(e.target.value)}
                      className="px-2 py-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                    />
                  </div>
                ) : (
                  <>
                    {interview.scheduledStart && (
                      <span className="flex items-center gap-1">
                        <HiOutlineCalendar className="w-4 h-4" />
                        {new Date(interview.scheduledStart).toLocaleString(
                          "en-GB",
                          {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}{" "}
                        —{" "}
                        {interview.scheduledEnd
                          ? new Date(interview.scheduledEnd).toLocaleString(
                              "en-GB",
                              {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              },
                            )
                          : "Open"}
                      </span>
                    )}
                  </>
                )}
                <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                  <HiOutlineUsers className="w-4 h-4" />
                  <span>
                    {interview.candidateCount} candidate
                    {interview.candidateCount !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-medium ${
                  statusColors[interview.status] ?? statusColors.DRAFT
                }`}
              >
                {interview.status}
              </span>
              {isAdmin && !isEditing && (
                <div className="relative inline-block group/ivheader">
                  <select
                    value={interview.status}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="appearance-none pl-3 pr-8 py-1.5 rounded-lg bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)]/50 focus:outline-none transition-all cursor-pointer hover:border-[var(--color-primary)]/40 min-w-[110px]"
                  >
                    <option value="DRAFT">Draft</option>
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="ACTIVE">Active</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                  <HiChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-secondary)] pointer-events-none group-hover/ivheader:text-[var(--color-text)] transition-colors" />
                </div>
              )}
              {isAdmin && (
                <>
                  {isEditing ? (
                    <div className="flex gap-2">
                      <button
                        onClick={() => setIsEditing(false)}
                        disabled={saveBusy}
                        className="px-4 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-50"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSave}
                        disabled={saveBusy}
                        className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-medium text-sm hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 transition"
                      >
                        {saveBusy ? "Saving…" : "Save"}
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={enterEditMode}
                      disabled={
                        interview.status === "COMPLETED" ||
                        interview.status === "ARCHIVED"
                      }
                      title={
                        interview.status === "COMPLETED" ||
                        interview.status === "ARCHIVED"
                          ? "Cannot edit completed or archived interviews"
                          : "Edit interview"
                      }
                      className="px-4 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      Edit
                    </button>
                  )}
                </>
              )}
              {isAdmin && !isEditing && (
                <button
                  onClick={() => setShowDeleteConfirm(true)}
                  className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition"
                  title="Delete Interview"
                >
                  <HiOutlineTrash className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
            <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
              <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center">
                <HiOutlineUsers className="w-6 h-6 text-indigo-500" />
              </div>
              <div>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Total Candidates
                </p>
                <p className="text-2xl font-bold text-[var(--color-text)]">
                  {interview.candidateCount}
                </p>
              </div>
            </div>

            <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
                <HiOutlineClock className="w-6 h-6 text-blue-500" />
              </div>
              <div>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Total Duration
                </p>
                <p className="text-2xl font-bold text-[var(--color-text)]">
                  {interview.config.time_limit_minutes}m
                </p>
              </div>
            </div>

            <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
              <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center">
                <HiOutlineShieldCheck className="w-6 h-6 text-green-500" />
              </div>
              <div>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Active Sessions
                </p>
                <p className="text-2xl font-bold text-[var(--color-text)]">
                  {sessions.filter((s) => s.status === "IN_PROGRESS").length}
                </p>
              </div>
            </div>

            <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
                <HiOutlineExclamationCircle className="w-6 h-6 text-purple-500" />
              </div>
              <div>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Completion Rate
                </p>
                <p className="text-2xl font-bold text-[var(--color-text)]">
                  {totalCount > 0
                    ? Math.round(
                        (sessions.filter(
                          (s) =>
                            s.status === "COMPLETED" ||
                            s.status === "SUBMITTED",
                        ).length /
                          totalCount) *
                          100,
                      )
                    : 0}
                  %
                </p>
              </div>
            </div>
          </div>

          {/* Detection Config */}
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
            <div className="flex items-center gap-2 mb-5">
              <HiOutlineCog className="w-5 h-5 text-[var(--color-primary)]" />
              <h2 className="text-lg font-semibold text-[var(--color-text)]">
                Detection Configuration
              </h2>
            </div>

            {isEditing && interview.status !== "ACTIVE" ? (
              <div className="space-y-6">
                {/* Modules */}
                <div>
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
                    Detection Modules
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {["face", "object", "audio"].map((mod) => (
                      <button
                        key={mod}
                        type="button"
                        onClick={() =>
                          setEditModules((prev) =>
                            prev.includes(mod)
                              ? prev.filter((m) => m !== mod)
                              : [...prev, mod],
                          )
                        }
                        className={`px-4 py-2 rounded-xl text-sm font-medium border-2 transition ${
                          editModules.includes(mod)
                            ? "bg-[var(--color-primary)]/10 border-[var(--color-primary)]/40 text-[var(--color-primary)]"
                            : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
                        }`}
                      >
                        {mod.charAt(0).toUpperCase() + mod.slice(1)} Detection
                      </button>
                    ))}
                  </div>
                </div>

                {/* Forbidden Objects */}
                <div
                  className={`transition-all ${!editModules.includes("object") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}
                >
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
                    Forbidden Objects
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_FORBIDDEN_OBJECTS.map((obj) => (
                      <button
                        key={obj}
                        type="button"
                        onClick={() =>
                          setEditForbidden((prev) =>
                            prev.includes(obj)
                              ? prev.filter((o) => o !== obj)
                              : [...prev, obj],
                          )
                        }
                        className={`px-4 py-2 rounded-xl text-sm font-medium border-2 transition ${
                          editForbidden.includes(obj)
                            ? "bg-red-500/10 border-red-500/40 text-red-500"
                            : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
                        }`}
                      >
                        {obj}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sliders Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {/* Confidence */}
                  <div
                    className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 transition-all ${!editModules.includes("object") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}
                  >
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-[var(--color-text)]">
                        Confidence Threshold
                      </span>
                      <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                        {((editConfidence || 0) * 100).toFixed(0)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.3"
                      max="0.9"
                      step="0.05"
                      value={editConfidence}
                      onChange={(e) =>
                        setEditConfidence(parseFloat(e.target.value))
                      }
                      disabled={!editModules.includes("object")}
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>

                  {/* Gaze */}
                  <div
                    className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 transition-all ${!editModules.includes("face") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}
                  >
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-[var(--color-text)]">
                        Gaze Sensitivity
                      </span>
                      <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                        {(editGazeSens || 0).toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.10"
                      max="0.40"
                      step="0.05"
                      value={editGazeSens}
                      onChange={(e) =>
                        setEditGazeSens(parseFloat(e.target.value))
                      }
                      disabled={!editModules.includes("face")}
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>

                  {/* Multiple Face Detection Toggle */}
                  <div
                    className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 transition-all col-span-1 sm:col-span-2 ${
                      !editModules.includes("face")
                        ? "opacity-40 grayscale pointer-events-none select-none"
                        : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 mr-4">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--color-text)] uppercase tracking-wider">
                            Multiple Face Detection
                          </span>
                          <HiOutlineShieldCheck className="w-4 h-4 text-[var(--color-primary)]" />
                        </div>
                        <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                          Uses YOLO to detect and count people in the frame.
                          Requires the Face module to be active.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const val = !editDetectMultipleFaces;
                          setEditDetectMultipleFaces(val);
                          setEditWeights((prev) => ({
                            ...prev,
                            multiple_faces: val ? 0.8 : 0,
                          }));
                        }}
                        disabled={!editModules.includes("face")}
                        className={`w-12 h-6 rounded-full transition-all relative shrink-0 ${
                          editDetectMultipleFaces
                            ? "bg-[var(--color-primary)] shadow-inner"
                            : "bg-[var(--color-border)] shadow"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-md transition-all duration-200 ${
                            editDetectMultipleFaces ? "left-[26px]" : "left-0.5"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Time Limit */}
                  <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4">
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-[var(--color-text)]">
                        Time Limit (Minutes)
                      </span>
                      <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                        {editTimeLimit}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="5"
                      max="180"
                      step="5"
                      value={editTimeLimit}
                      onChange={(e) =>
                        setEditTimeLimit(parseInt(e.target.value))
                      }
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>

                  {/* Face Timeout */}
                  <div
                    className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 transition-all ${!editModules.includes("face") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}
                  >
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-[var(--color-text)]">
                        Face Absence Timeout
                      </span>
                      <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                        {editFaceTimeout}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.5"
                      max="5"
                      step="0.5"
                      value={editFaceTimeout}
                      onChange={(e) =>
                        setEditFaceTimeout(parseFloat(e.target.value))
                      }
                      disabled={!editModules.includes("face")}
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>

                  {/* Alert Cooldown */}
                  <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4">
                    <div className="flex justify-between mb-1">
                      <span className="text-sm text-[var(--color-text)]">
                        Alert Cooldown
                      </span>
                      <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                        {editAlertCooldown}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="10"
                      step="1"
                      value={editAlertCooldown}
                      onChange={(e) =>
                        setEditAlertCooldown(parseInt(e.target.value))
                      }
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>
                </div>

                {/* Audio Toggle */}
                <div
                  className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-5 transition-all ${!editModules.includes("audio") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm font-semibold text-[var(--color-text)] uppercase tracking-wider">
                      Audio Monitoring
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditAudioEnabled(!editAudioEnabled)}
                      disabled={!editModules.includes("audio")}
                      className={`w-10 h-6 rounded-full transition relative ${editAudioEnabled ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"}`}
                    >
                      <span
                        className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${editAudioEnabled ? "left-[18px]" : "left-0.5"}`}
                      />
                    </button>
                  </div>
                  {editAudioEnabled && (
                    <div>
                      <div className="flex justify-between mb-1">
                        <span className="text-sm text-[var(--color-text)]">
                          Noise Sensitivity
                        </span>
                        <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                          {(editNoiseSens || 0).toFixed(3)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.001"
                        max="0.05"
                        step="0.001"
                        value={editNoiseSens}
                        onChange={(e) =>
                          setEditNoiseSens(parseFloat(e.target.value))
                        }
                        disabled={!editModules.includes("audio")}
                        className="w-full accent-[var(--color-primary)]"
                      />
                    </div>
                  )}
                </div>

                {/* Event Weights */}
                <div>
                  <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
                    Event Weights
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(
                      [
                        ["multiple_faces", "Multiple Faces", "face"],
                        ["no_face", "No Face", "face"],
                        ["gaze", "Gaze Violation", "face"],
                        ["audio", "Audio Noise", "audio"],
                      ] as const
                    ).map(([key, label, module]) => (
                      <div
                        key={key}
                        className={
                          !editModules.includes(module)
                            ? "opacity-40 pointer-events-none grayscale transition-opacity"
                            : "transition-opacity"
                        }
                      >
                        <div className="flex justify-between mb-1">
                          <span className="text-xs text-[var(--color-text-secondary)]">
                            {label}
                          </span>
                          <span className="text-xs font-mono text-[var(--color-text)]">
                            {(
                              editWeights[key as keyof typeof editWeights] ?? 0
                            ).toFixed(1)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.1"
                          value={editWeights[key as keyof typeof editWeights]}
                          onChange={(e) =>
                            setEditWeights((prev) => ({
                              ...prev,
                              [key as keyof typeof prev]: parseFloat(e.target.value),
                            }))
                          }
                          disabled={!editModules.includes(module)}
                          className="w-full accent-[var(--color-primary)]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : isEditing && interview.status === "ACTIVE" ? (
              <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 text-sm text-yellow-500">
                <HiOutlineExclamationCircle className="w-5 h-5 inline mr-2 -mt-0.5" />
                Config cannot be changed while the interview is active. Set it
                to Draft or Scheduled first to edit settings.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {configItems.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-3 bg-[var(--color-bg)] rounded-xl p-4"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[var(--color-primary)]/10 flex items-center justify-center shrink-0">
                      <item.icon className="w-4 h-4 text-[var(--color-primary)]" />
                    </div>
                    <div>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {item.label}
                      </p>
                      <p className="text-sm font-medium text-[var(--color-text)]">
                        {item.value}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Interview Content Section */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8 hover:shadow-md transition-shadow">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-[var(--color-primary)]/10 flex items-center justify-center shrink-0">
              <HiOutlineDocumentText className="w-6 h-6 text-[var(--color-primary)]" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-text)]">
                Interview Content
              </h2>
              <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-xl">
                View and manage the automated assessment questions, programming
                tasks, and multiple-choice questions for this interview.
              </p>
            </div>
          </div>
          <button
            onClick={() =>
              router.push(
                `/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
              )
            }
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl border border-[var(--color-primary)]/20 bg-[var(--color-primary)]/5 text-[var(--color-primary)] font-semibold text-sm hover:bg-[var(--color-primary)] hover:text-white transition duration-300 w-full sm:w-auto"
          >
            <HiOutlineEye className="w-4 h-4" />
            Manage Questions
          </button>
        </div>
      </div>

      {/* Candidates Section */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-5 gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-[var(--color-text)]">
              Candidates ({totalCount})
            </h2>
            {isRevalidating ? (
              <span className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)] bg-[var(--color-bg)] px-2 py-1 rounded-md border border-[var(--color-border)]">
                <svg
                  className="animate-spin h-3 w-3 text-[var(--color-primary)]"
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
                Syncing...
              </span>
            ) : (
              <button
                onClick={() =>
                  fetchCandidates(
                    currentPage,
                    searchQuery,
                    statusFilter,
                    sortField,
                    sortDirection,
                    true,
                    limit,
                  )
                }
                className="p-1 rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-bg)] hover:text-[var(--color-text)] transition border border-transparent hover:border-[var(--color-border)]"
                title="Refresh Live Data"
              >
                <HiOutlineRefresh className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            {/* Search Input */}
            <input
              type="text"
              placeholder="Search by name/email..."
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="px-3 py-2 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-sm text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)] focus:outline-none w-full sm:w-48 transition"
            />
            {/* Status Filter */}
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

        {sessions.length === 0 && !isTableLoading ? (
          <div className="text-center py-10">
            <HiOutlineUsers className="w-10 h-10 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
            <p className="text-[var(--color-text-secondary)]">
              No candidates found
            </p>
          </div>
        ) : (
          <div className="relative">
            {/* Inline Table Loader */}
            {isTableLoading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--color-bg-secondary)]/80 backdrop-blur-sm rounded-xl">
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
            )}

            <div className="overflow-x-auto min-h-[200px]">
              <table className="w-full min-w-[900px]">
                <thead>
                  <tr className="border-b border-[var(--color-border)]">
                    <th className="w-12 px-4 py-3 text-left">
                      <input
                        type="checkbox"
                        className="rounded border-[var(--color-border)] text-[var(--color-primary)] focus:ring-[var(--color-primary)] cursor-pointer"
                        checked={
                          sessions.length > 0 &&
                          selectedSessions.size === sessions.length
                        }
                        onChange={toggleAllSelection}
                      />
                    </th>
                    <th
                      className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase group cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition"
                      onClick={() => handleSort("candidateName")}
                    >
                      <div className="flex items-center gap-1">
                        Candidate{" "}
                        {sortField === "candidateName" ? (
                          sortDirection === "asc" ? (
                            <HiSortAscending className="w-4 h-4 ml-1" />
                          ) : (
                            <HiSortDescending className="w-4 h-4 ml-1" />
                          )
                        ) : (
                          <HiSelector className="w-4 h-4 ml-1 opacity-0 group-hover:opacity-100 transition" />
                        )}
                      </div>
                    </th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                      Status
                    </th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                      Join Code
                    </th>
                    <th
                      className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase group cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition"
                      onClick={() => handleSort("createdAt")}
                    >
                      <div className="flex items-center gap-1">
                        Invite Sent{" "}
                        {sortField === "createdAt" ? (
                          sortDirection === "asc" ? (
                            <HiSortAscending className="w-4 h-4 ml-1" />
                          ) : (
                            <HiSortDescending className="w-4 h-4 ml-1" />
                          )
                        ) : (
                          <HiSelector className="w-4 h-4 ml-1 opacity-0 group-hover:opacity-100 transition" />
                        )}
                      </div>
                    </th>
                    <th
                      className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase group cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition"
                      onClick={() => handleSort("verifiedScore")}
                    >
                      <div className="flex items-center gap-1">
                        Score{" "}
                        {sortField === "verifiedScore" ? (
                          sortDirection === "asc" ? (
                            <HiSortAscending className="w-4 h-4 ml-1" />
                          ) : (
                            <HiSortDescending className="w-4 h-4 ml-1" />
                          )
                        ) : (
                          <HiSelector className="w-4 h-4 ml-1 opacity-0 group-hover:opacity-100 transition" />
                        )}
                      </div>
                    </th>
                    <th
                      className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase group cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition"
                      onClick={() => handleSort("riskScore")}
                    >
                      <div className="flex items-center gap-1">
                        Risk Score{" "}
                        {sortField === "riskScore" ? (
                          sortDirection === "asc" ? (
                            <HiSortAscending className="w-4 h-4 ml-1" />
                          ) : (
                            <HiSortDescending className="w-4 h-4 ml-1" />
                          )
                        ) : (
                          <HiSelector className="w-4 h-4 ml-1 opacity-0 group-hover:opacity-100 transition" />
                        )}
                      </div>
                    </th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                      Decision
                    </th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-[var(--color-text-secondary)] uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {sessions.map((s) => (
                    <tr
                      key={s.id}
                      className={`transition ${selectedSessions.has(s.id) ? "bg-[var(--color-primary)]/5" : "hover:bg-[var(--color-bg-tertiary)]"}`}
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          className="rounded border-[var(--color-border)] text-[var(--color-primary)] focus:ring-[var(--color-primary)] cursor-pointer"
                          checked={selectedSessions.has(s.id)}
                          onChange={() => toggleSelection(s.id)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[var(--color-text)]">
                          {s.candidateName}
                        </p>
                        <p className="text-sm text-[var(--color-text-secondary)]">
                          {s.candidateEmail}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${
                            statusColors[s.status] ??
                            "bg-gray-500/10 text-gray-400"
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {s.joinCode ? (
                          <div
                            onClick={() => handleCopyCode(s.id, s.joinCode!)}
                            className="flex items-center gap-2 px-2 py-1.5 bg-[var(--color-bg-tertiary)] rounded-lg border border-[var(--color-border)] hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-primary)]/5 transition cursor-pointer group/code w-fit min-w-[124px] justify-center relative"
                            title="Click to copy join code"
                          >
                            <code className="text-sm font-mono font-bold text-[var(--color-text)] tracking-wider">
                              {s.joinCode}
                            </code>
                            <div className="shrink-0">
                              {copiedId === s.id ? (
                                <HiOutlineCheck className="w-4 h-4 text-green-500" />
                              ) : (
                                <HiOutlineClipboardCopy className="w-4 h-4 text-[var(--color-text-secondary)] opacity-0 group-hover/code:opacity-100 transition" />
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-sm text-[var(--color-text-secondary)]">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-[var(--color-text-secondary)] whitespace-nowrap">
                        {s.createdAt
                          ? new Date(s.createdAt).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                            })
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        {s.status === "COMPLETED" || s.status === "FLAGGED" ? (
                          <div className="flex flex-col gap-0.5 whitespace-nowrap">
                            <span className="font-semibold text-[var(--color-text)] text-sm">
                              {s.manualScore !== null
                                ? s.manualScore
                                : (s.verifiedScore ?? 0)}{" "}
                              / {s.maxScore ?? 0}
                            </span>
                            {s.manualScore !== null && (
                              <span className="text-[10px] text-[var(--color-primary)] font-medium uppercase tracking-wider">
                                Manual
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-sm text-[var(--color-text-secondary)]">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-semibold ${getRiskColor(s.riskScore)}`}
                        >
                          {s.riskScore !== null ? `${s.riskScore}%` : "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-medium whitespace-nowrap ${hmDecisionColors[s.hmDecision ?? "PENDING"]}`}
                        >
                          {s.hmDecision ?? "PENDING"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {(s.status === "COMPLETED" ||
                            s.status === "FLAGGED") && (
                            <button
                              onClick={() =>
                                router.push(
                                  `/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/sessions/${s.id}`,
                                )
                              }
                              className="text-sm text-[var(--color-primary)] hover:underline font-medium whitespace-nowrap"
                            >
                              View Report
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              onClick={() => setSessionToDelete(s)}
                              className="p-1 text-red-500 hover:bg-red-500/10 rounded-lg transition"
                              title="Delete Session"
                            >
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

            {/* Pagination Controls - Now Always Render */}
            <div className="flex flex-col sm:flex-row items-center justify-between px-4 py-4 border-t border-[var(--color-border)] mt-4 gap-4">
              <div className="flex items-center gap-4">
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Showing{" "}
                  <span className="font-semibold text-[var(--color-text)]">
                    {totalCount === 0 ? 0 : (currentPage - 1) * limit + 1}
                  </span>{" "}
                  to{" "}
                  <span className="font-semibold text-[var(--color-text)]">
                    {Math.min(currentPage * limit, totalCount)}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-[var(--color-text)]">
                    {totalCount}
                  </span>{" "}
                  candidates
                </p>
                <div className="flex items-center gap-2">
                  <label className="text-sm text-[var(--color-text-secondary)]">
                    Rows per page:
                  </label>
                  <div className="relative">
                    <select
                      value={limit}
                      onChange={(e) => {
                        setLimit(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      disabled={isTableLoading}
                      className="appearance-none pl-2 pr-7 py-1 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/50 disabled:opacity-50 cursor-pointer hover:bg-[var(--color-bg-tertiary)] transition-all"
                    >
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                      <option value={20}>20</option>
                      <option value={50}>50</option>
                    </select>
                    <HiChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-secondary)] pointer-events-none" />
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1 || isTableLoading}
                  className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  Previous
                </button>
                <p className="text-sm text-[var(--color-text)] font-medium px-2">
                  {totalPages === 0 ? 1 : currentPage} /{" "}
                  {totalPages === 0 ? 1 : totalPages}
                </p>
                <button
                  onClick={() =>
                    setCurrentPage((p) => Math.min(totalPages, p + 1))
                  }
                  disabled={currentPage >= totalPages || isTableLoading}
                  className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-sm font-medium text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 w-full max-w-lg shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-semibold text-[var(--color-text)]">
                Invite Candidates
              </h3>
              <button
                onClick={() => setShowInviteModal(false)}
                className="p-1 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition"
              >
                <HiOutlineX className="w-5 h-5" />
              </button>
            </div>

            {/* Tab Switcher */}
            <div className="flex gap-1 bg-[var(--color-bg)] rounded-xl p-1 mb-5">
              <button
                onClick={() => setInviteTab("single")}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
                  inviteTab === "single"
                    ? "bg-[var(--color-bg-secondary)] text-[var(--color-text)] shadow-sm"
                    : "text-[var(--color-text-secondary)]"
                }`}
              >
                Single Invite
              </button>
              <button
                onClick={() => setInviteTab("bulk")}
                className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${
                  inviteTab === "bulk"
                    ? "bg-[var(--color-bg-secondary)] text-[var(--color-text)] shadow-sm"
                    : "text-[var(--color-text-secondary)]"
                }`}
              >
                Bulk / CSV
              </button>
            </div>

            {inviteTab === "single" ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    value={singleEmail}
                    onChange={(e) => setSingleEmail(e.target.value)}
                    placeholder="candidate@example.com"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Name (optional)
                  </label>
                  <input
                    type="text"
                    value={singleName}
                    onChange={(e) => setSingleName(e.target.value)}
                    placeholder="John Doe"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                  />
                </div>
                <button
                  onClick={handleSingleInvite}
                  disabled={inviteBusy}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {inviteBusy ? "Inviting…" : "Send Invite"}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Paste emails or upload CSV
                  </label>
                  <textarea
                    value={bulkCSV}
                    onChange={(e) => setBulkCSV(e.target.value)}
                    placeholder={`one@example.com\ntwo@example.com\nor comma-separated`}
                    rows={5}
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition resize-none font-mono text-sm"
                  />
                </div>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-2.5 rounded-xl border border-dashed border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] transition flex items-center justify-center gap-2 text-sm"
                >
                  <HiOutlineUpload className="w-4 h-4" />
                  Upload CSV File
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                {bulkCSV && (
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {parseCandidateCSV(bulkCSV).valid.length} valid email(s)
                    found
                  </p>
                )}
                <button
                  onClick={handleBulkInvite}
                  disabled={inviteBusy || !bulkCSV.trim()}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {inviteBusy ? "Inviting…" : "Invite All"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmModal
        isOpen={confirmTargetStatus !== null}
        title="Update Interview Status?"
        message={`Are you sure you want to change the interview status to ${confirmTargetStatus}? ${
          confirmTargetStatus === "COMPLETED" ||
          confirmTargetStatus === "ARCHIVED"
            ? "WARNING: This action will permanently lock the interview. Candidates will no longer be able to join, and configuration settings cannot be edited. This cannot be undone."
            : ""
        }`}
        confirmLabel="Confirm Update"
        variant={
          confirmTargetStatus === "COMPLETED" ||
          confirmTargetStatus === "ARCHIVED"
            ? "danger"
            : "warning"
        }
        isLoading={confirmBusy}
        onConfirm={executeStatusChange}
        onCancel={() => !confirmBusy && setConfirmTargetStatus(null)}
      />

      <ConfirmModal
        isOpen={showDeleteConfirm}
        title={`Delete ${interview?.title}?`}
        message="This will permanently delete the interview and all candidate sessions associated with it. This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        isLoading={confirmBusy}
        onConfirm={handleDeleteInterview}
        onCancel={() => !confirmBusy && setShowDeleteConfirm(false)}
      />

      <ConfirmModal
        isOpen={sessionToDelete !== null}
        title="Delete Candidate session?"
        message={`This will permanently delete the session for ${sessionToDelete?.candidateName} (${sessionToDelete?.candidateEmail}). Their interview code will be deactivated, and all telemetry will be lost. This action cannot be undone.`}
        confirmLabel="Delete Session"
        variant="danger"
        isLoading={confirmBusy}
        onConfirm={handleDeleteSession}
        onCancel={() => !confirmBusy && setSessionToDelete(null)}
      />

      <ConfirmModal
        isOpen={showBulkDeleteConfirm}
        title={`Bulk Delete ${selectedSessions.size} Sessions?`}
        message={`Are you absolutely sure you want to permanently delete ${selectedSessions.size} selected session(s)? This will deactivate their interview codes and erase all data. This action is extremely destructive and cannot be undone.`}
        confirmLabel="Yes, Delete All Selected"
        variant="danger"
        maxWidth="md"
        isLoading={confirmBusy}
        onConfirm={handleBulkDelete}
        onCancel={() => !confirmBusy && setShowBulkDeleteConfirm(false)}
      />

      <ConfirmModal
        isOpen={showBulkDecisionConfirm}
        title={`Bulk Action: ${pendingBulkDecision}?`}
        message={`You are about to change the status of ${
          selectedSessions.size
        } selected candidate(s) to "${pendingBulkDecision}". ${
          pendingBulkDecision === "ADVANCE"
            ? "This will automatically invite them to the next interview stage in the pipeline."
            : ""
        } Are you sure you want to proceed?`}
        confirmLabel={`Yes, ${pendingBulkDecision || "Confirm"}`}
        variant={pendingBulkDecision === "REJECT" ? "danger" : "warning"}
        maxWidth="md"
        isLoading={decisionBusy}
        onConfirm={executeBulkDecision}
        onCancel={() => !decisionBusy && setShowBulkDecisionConfirm(false)}
      />

      {/* Sticky Bulk Action Bar */}
      {selectedSessions.size > 0 && (
        <div className="fixed bottom-0 md:bottom-6 left-0 md:left-1/2 md:-translate-x-1/2 w-full md:w-[calc(100%-2rem)] md:max-w-fit bg-[var(--color-bg-secondary)] border-t md:border border-[var(--color-border)] shadow-2xl rounded-t-3xl md:rounded-2xl px-4 md:px-6 py-4 md:py-4 flex flex-col md:flex-row items-center justify-center gap-4 md:gap-6 z-50 animate-in slide-in-from-bottom-5">
          <div className="flex items-center justify-between w-full md:w-auto gap-4">
            <div className="flex items-center gap-2 shrink-0">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[var(--color-primary)] text-white text-xs font-bold shrink-0">
                {selectedSessions.size}
              </span>
              <span className="text-sm font-medium text-[var(--color-text)] whitespace-nowrap">
                {selectedSessions.size === 1 ? "Candidate" : "Candidates"}{" "}
                Selected
              </span>
            </div>

            {/* Mobile Actions (Notify + X) */}
            <div className="flex md:hidden items-center gap-2">
              <button
                onClick={handleNotifyCandidates}
                disabled={notifyBusy || decisionBusy}
                className="p-2 rounded-xl text-blue-400 bg-blue-500/10 border border-blue-500/20 disabled:opacity-50 transition"
                title="Notify"
              >
                <HiOutlineUpload className="w-5 h-5 rotate-180" />
              </button>
              {isAdmin && (
                <button
                  onClick={() => setShowBulkDeleteConfirm(true)}
                  className="p-2 text-red-500 bg-red-500/10 border border-red-500/20 rounded-xl transition hover:bg-red-500/20"
                  title="Bulk Delete"
                >
                  <HiOutlineTrash className="w-5 h-5" />
                </button>
              )}
              <button
                onClick={() => setSelectedSessions(new Set())}
                className="p-2 text-[var(--color-text-secondary)] bg-[var(--color-bg-tertiary)] rounded-xl transition"
                title="Clear"
              >
                <HiOutlineX className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="hidden md:block h-6 w-px bg-[var(--color-border)] shrink-0" />

          {/* Decision Buttons - Grid on mobile, horizontal on desktop */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:flex items-center gap-2 sm:gap-3 w-full md:w-auto">
            <button
              onClick={() => handleBulkDecision("REJECT")}
              disabled={decisionBusy || notifyBusy}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-red-500 bg-red-500/10 hover:bg-red-500/20 transition disabled:opacity-50 w-full md:w-auto"
            >
              Reject
            </button>
            <button
              onClick={() => handleBulkDecision("PENDING")}
              disabled={decisionBusy || notifyBusy}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-500 bg-gray-500/10 hover:bg-gray-500/20 transition disabled:opacity-50 w-full md:w-auto"
            >
              Pending
            </button>
            {canAdvance && (
              <button
                onClick={() => handleBulkDecision("ADVANCE")}
                disabled={decisionBusy || notifyBusy}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-green-500 bg-green-500/10 hover:bg-green-500/20 transition disabled:opacity-50 w-full md:w-auto"
              >
                Advance
              </button>
            )}
            <button
              onClick={() => handleBulkDecision("OFFER")}
              disabled={decisionBusy || notifyBusy}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-purple-500 bg-purple-500/10 hover:bg-purple-500/20 transition disabled:opacity-50 w-full md:w-auto"
            >
              Offer
            </button>
          </div>

          <div className="hidden md:block h-6 w-px bg-[var(--color-border)] shrink-0" />

          {/* Desktop-only Notify Candidates */}
          <button
            onClick={handleNotifyCandidates}
            disabled={notifyBusy || decisionBusy}
            className="hidden md:flex px-4 py-2 rounded-xl text-sm font-semibold text-blue-400 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 transition disabled:opacity-50 whitespace-nowrap shrink-0"
            title="Send a notification to selected candidates based on their current decision status"
          >
            {notifyBusy ? "Notifying…" : "📩 Notify Candidates"}
          </button>

          {isAdmin && (
            <button
              onClick={() => setShowBulkDeleteConfirm(true)}
              className="hidden md:flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-red-500 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 transition shrink-0"
              title="Delete all selected sessions"
            >
              <HiOutlineTrash className="w-5 h-5" />
              Bulk Delete
            </button>
          )}

          {/* Desktop-only Clear Selection */}
          <button
            onClick={() => setSelectedSessions(new Set())}
            className="hidden md:flex p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] rounded-lg transition shrink-0"
            title="Clear selection"
          >
            <HiOutlineX className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
