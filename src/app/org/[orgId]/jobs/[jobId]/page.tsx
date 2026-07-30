"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  HiOutlineArrowLeft,
  HiOutlinePlus,
  HiOutlineClipboardCheck,
  HiOutlineCalendar,
  HiOutlineUsers,
  HiOutlineCog,
  HiOutlineUserAdd,
  HiOutlineX,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineLink,
  HiOutlineSwitchVertical,
  HiOutlineTrash,
  HiOutlineShieldCheck,
  HiChevronDown,
  HiChevronUp,
  HiOutlinePencil,
} from "react-icons/hi";
import ConfirmModal from "@/components/ConfirmModal";
import { useAppSelector } from "@/store/hooks";
import {
  getJob,
  updateJobStatus,
  updateJobPipeline,
  removeInterviewFromPipeline,
  deleteJob,
  updateJob,
} from "@/lib/actions/job/actions";
import {
  listInterviews,
  createInterview,
  deleteInterview,
  updateInterview,
  updateInterviewStatus,
} from "@/lib/actions/interview/actions";
// No listOrgMembers import needed here anymore
import JobDetailSkeleton from "@/components/ui/Skeleton/JobDetailSkeleton";

interface JobDetail {
  id: string;
  title: string;
  description: string;
  department: string;
  location: string;
  remote: boolean;
  status: string;
  assignedManagers: string[];
  interviewCount: number;
  seniority: string;
  stageIds: string[];
}

const SENIORITY_LEVELS = [
  "Entry-Level",
  "Junior",
  "Mid-Level",
  "Senior",
  "Lead",
  "Staff",
  "Principal",
];

interface Interview {
  id: string;
  title: string;
  status: string;
  deliveryMethod: "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB";
  scheduledStart: string | null;
  scheduledEnd: string | null;
  candidateCount: number;
  createdAt: string | null;
}

interface OrgMember {
  uid: string;
  email: string;
  displayName: string;
  role: string;
}

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  SCHEDULED: "bg-blue-500/10 text-blue-500",
  COMPLETED: "bg-purple-500/10 text-purple-500",
  PAUSED: "bg-yellow-500/10 text-yellow-500",
  CLOSED: "bg-red-500/10 text-red-500",
  ARCHIVED: "bg-gray-500/10 text-gray-400",
};

type ConfirmTarget =
  | { type: "unassign"; uid: string; name: string }
  | { type: "statusJob"; newStatus: string }
  | { type: "statusInterview"; interviewId: string; newStatus: string }
  | { type: "deleteJob" }
  | { type: "deleteInterview"; id: string; title: string }
  | { type: "sortPipeline" };

export default function JobDetailPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;
  const currentRole = useAppSelector((s) => s.organization.currentRole);

  const [job, setJob] = useState<JobDetail | null>(null);
  const [pipelineInterviews, setPipelineInterviews] = useState<Interview[]>([]);
  const [standaloneInterviews, setStandaloneInterviews] = useState<Interview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateInterview, setShowCreateInterview] = useState(false);
  const [newInterviewTitle, setNewInterviewTitle] = useState("");
  const [newInterviewStart, setNewInterviewStart] = useState("");
  const [newInterviewEnd, setNewInterviewEnd] = useState("");
  const [newInterviewDelivery, setNewInterviewDelivery] = useState<"WEB" | "DESKTOP" | "AI_INTERVIEW_WEB">("DESKTOP");
  const [addToStage, setAddToStage] = useState(true);
  const [createBusy, setCreateBusy] = useState(false);
  const [pipelineBusy, setPipelineBusy] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(
    null,
  );
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [updatingInterviewId, setUpdatingInterviewId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editStart, setEditStart] = useState("");
  const [editEnd, setEditEnd] = useState("");

  // Job Edit Modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editJobDept, setEditJobDept] = useState("");
  const [editJobLocation, setEditJobLocation] = useState("");
  const [editJobDesc, setEditJobDesc] = useState("");
  const [editJobSeniority, setEditJobSeniority] = useState("");
  const [editJobRemote, setEditJobRemote] = useState(false);
  const [jobEditBusy, setJobEditBusy] = useState(false);

  // Advanced config state
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [cfgActiveModules, setCfgActiveModules] = useState<string[]>([
    "face",
    "object",
    "audio",
  ]);
  const [cfgForbiddenObjects, setCfgForbiddenObjects] = useState<string[]>([
    "cell phone",
    "book",
  ]);
  const [cfgConfidence, setCfgConfidence] = useState(0.5);
  const [cfgAudioEnabled, setCfgAudioEnabled] = useState(true);
  const [cfgNoiseSensitivity, setCfgNoiseSensitivity] = useState(0.01);
  const [cfgGazeSensitivity, setCfgGazeSensitivity] = useState(0.2);
  const [cfgFaceTimeout, setCfgFaceTimeout] = useState(1);
  const [cfgAlertCooldown, setCfgAlertCooldown] = useState(2);
  const [cfgDetectMultipleFaces, setCfgDetectMultipleFaces] = useState(true);
  const [cfgTimeLimit, setCfgTimeLimit] = useState(60);
  const [cfgShuffleOptions, setCfgShuffleOptions] = useState(false);
  const [cfgEnableFullscreenGuard, setCfgEnableFullscreenGuard] = useState(true);
  const [cfgEnableTabSwitchGuard, setCfgEnableTabSwitchGuard] = useState(true);
  const [cfgEnableCopyPasteGuard, setCfgEnableCopyPasteGuard] = useState(true);
  const [cfgEnableMouseLeaveGuard, setCfgEnableMouseLeaveGuard] = useState(true);
  const [cfgEnableContextMenuGuard, setCfgEnableContextMenuGuard] = useState(true);
  const [cfgWeights, setCfgWeights] = useState({
    multiple_faces: 0.8,
    no_face: 0.6,
    gaze: 0.5,
    audio: 0.7,
  });

  const AVAILABLE_FORBIDDEN_OBJECTS = [
    "cell phone",
    "book",
    "headphone",
    "headset",
    "tablet",
    "laptop",
    "smart watch",
  ];

  const toggleForbiddenObject = (obj: string) => {
    setCfgForbiddenObjects((prev) =>
      prev.includes(obj) ? prev.filter((o) => o !== obj) : [...prev, obj],
    );
  };

  const toggleModule = (mod: string) => {
    setCfgActiveModules((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod],
    );
  };

  const isAdmin = currentRole === "ORG_OWNER" || currentRole === "ORG_ADMIN";

  const loadData = async (silent: boolean = false) => {
    if (!silent) setIsLoading(true);
    else setIsRevalidating(true);

    const [jobRes, intRes] = await Promise.all([
      getJob(orgId, jobId),
      listInterviews(orgId, jobId),
    ]);
    if (jobRes.success && jobRes.data) setJob(jobRes.data);
    else if (!silent) {
       // Only navigate away if not silent and it's a hard fail
       toast.error(jobRes.error ?? "Job not found");
       router.push(`/org/${orgId}/jobs`);
       return;
    }
    
    if (intRes.success && intRes.data) {
      setPipelineInterviews(intRes.data.pipeline);
      setStandaloneInterviews(intRes.data.standalone);
    }
    
    setIsLoading(false);
    setIsRevalidating(false);
  };

  const formatDateRange = (startStr: string | null, endStr: string | null) => {
    if (!startStr) return "Not scheduled";
    const start = new Date(startStr);
    const end = endStr ? new Date(endStr) : null;

    const dateOptions: Intl.DateTimeFormatOptions = {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    };
    const timeOptions: Intl.DateTimeFormatOptions = {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    };

    const startDate = start.toLocaleDateString("en-IN", dateOptions);
    const startTime = start.toLocaleTimeString("en-IN", timeOptions);

    if (!end) return `${startDate}, ${startTime}`;

    const endDate = end.toLocaleDateString("en-IN", dateOptions);
    const endTime = end.toLocaleTimeString("en-IN", timeOptions);

    if (startDate === endDate) {
      return `${startDate}, ${startTime} - ${endTime}`;
    }
    return `${startDate}, ${startTime} - ${endDate}, ${endTime}`;
  };

  const sortInterviews = (interviews: Interview[]) => {
    return [...interviews].sort((a, b) => {
      const dateA = a.scheduledStart ? new Date(a.scheduledStart).getTime() : 0;
      const dateB = b.scheduledStart ? new Date(b.scheduledStart).getTime() : 0;
      
      if (dateA !== dateB) return dateA - dateB;

      // Tiebreaker: Sort by creation time if scheduled time is identical
      const createA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const createB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return createA - createB;
    });
  };

  useEffect(() => {
    loadData();
  }, [orgId, jobId]);

  const handleStatusChange = async (newStatus: string) => {
    setConfirmTarget({ type: "statusJob", newStatus });
  };

  const handleInterviewStatusToggle = (interviewId: string, newStatus: string) => {
    setConfirmTarget({ type: "statusInterview", interviewId, newStatus });
  };

  // The ONLY place destructive server actions are called
  const executeConfirmedAction = async () => {
    if (!confirmTarget) return;
    setConfirmBusy(true);

    if (confirmTarget.type === "unassign") {
      // Intentionally left empty as unassigned state is removed from this page
    } else if (confirmTarget.type === "statusJob") {
      const res = await updateJobStatus(orgId, jobId, confirmTarget.newStatus as any);
      if (res.success) {
        toast.success(`Job status updated to ${confirmTarget.newStatus}`);
        sessionStorage.setItem("jobsListStale", "true");
        loadData();
      } else {
        toast.error(res.error ?? "Failed to update job status");
      }
    } else if (confirmTarget.type === "deleteJob") {
      const res = await deleteJob(orgId, jobId);
      if (res.success) {
        toast.success("Job deleted");
        sessionStorage.setItem("jobsListStale", "true");
        router.push(`/org/${orgId}/jobs`);
        return; // Navigation handled
      } else {
        toast.error(res.error ?? "Failed to delete job");
      }
    } else if (confirmTarget.type === "deleteInterview") {
      // Optimistic delete
      const deletedId = confirmTarget.id;
      setPipelineInterviews((prev) => prev.filter((iv) => iv.id !== deletedId));
      setStandaloneInterviews((prev) => prev.filter((iv) => iv.id !== deletedId));
      setJob((prev) => prev ? { 
        ...prev, 
        stageIds: (prev.stageIds ?? []).filter((id) => id !== deletedId),
        interviewCount: Math.max(0, (prev.interviewCount ?? 1) - 1)
      } : null);

      const res = await deleteInterview(orgId, jobId, confirmTarget.id);
      if (res.success) {
        toast.success("Interview deleted");
        // No loadData() called; UI is already updated
      } else {
        toast.error(res.error ?? "Failed to delete interview");
        loadData(); // Restore from server on failure
      }
    } else if (confirmTarget.type === "statusInterview") {
      setUpdatingInterviewId(confirmTarget.interviewId);
      const res = await updateInterviewStatus(orgId, jobId, confirmTarget.interviewId, confirmTarget.newStatus as any);
      if (res.success) {
        toast.success("Interview status updated");
        await loadData(true); // Silent reload
      } else {
        toast.error(res.error ?? "Failed to update interview status");
      }
      setUpdatingInterviewId(null);
    } else if (confirmTarget.type === "sortPipeline") {
      const sorted = sortInterviews(pipelineInterviews);
      setPipelineInterviews(sorted);
      const newIds = sorted.map((iv) => iv.id);
      setJob((prev) => (prev ? { ...prev, stageIds: newIds } : null));

      setPipelineBusy(true);
      const res = await updateJobPipeline(orgId, jobId, newIds);
      if (res.success) {
        toast.success("Pipeline sorted chronologically");
      } else {
        toast.error(res.error ?? "Failed to save sorted order");
        loadData();
      }
      setPipelineBusy(false);
    }

    setConfirmBusy(false);
    setConfirmTarget(null);
  };

  const handleStartEdit = (iv: Interview) => {
    setEditingId(iv.id);
    setEditTitle(iv.title);
    setEditStart(iv.scheduledStart || "");
    setEditEnd(iv.scheduledEnd || "");
  };

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  const handleSaveEdit = async (interviewId: string) => {
    if (!editTitle.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!editStart || !editEnd) {
      toast.error("Dates are required");
      return;
    }
    const start = new Date(editStart);
    const end = new Date(editEnd);
    if (end <= start) {
      toast.error("End date must be after start date");
      return;
    }

    setUpdatingInterviewId(interviewId);
    
    // Find current interview to check if it's in pipeline
    const isPipeline = pipelineInterviews.some((iv) => iv.id === interviewId);
    const original = [...pipelineInterviews, ...standaloneInterviews].find((iv) => iv.id === interviewId);

    // Optimistic Update
    const updatedIv: Interview = {
      ...original!,
      title: editTitle.trim(),
      scheduledStart: editStart,
      scheduledEnd: editEnd,
    };

    if (isPipeline) {
      const updatedPipeline = pipelineInterviews.map((iv) => (iv.id === interviewId ? updatedIv : iv));
      setPipelineInterviews(updatedPipeline);
      // Check if order changed for stage_ids
      const newIds = updatedPipeline.map((iv) => iv.id);
      const oldIds = pipelineInterviews.map((iv) => iv.id);
      if (JSON.stringify(newIds) !== JSON.stringify(oldIds)) {
        setJob((prev) => prev ? { ...prev, stageIds: newIds } : null);
        // We'll call updateJobPipeline silently after updateInterview
      }
    } else {
      setStandaloneInterviews(
        standaloneInterviews.map((iv) => (iv.id === interviewId ? updatedIv : iv))
      );
    }

    setEditingId(null);

    const res = await updateInterview(orgId, jobId, interviewId, {
      title: editTitle.trim(),
      scheduled_start: editStart,
      scheduled_end: editEnd,
    });

    if (res.success) {
      toast.success("Interview updated");
      if (isPipeline) {
        // No auto-sync needed here as we want to preserve manual order
      }
    } else {
      toast.error(res.error ?? "Failed to update");
      loadData(); // Rollback
    }

    setUpdatingInterviewId(null);
  };

  const handleCreateInterview = async () => {
    if (!newInterviewTitle.trim()) {
      toast.error("Title is required");
      return;
    }
    if (!newInterviewStart || !newInterviewEnd) {
      toast.error("Start and end dates are required");
      return;
    }
    if (new Date(newInterviewEnd) <= new Date(newInterviewStart)) {
      toast.error("Scheduled end must be after scheduled start");
      return;
    }
    setCreateBusy(true);
    const result = await createInterview(orgId, jobId, {
      title: newInterviewTitle.trim(),
      delivery_method: newInterviewDelivery,
      scheduled_start: newInterviewStart,
      scheduled_end: newInterviewEnd,
      addToStage,
      config: {
        active_modules: cfgActiveModules,
        detect_multiple_faces: cfgDetectMultipleFaces,
        forbidden_objects: cfgForbiddenObjects,
        confidence_threshold: cfgConfidence,
        audio_enabled: cfgActiveModules.includes("audio") ? (newInterviewDelivery === "WEB" ? true : cfgAudioEnabled) : false,
        noise_sensitivity: cfgNoiseSensitivity,
        gaze_sensitivity: cfgGazeSensitivity,
        face_absence_timeout: cfgFaceTimeout,
        alert_cooldown: cfgAlertCooldown,
        time_limit_minutes: cfgTimeLimit,
        shuffle_options: cfgShuffleOptions,
        enable_fullscreen_guard: cfgEnableFullscreenGuard,
        enable_tab_switch_guard: cfgEnableTabSwitchGuard,
        enable_copy_paste_guard: cfgEnableCopyPasteGuard,
        enable_mouseleave_guard: cfgEnableMouseLeaveGuard,
        enable_context_menu_guard: cfgEnableContextMenuGuard,
        risk_weights: cfgWeights,
      },
    });

    if (result.success && result.data) {
      toast.success("Interview created");
      const newIv: Interview = {
        id: result.data.interviewId,
        title: newInterviewTitle.trim(),
        status: "SCHEDULED",
        deliveryMethod: newInterviewDelivery,
        scheduledStart: newInterviewStart,
        scheduledEnd: newInterviewEnd,
        candidateCount: 0,
        createdAt: new Date().toISOString(),
      };

      if (addToStage) {
        const updatedPipeline = [...pipelineInterviews, newIv];
        setPipelineInterviews(updatedPipeline);
        setJob((prev) => prev ? { 
          ...prev, 
          stageIds: updatedPipeline.map(iv => iv.id),
          interviewCount: (prev.interviewCount ?? 0) + 1
        } : null);

        // Sync pipeline order (server action createInterview already appends it, 
        // but we might need to re-sort if the date places it elsewhere)
        const newIds = updatedPipeline.map(iv => iv.id);
        await updateJobPipeline(orgId, jobId, newIds);
      } else {
        setStandaloneInterviews((prev) => sortInterviews([...prev, newIv]));
        setJob((prev) => prev ? { 
          ...prev, 
          interviewCount: (prev.interviewCount ?? 0) + 1
        } : null);
      }

      sessionStorage.setItem("jobsListStale", "true");
      setShowCreateInterview(false);
      setNewInterviewTitle("");
      setNewInterviewStart("");
      setNewInterviewEnd("");
      setShowAdvanced(false);
    } else {
      toast.error(result.error ?? "Failed");
    }
    setCreateBusy(false);
  };

  const handleStartEditJob = () => {
    if (!job) return;
    setEditJobTitle(job.title);
    setEditJobDept(job.department || "");
    setEditJobLocation(job.location || "");
    setEditJobDesc(job.description || "");
    setEditJobSeniority(job.seniority || "Mid-Level");
    setEditJobRemote(job.remote);
    setShowEditModal(true);
  };

  const handleSaveJobEdit = async () => {
    if (!editJobTitle.trim() || !editJobDesc.trim()) {
      toast.error("Title and Description are required");
      return;
    }
    setJobEditBusy(true);
    const result = await updateJob(orgId, jobId, {
      title: editJobTitle.trim(),
      description: editJobDesc.trim(),
      seniority: editJobSeniority,
      department: editJobDept.trim(),
      location: editJobLocation.trim(),
      remote: editJobRemote,
    });

    if (result.success && result.data) {
      toast.success("Job updated");
      setJob(result.data); // Reactive update
      setShowEditModal(false);
      // Sync list page cache if needed
      sessionStorage.setItem("jobsListStale", "true");
    } else {
      toast.error(result.error ?? "Failed to update job");
    }
    setJobEditBusy(false);
  };

  const handleMoveStage = async (interviewId: string, direction: "up" | "down") => {
    const currentIds = pipelineInterviews.map((iv) => iv.id);
    const idx = currentIds.indexOf(interviewId);
    if (idx === -1) return;
    const newIds = [...currentIds];
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= newIds.length) return;
    [newIds[idx], newIds[swapIdx]] = [newIds[swapIdx], newIds[idx]];

    // Optimistic update
    const reordered = newIds.map((id) => pipelineInterviews.find((iv) => iv.id === id)!);
    setPipelineInterviews(reordered);
    setJob((prev) => prev ? { ...prev, stageIds: newIds } : null);

    setPipelineBusy(true);
    const res = await updateJobPipeline(orgId, jobId, newIds);
    if (!res.success) {
      toast.error(res.error ?? "Failed to reorder pipeline");
      loadData(); // restore from server on failure
    }
    setPipelineBusy(false);
  };

  const handleRemoveFromPipeline = async (interviewId: string) => {
    // Optimistic: immediately move the interview to standalone
    const removed = pipelineInterviews.find((iv) => iv.id === interviewId);
    if (!removed) return;
    setPipelineInterviews((prev) => prev.filter((iv) => iv.id !== interviewId));
    setStandaloneInterviews((prev) =>
      [...prev, removed].sort((a, b) =>
        (a.scheduledStart ?? "").localeCompare(b.scheduledStart ?? ""),
      ),
    );
    setJob((prev) => prev ? { ...prev, stageIds: (prev.stageIds ?? []).filter(id => id !== interviewId) } : null);

    setPipelineBusy(true);
    const res = await removeInterviewFromPipeline(orgId, jobId, interviewId);
    if (res.success) {
      toast.success("Removed from pipeline");
      sessionStorage.setItem("jobsListStale", "true");
    } else {
      toast.error(res.error ?? "Failed to remove");
      loadData(); // restore truth from server
    }
    setPipelineBusy(false);
  };

  const handleAddToPipeline = async (interviewId: string) => {
    // Optimistic: immediately move the interview to pipeline
    const added = standaloneInterviews.find((iv) => iv.id === interviewId);
    if (!added) return;

    if (added.status !== "ACTIVE" && added.status !== "SCHEDULED") {
      toast.error(`Cannot add "${added.title}" to the pipeline. Set it to Active or Scheduled first.`);
      return;
    }

    setStandaloneInterviews((prev) => prev.filter((iv) => iv.id !== interviewId));
    setPipelineInterviews((prev) => [...prev, added]);

    const newIds = [...pipelineInterviews.map((iv) => iv.id), interviewId];
    setJob((prev) => prev ? { ...prev, stageIds: newIds } : null);

    setPipelineBusy(true);
    const res = await updateJobPipeline(orgId, jobId, newIds);
    if (res.success) {
      toast.success("Added to pipeline");
      sessionStorage.setItem("jobsListStale", "true");
    } else {
      toast.error(res.error ?? "Failed to add to pipeline");
      loadData(); // restore truth from server
    }
    setPipelineBusy(false);
  };

  if (isLoading || !job) {
    return <JobDetailSkeleton />;
  }

  return (
    <div>
      {/* Back + Header */}
      <button
        onClick={() => router.push(`/org/${orgId}/jobs`)}
        className="flex items-center gap-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition mb-6"
      >
        <HiOutlineArrowLeft className="w-4 h-4" />
        Back to Jobs
      </button>

      <div className="flex items-start justify-between mb-2">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">
            {job.title}
          </h1>
          <div className="flex items-center gap-2 mt-1 flex-wrap">
            <span className="px-2 py-0.5 rounded-lg bg-[var(--color-bg-tertiary)] text-[var(--color-text)] text-[10px] font-bold uppercase tracking-wider border border-[var(--color-border)]">
              {job.seniority}
            </span>
            <p className="text-[var(--color-text-secondary)]">
              {[job.department, job.location, job.remote && "Remote"]
                .filter(Boolean)
                .join(" · ") || "No details"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {/* Status Badge (Public/Static) */}
          <span
            className={`px-3 py-1.5 rounded-xl text-[10px] font-bold tracking-wider uppercase border border-transparent ${
              statusColors[job.status] ?? statusColors.DRAFT
            }`}
          >
            {job.status}
          </span>
          
          {isAdmin && (
            <div className="flex items-center gap-2">
              {/* Status Select */}
              <div className="relative inline-block group/jobstatus">
                <select
                  value={job.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className="appearance-none h-[38px] py-1.5 pl-3 pr-8 rounded-xl text-xs font-bold border border-[var(--color-border)] cursor-pointer focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all bg-[var(--color-bg-secondary)] text-[var(--color-text)] hover:border-[var(--color-primary)]/40 min-w-[105px] text-left"
                >
                  <option value="DRAFT">Draft</option>
                  <option value="ACTIVE">Active</option>
                  <option value="PAUSED">Paused</option>
                  <option value="CLOSED">Closed</option>
                </select>
                <HiChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)] pointer-events-none group-hover/jobstatus:text-[var(--color-text)] transition-colors" />
              </div>

              {/* Edit Button */}
              <button
                onClick={handleStartEditJob}
                className="flex items-center justify-center w-[38px] h-[38px] rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary)]/30 transition shadow-sm"
                title="Edit Job Details"
              >
                <HiOutlinePencil className="w-5 h-5" />
              </button>

              {/* Delete Button */}
              <button
                onClick={() => setConfirmTarget({ type: "deleteJob" })}
                className="flex items-center justify-center w-[38px] h-[38px] rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-red-400 hover:text-red-500 hover:bg-red-500/10 hover:border-red-500/30 transition shadow-sm"
                title="Delete Job"
              >
                <HiOutlineTrash className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Hiring Team Section */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 transition-all hover:border-[var(--color-primary)]/20 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)] shrink-0">
            <HiOutlineUsers className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-0.5">
              Hiring Team
            </h2>
            <p className="text-[var(--color-text)] text-sm font-medium">
              Manage the hiring managers and team members assigned to this job.
            </p>
          </div>
        </div>
        <button
          onClick={() => router.push(`/org/${orgId}/jobs/${jobId}/managers`)}
          className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-bold text-[var(--color-text)] hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-bg-tertiary)] transition-all group shrink-0 shadow-sm"
        >
          <HiOutlineUserAdd className="w-4 h-4 text-[var(--color-text-secondary)] group-hover:text-[var(--color-primary)] transition" />
          Hiring Team
        </button>
      </div>

      {/* Description */}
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

      {/* Interviews Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="text-lg font-semibold text-[var(--color-text)]">
            Interviews ({pipelineInterviews.length + standaloneInterviews.length})
          </h2>
          {pipelineInterviews.length > 0 && (
            <span className="flex items-center gap-1.5 text-xs text-[var(--color-primary)] bg-[var(--color-primary)]/10 px-2.5 py-1 rounded-full border border-[var(--color-primary)]/20 font-medium">
              <HiOutlineSwitchVertical className="w-3 h-3" />
              {pipelineInterviews.length}-stage pipeline
            </span>
          )}
        </div>
        {isAdmin && (
          <button
            onClick={() => {
              setAddToStage(pipelineInterviews.length > 0);
              setShowCreateInterview(true);
            }}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold text-sm hover:from-indigo-600 hover:to-violet-700 transition w-full sm:w-auto shadow-md"
          >
            <HiOutlinePlus className="w-4 h-4" />
            New Interview
          </button>
        )}
      </div>

      {pipelineInterviews.length === 0 && standaloneInterviews.length === 0 ? (
        <div className="text-center py-12 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl">
          <HiOutlineClipboardCheck className="w-10 h-10 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-50" />
          <p className="text-[var(--color-text-secondary)]">No interviews yet</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* ── Pipeline Section ── */}
          {pipelineInterviews.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider flex items-center gap-2">
                  <HiOutlineSwitchVertical className="w-3.5 h-3.5" />
                  Interview Pipeline
                </p>
                {isAdmin && pipelineInterviews.length > 1 && (
                  <button
                    onClick={() => setConfirmTarget({ type: "sortPipeline" })}
                    className="flex items-center gap-1.5 text-[10px] font-bold text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 px-2 py-1 rounded-lg transition"
                    title="Sort all pipeline stages by their start date"
                  >
                    <HiOutlineSwitchVertical className="w-3 h-3" />
                    SORT BY DATE
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {pipelineInterviews.map((iv, idx) => (
                  <div key={iv.id} className="relative flex items-stretch gap-2">
                    {/* Stage index badge */}
                    <div className="flex flex-col items-center gap-0.5 shrink-0">
                      <span className="flex items-center justify-center w-7 h-7 rounded-full bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-xs font-bold border border-[var(--color-primary)]/20">
                        {idx + 1}
                      </span>
                      {idx < pipelineInterviews.length - 1 && (
                        <span className="w-px flex-1 bg-[var(--color-primary)]/20 my-0.5" />
                      )}
                    </div>
                    {/* Card */}
                    <div
                      className={`flex-1 bg-[var(--color-bg-secondary)] border ${
                        editingId === iv.id ? "border-[var(--color-primary)]" : "border-[var(--color-border)]"
                      } rounded-2xl p-4 flex items-center justify-between hover:border-[var(--color-primary)]/40 transition group cursor-pointer`}
                      onClick={() =>
                        editingId !== iv.id && router.push(`/org/${orgId}/jobs/${jobId}/interviews/${iv.id}`)
                      }
                    >
                      <div className="flex-1">
                        {editingId === iv.id ? (
                          <div className="space-y-3 pr-4" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-semibold text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)]/50 focus:outline-none"
                              placeholder="Interview Title"
                              autoFocus
                            />
                            <div className="flex flex-col sm:flex-row gap-2">
                              <div className="flex-1">
                                <label className="block text-[10px] uppercase font-bold text-[var(--color-text-secondary)] mb-1">Start</label>
                                <input
                                  type="datetime-local"
                                  value={editStart}
                                  onChange={(e) => setEditStart(e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-xs text-[var(--color-text)] focus:outline-none"
                                />
                              </div>
                              <div className="flex-1">
                                <label className="block text-[10px] uppercase font-bold text-[var(--color-text-secondary)] mb-1">End</label>
                                <input
                                  type="datetime-local"
                                  value={editEnd}
                                  onChange={(e) => setEditEnd(e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-xs text-[var(--color-text)] focus:outline-none"
                                />
                              </div>
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                onClick={() => handleSaveEdit(iv.id)}
                                disabled={updatingInterviewId === iv.id}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-bold hover:opacity-90 transition disabled:opacity-50"
                              >
                                {updatingInterviewId === iv.id ? "Saving..." : "Save"}
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] text-xs font-bold hover:bg-[var(--color-bg-tertiary)] transition"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition text-sm flex items-center gap-2">
                                {iv.title}
                                <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold tracking-wider uppercase border border-[var(--color-border)] text-[var(--color-text-secondary)] bg-[var(--color-bg-tertiary)]">
                                  {iv.deliveryMethod}
                                </span>
                              </h3>
                              {isAdmin && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartEdit(iv);
                                  }}
                                  className="p-1 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 opacity-0 group-hover:opacity-100 transition"
                                  title="Edit title and dates"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                  </svg>
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-4 text-xs text-[var(--color-text-secondary)]">
                              {iv.scheduledStart && (
                                <span className="flex items-center gap-1">
                                  <HiOutlineCalendar className="w-3 h-3" />
                                  {formatDateRange(iv.scheduledStart, iv.scheduledEnd)}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <HiOutlineUsers className="w-3 h-3" />
                                {iv.candidateCount} candidate{iv.candidateCount !== 1 ? "s" : ""}
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {isAdmin ? (
                          <div className="flex items-center gap-2">
                             <div className="relative inline-block group/ivstatus">
                               <select
                                 disabled={updatingInterviewId === iv.id}
                                 value={iv.status}
                                 onChange={(e) => handleInterviewStatusToggle(iv.id, e.target.value)}
                                 className={`appearance-none py-1.5 pl-3 pr-8 rounded-xl text-xs font-bold border border-[var(--color-border)] cursor-pointer focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all bg-[var(--color-bg)] text-[var(--color-text)] hover:border-[var(--color-primary)]/40 min-w-[110px] text-left disabled:opacity-50 ${
                                   statusColors[iv.status]?.split(" ").slice(1, 2).join(" ") ?? "text-gray-400"
                                 }`}
                               >
                                 <option value="DRAFT" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Draft</option>
                                 <option value="SCHEDULED" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Scheduled</option>
                                 <option value="ACTIVE" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Active</option>
                                 <option value="COMPLETED" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Completed</option>
                                 <option value="ARCHIVED" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Archived</option>
                               </select>
                               <HiChevronDown className={`absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 pointer-events-none opacity-60 group-hover/ivstatus:opacity-100 transition ${
                                 statusColors[iv.status]?.split(" ").slice(1, 2).join(" ") ?? "text-gray-400"
                               }`} />
                             </div>
                             {updatingInterviewId === iv.id && (
                               <svg className="animate-spin h-4 w-4 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none">
                                 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                               </svg>
                             )}
                          </div>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              statusColors[iv.status] ?? statusColors.DRAFT
                            }`}
                          >
                            {iv.status}
                          </span>
                        )}
                      </div>
                    </div>
                    {/* Action Panels */}
                    {isAdmin && (
                      <>
                        {/* Desktop Side Panel */}
                        <div className="hidden sm:flex flex-col border-l border-[var(--color-border)] ml-1 pl-1 gap-1 shrink-0">
                          <div className="flex flex-col gap-1 items-center justify-center h-full">
                             <button
                               onClick={() => handleMoveStage(iv.id, "up")}
                               disabled={idx === 0 || pipelineBusy}
                               className="p-1 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-30 transition"
                               title="Move up"
                             >
                               <HiChevronUp className="w-4 h-4" />
                             </button>
                             <button
                               onClick={() => handleRemoveFromPipeline(iv.id)}
                               className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition"
                               title="Remove from Pipeline"
                             >
                               <HiOutlineX className="w-4 h-4" />
                             </button>
                             <button
                               onClick={() => handleMoveStage(iv.id, "down")}
                               disabled={idx === pipelineInterviews.length - 1 || pipelineBusy}
                               className="p-1 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-30 transition"
                               title="Move down"
                             >
                               <HiChevronDown className="w-4 h-4" />
                             </button>
                            <button
                              onClick={() =>
                                setConfirmTarget({
                                  type: "deleteInterview",
                                  id: iv.id,
                                  title: iv.title,
                                })
                              }
                              className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 transition"
                              title="Delete Interview"
                            >
                              <HiOutlineTrash className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Mobile Overlay Actions */}
                         <div className="sm:hidden absolute right-2 top-2 flex items-center gap-1">
                           <button
                             onClick={(e) => { e.stopPropagation(); handleMoveStage(iv.id, "up"); }}
                             disabled={idx === 0 || pipelineBusy}
                             className="p-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)] disabled:opacity-30"
                           >
                             <HiChevronUp className="w-4 h-4" />
                           </button>
                           <button
                             onClick={(e) => { e.stopPropagation(); handleRemoveFromPipeline(iv.id); }}
                             className="p-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-red-400 shadow-sm"
                             title="Remove from Pipeline"
                           >
                             <HiOutlineX className="w-4 h-4" />
                           </button>
                           <button
                             onClick={(e) => { e.stopPropagation(); handleMoveStage(iv.id, "down"); }}
                             disabled={idx === pipelineInterviews.length - 1 || pipelineBusy}
                             className="p-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)] disabled:opacity-30"
                           >
                             <HiChevronDown className="w-4 h-4" />
                           </button>
                           <button
                             onClick={(e) => {
                               e.stopPropagation();
                               setConfirmTarget({
                                 type: "deleteInterview",
                                 id: iv.id,
                                 title: iv.title,
                               });
                             }}
                             className="p-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-red-500 shadow-sm"
                             title="Delete Interview"
                           >
                             <HiOutlineTrash className="w-4 h-4" />
                           </button>
                         </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Standalone Section ── */}
          {standaloneInterviews.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
                Standalone Interviews
              </p>
              <div className="space-y-3">
                {standaloneInterviews.map((iv) => (
                  <div key={iv.id} className="relative group">
                    <div
                      className={`w-full bg-[var(--color-bg-secondary)] border ${
                        editingId === iv.id ? "border-[var(--color-primary)]" : "border-[var(--color-border)]"
                      } rounded-2xl p-4 flex items-center justify-between hover:border-[var(--color-primary)]/40 transition group cursor-pointer`}
                      onClick={() =>
                        editingId !== iv.id && router.push(`/org/${orgId}/jobs/${jobId}/interviews/${iv.id}`)
                      }
                    >
                      <div className="flex-1">
                        {editingId === iv.id ? (
                          <div className="space-y-3 pr-4" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-sm font-semibold text-[var(--color-text)] focus:ring-2 focus:ring-[var(--color-primary)]/50 focus:outline-none"
                              placeholder="Interview Title"
                              autoFocus
                            />
                            <div className="flex flex-col sm:flex-row gap-2">
                              <div className="flex-1">
                                <label className="block text-[10px] uppercase font-bold text-[var(--color-text-secondary)] mb-1">Start</label>
                                <input
                                  type="datetime-local"
                                  value={editStart}
                                  onChange={(e) => setEditStart(e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-xs text-[var(--color-text)] focus:outline-none"
                                />
                              </div>
                              <div className="flex-1">
                                <label className="block text-[10px] uppercase font-bold text-[var(--color-text-secondary)] mb-1">End</label>
                                <input
                                  type="datetime-local"
                                  value={editEnd}
                                  onChange={(e) => setEditEnd(e.target.value)}
                                  className="w-full px-2 py-1 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-xs text-[var(--color-text)] focus:outline-none"
                                />
                              </div>
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                onClick={() => handleSaveEdit(iv.id)}
                                disabled={updatingInterviewId === iv.id}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-bold hover:opacity-90 transition disabled:opacity-50"
                              >
                                {updatingInterviewId === iv.id ? "Saving..." : "Save"}
                              </button>
                              <button
                                onClick={handleCancelEdit}
                                className="px-3 py-1.5 rounded-lg border border-[var(--color-border)] text-[var(--color-text-secondary)] text-xs font-bold hover:bg-[var(--color-bg-tertiary)] transition"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition text-sm flex items-center gap-2">
                                {iv.title}
                                <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold tracking-wider uppercase border border-[var(--color-border)] text-[var(--color-text-secondary)] bg-[var(--color-bg-tertiary)]">
                                  {iv.deliveryMethod}
                                </span>
                              </h3>
                              {isAdmin && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartEdit(iv);
                                  }}
                                  className="p-1 rounded-md text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 opacity-0 group-hover:opacity-100 transition"
                                  title="Edit title and dates"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                  </svg>
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-4 text-xs text-[var(--color-text-secondary)]">
                              {iv.scheduledStart && (
                                <span className="flex items-center gap-1">
                                  <HiOutlineCalendar className="w-3 h-3" />
                                  {formatDateRange(iv.scheduledStart, iv.scheduledEnd)}
                                </span>
                              )}
                              <span className="flex items-center gap-1">
                                <HiOutlineUsers className="w-3 h-3" />
                                {iv.candidateCount} candidate{iv.candidateCount !== 1 ? "s" : ""}
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {isAdmin ? (
                          <div className="flex items-center gap-2">
                             <div className="relative inline-block group/ivstandalone">
                               <select
                                 disabled={updatingInterviewId === iv.id}
                                 value={iv.status}
                                 onChange={(e) => handleInterviewStatusToggle(iv.id, e.target.value)}
                                 className={`appearance-none py-1.5 pl-3 pr-8 rounded-xl text-xs font-bold border border-[var(--color-border)] cursor-pointer focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all bg-[var(--color-bg)] text-[var(--color-text)] hover:border-[var(--color-primary)]/40 min-w-[110px] text-left disabled:opacity-50 ${
                                   statusColors[iv.status]?.split(" ").slice(1, 2).join(" ") ?? "text-gray-400"
                                 }`}
                               >
                                 <option value="DRAFT" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Draft</option>
                                 <option value="SCHEDULED" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Scheduled</option>
                                 <option value="ACTIVE" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Active</option>
                                 <option value="COMPLETED" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Completed</option>
                                 <option value="ARCHIVED" className="bg-[var(--color-bg-secondary)] text-[var(--color-text)]">Archived</option>
                               </select>
                               <HiChevronDown className={`absolute right-2 top-1/2 -translate-y-1/2 w-3 h-3 pointer-events-none opacity-60 group-hover/ivstandalone:opacity-100 transition ${
                                 statusColors[iv.status]?.split(" ").slice(1, 2).join(" ") ?? "text-gray-400"
                               }`} />
                             </div>
                             {updatingInterviewId === iv.id && (
                               <svg className="animate-spin h-4 w-4 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none">
                                 <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                 <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                               </svg>
                             )}
                          </div>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              statusColors[iv.status] ?? statusColors.DRAFT
                            }`}
                          >
                            {iv.status}
                          </span>
                        )}

                        {/* Standalone Action Panel (Integrated flex) */}
                        {isAdmin && (
                          <div className="flex border-l border-[var(--color-border)] ml-3 pl-3 gap-1.5 shrink-0 items-center">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddToPipeline(iv.id);
                              }}
                              className="p-1.5 rounded-lg text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 transition"
                              title="Add to recruitment pipeline"
                            >
                              <HiOutlineLink className="w-5 h-5" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmTarget({
                                  type: "deleteInterview",
                                  id: iv.id,
                                  title: iv.title,
                                });
                              }}
                              className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 transition"
                              title="Delete Interview"
                            >
                              <HiOutlineTrash className="w-5 h-5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Interview — Full-Screen Modal */}
      {showCreateInterview && (
        <div className="fixed inset-0 z-50 bg-[var(--color-bg)] flex flex-col">
          {/* ── Sticky Header ── */}
          <div className="shrink-0 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-6 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-[var(--color-text)]">
                Create Interview
              </h2>
              <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">
                Configure your proctored interview session
              </p>
            </div>
            <button
              onClick={() => {
                setShowCreateInterview(false);
                setShowAdvanced(false);
              }}
              className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition"
            >
              <HiOutlineX className="w-5 h-5" />
            </button>
          </div>

          {/* ── Scrollable Body ── */}
          <div className="flex-1 overflow-y-auto p-6">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* ── Left Column: Basic Info ── */}
              <div className="space-y-5">
                <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
                    Basic Information
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                        Interview Title *
                      </label>
                      <input
                        type="text"
                        value={newInterviewTitle}
                        onChange={(e) => setNewInterviewTitle(e.target.value)}
                        placeholder="e.g. Technical Screening"
                        className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] placeholder:text-[var(--color-text-secondary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                        Delivery Method
                      </label>
                      <select
                        value={newInterviewDelivery}
                        onChange={(e) => setNewInterviewDelivery(e.target.value as "WEB" | "DESKTOP" | "AI_INTERVIEW_WEB")}
                        className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition font-medium"
                      >
                        <option value="DESKTOP">Flutter Desktop App</option>
                        <option value="WEB">Web Browser (Coding Test)</option>
                        <option value="AI_INTERVIEW_WEB">AI Conversational Voice (Web Browser)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                          Scheduled Start
                        </label>
                        <input
                          type="datetime-local"
                          value={newInterviewStart}
                          onChange={(e) => setNewInterviewStart(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                          Scheduled End
                        </label>
                        <input
                          type="datetime-local"
                          value={newInterviewEnd}
                          onChange={(e) => setNewInterviewEnd(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] focus:border-transparent transition"
                        />
                      </div>
                    </div>
                  </div>
                </div>
                {/* Detection Modules Card */}
                <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5">
                  <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
                    Detection Modules
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {["face", "gaze", "object", "audio"].map((mod) => (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => toggleModule(mod)}
                        className={`px-4 py-2 rounded-xl text-sm font-medium border-2 transition ${
                          cfgActiveModules.includes(mod)
                            ? "bg-[var(--color-primary)]/10 border-[var(--color-primary)]/40 text-[var(--color-primary)]"
                            : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
                        }`}
                      >
                        {mod.charAt(0).toUpperCase() + mod.slice(1)} Detection
                      </button>
                    ))}
                  </div>
                </div>

                {/* Forbidden Objects Card */}
                <div className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 transition-all ${
                  !cfgActiveModules.includes("object")
                    ? "opacity-40 grayscale pointer-events-none select-none"
                    : ""
                }`}>
                  <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
                    Forbidden Objects
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {AVAILABLE_FORBIDDEN_OBJECTS.map((obj) => (
                      <button
                        key={obj}
                        type="button"
                        onClick={() => toggleForbiddenObject(obj)}
                        className={`px-4 py-2 rounded-xl text-sm font-medium border-2 transition ${
                          cfgForbiddenObjects.includes(obj)
                            ? "bg-red-500/10 border-red-500/40 text-red-500"
                            : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
                        }`}
                      >
                        {obj}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* ── Right Column: Detection Config ── */}
              <div className="space-y-5">
                {/* Confidence Threshold */}
                <div className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 transition-all ${!cfgActiveModules.includes("object") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}>
                  <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
                    Object Detection
                  </h3>
                  <div className="flex justify-between mb-2">
                    <span className="text-sm text-[var(--color-text)]">
                      Confidence Threshold
                    </span>
                    <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                      {(cfgConfidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.3"
                    max="0.9"
                    step="0.05"
                    value={cfgConfidence}
                    disabled={!cfgActiveModules.includes("object")}
                    onChange={(e) =>
                      setCfgConfidence(parseFloat(e.target.value))
                    }
                    className="w-full accent-[var(--color-primary)]"
                  />
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                    Higher values reduce false positives but may miss some
                    violations
                  </p>
                </div>

                {/* Audio */}
                {newInterviewDelivery !== "AI_INTERVIEW_WEB" && (
                  <div className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 transition-all ${!cfgActiveModules.includes("audio") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}>
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                        Audio Monitoring
                      </h3>
                      {newInterviewDelivery !== "WEB" && (
                        <button
                          type="button"
                          disabled={!cfgActiveModules.includes("audio")}
                          onClick={() => setCfgAudioEnabled(!cfgAudioEnabled)}
                          className={`w-10 h-6 rounded-full transition relative ${
                            cfgAudioEnabled
                              ? "bg-[var(--color-primary)]"
                              : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                              cfgAudioEnabled ? "left-[18px]" : "left-0.5"
                            }`}
                          />
                        </button>
                      )}
                    </div>
                    {(cfgAudioEnabled || newInterviewDelivery === "WEB") && (
                      <div>
                        <div className="flex justify-between mb-2">
                          <span className="text-sm text-[var(--color-text)]">
                            Noise Sensitivity
                          </span>
                          <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                            {cfgNoiseSensitivity.toFixed(3)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0.001"
                          max="0.05"
                          step="0.001"
                          value={cfgNoiseSensitivity}
                          disabled={!cfgActiveModules.includes("audio")}
                          onChange={(e) =>
                            setCfgNoiseSensitivity(parseFloat(e.target.value))
                          }
                          className="w-full accent-[var(--color-primary)]"
                        />
                        <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                          Lower values detect quieter background noise
                        </p>
                      </div>
                    )}
                  </div>
                )}

                 {/* Face & Gaze */}
                 <div className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 space-y-5 transition-all ${!cfgActiveModules.includes("face") && !cfgActiveModules.includes("gaze") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}>
                   <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                     Face & Gaze
                   </h3>
                   <div className={`transition-all ${!cfgActiveModules.includes("gaze") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}>
                     <div className="flex justify-between mb-2">
                       <span className="text-sm text-[var(--color-text)]">
                         Gaze Sensitivity
                       </span>
                       <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                         {cfgGazeSensitivity.toFixed(2)}
                       </span>
                     </div>
                     <input
                       type="range"
                       min="0.10"
                       max="0.40"
                       step="0.05"
                       value={cfgGazeSensitivity}
                       disabled={!cfgActiveModules.includes("gaze")}
                       onChange={(e) =>
                         setCfgGazeSensitivity(parseFloat(e.target.value))
                       }
                       className="w-full accent-[var(--color-primary)]"
                     />
                   </div>
                   <div className={`transition-all ${!cfgActiveModules.includes("face") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}>
                     <div className="flex justify-between mb-2">
                       <span className="text-sm text-[var(--color-text)]">
                         Face Absence Timeout
                       </span>
                       <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                         {cfgFaceTimeout}s
                       </span>
                     </div>
                     <input
                       type="range"
                       min="0.5"
                       max="5"
                       step="0.5"
                       value={cfgFaceTimeout}
                       disabled={!cfgActiveModules.includes("face")}
                       onChange={(e) =>
                         setCfgFaceTimeout(parseFloat(e.target.value))
                       }
                       className="w-full accent-[var(--color-primary)]"
                     />
                   </div>
                 </div>

                {/* Multiple Face Detection Toggle */}
                <div
                  className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 transition-all ${
                    !cfgActiveModules.includes("face")
                      ? "opacity-40 grayscale pointer-events-none select-none"
                      : ""
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 mr-4">
                      <span className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                        Multiple Face Detection
                      </span>
                      <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                        Count people in frame using YOLO. Requires Face module.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const val = !cfgDetectMultipleFaces;
                        setCfgDetectMultipleFaces(val);
                        setCfgWeights((prev) => ({
                          ...prev,
                          multiple_faces: val ? 0.8 : 0,
                        }));
                      }}
                      disabled={!cfgActiveModules.includes("face")}
                      className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                        cfgDetectMultipleFaces
                          ? "bg-[var(--color-primary)]"
                          : "bg-[var(--color-border)]"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                          cfgDetectMultipleFaces ? "left-[18px]" : "left-0.5"
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Web Browser Guard Settings */}
                {(newInterviewDelivery === "WEB" || newInterviewDelivery === "AI_INTERVIEW_WEB") && (
                  <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                      Web Browser Guard Settings
                    </h3>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-sm font-medium text-[var(--color-text)]">
                            Enforce Fullscreen Mode
                          </span>
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            Log high-severity alert if candidate exits full screen.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCfgEnableFullscreenGuard(!cfgEnableFullscreenGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            cfgEnableFullscreenGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            cfgEnableFullscreenGuard ? "left-[18px]" : "left-0.5"
                          }`} />
                        </button>
                      </div>

                      <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                        <div>
                          <span className="text-sm font-medium text-[var(--color-text)]">
                            Detect Tab Switching & Focus Loss
                          </span>
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            Log alert when tab is hidden or window loses focus.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCfgEnableTabSwitchGuard(!cfgEnableTabSwitchGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            cfgEnableTabSwitchGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            cfgEnableTabSwitchGuard ? "left-[18px]" : "left-0.5"
                          }`} />
                        </button>
                      </div>

                      <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                        <div>
                          <span className="text-sm font-medium text-[var(--color-text)]">
                            Block Copying & Pasting Outside Code Editor
                          </span>
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            Block clipboard shortcuts outside workspace editor.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCfgEnableCopyPasteGuard(!cfgEnableCopyPasteGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            cfgEnableCopyPasteGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            cfgEnableCopyPasteGuard ? "left-[18px]" : "left-0.5"
                          }`} />
                        </button>
                      </div>

                      <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                        <div>
                          <span className="text-sm font-medium text-[var(--color-text)]">
                            Detect Mouse Leaving Window
                          </span>
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            Alert when cursor leaves exam window bounds.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCfgEnableMouseLeaveGuard(!cfgEnableMouseLeaveGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            cfgEnableMouseLeaveGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            cfgEnableMouseLeaveGuard ? "left-[18px]" : "left-0.5"
                          }`} />
                        </button>
                      </div>

                      <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-3">
                        <div>
                          <span className="text-sm font-medium text-[var(--color-text)]">
                            Block Right-Click Context Menu
                          </span>
                          <p className="text-xs text-[var(--color-text-secondary)]">
                            Disable browser context menu.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setCfgEnableContextMenuGuard(!cfgEnableContextMenuGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            cfgEnableContextMenuGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            cfgEnableContextMenuGuard ? "left-[18px]" : "left-0.5"
                          }`} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Risk Scoring */}
                <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                    Risk Scoring
                  </h3>
                  <div>
                    <div className="flex justify-between mb-2">
                      <span className="text-sm text-[var(--color-text)]">
                        Alert Cooldown
                      </span>
                      <span className="text-sm font-mono font-semibold text-[var(--color-text)]">
                        {cfgAlertCooldown}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="10"
                      step="1"
                      value={cfgAlertCooldown}
                      onChange={(e) =>
                        setCfgAlertCooldown(parseInt(e.target.value))
                      }
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>
                  <div className="border-t border-[var(--color-border)] pt-4">
                    <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3">
                      Event Weights
                    </p>
                    <div className="space-y-3">
                        {(
                          [
                            ["multiple_faces", "Multiple Faces", "face"],
                            ["no_face", "No Face", "face"],
                            ["gaze", "Gaze Violation", "gaze"],
                            ["audio", "Audio Noise", "audio"],
                          ] as const
                        ).map(([key, label, module]) => {
                          const isModuleActive = cfgActiveModules.includes(module) && (key !== "multiple_faces" || cfgDetectMultipleFaces);
                          return (
                            <div key={key} className={`transition-all ${!isModuleActive ? "opacity-30 grayscale pointer-events-none select-none" : ""}`}>
                              <div className="flex justify-between mb-1">
                                <span className="text-xs text-[var(--color-text-secondary)]">
                                  {label}
                                </span>
                                <span className="text-xs font-mono text-[var(--color-text)]">
                                  {(cfgWeights[key as keyof typeof cfgWeights] ?? 0).toFixed(1)}
                                </span>
                              </div>
                              <input
                                type="range"
                                min="0"
                                max="1"
                                step="0.1"
                                value={cfgWeights[key as keyof typeof cfgWeights]}
                                disabled={!isModuleActive}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value);
                                  setCfgWeights((prev) => ({
                                    ...prev,
                                    [key as keyof typeof prev]: val,
                                  }));
                                }}
                                className="w-full accent-[var(--color-primary)]"
                              />
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── Sticky Footer ── */}
          <div className="shrink-0 border-t border-[var(--color-border)] bg-[var(--color-bg-secondary)] px-6 py-4">
            <div className="max-w-5xl mx-auto flex items-center justify-between gap-4">
              {/* Pipeline toggle */}
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <button
                  type="button"
                  role="switch"
                  aria-checked={addToStage}
                  onClick={() => setAddToStage((v) => !v)}
                  className={`w-10 h-6 rounded-full transition relative shrink-0 ${
                    addToStage ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${
                      addToStage ? "left-[18px]" : "left-0.5"
                    }`}
                  />
                </button>
                <span className="text-sm text-[var(--color-text)]">
                  Add to pipeline
                  {!addToStage && (
                    <span className="ml-1 text-xs text-[var(--color-text-secondary)]">
                      (standalone)
                    </span>
                  )}
                </span>
              </label>

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setShowCreateInterview(false);
                    setShowAdvanced(false);
                  }}
                  className="px-6 py-2.5 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] font-medium hover:bg-[var(--color-bg-tertiary)] transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateInterview}
                  disabled={createBusy}
                  className="px-8 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold hover:from-indigo-600 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  {createBusy ? "Creating…" : "Create Interview"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal — the ONLY gateway to destructive actions */}
      <ConfirmModal
        isOpen={confirmTarget !== null}
        title={
          confirmTarget?.type === "unassign"
            ? `Remove ${confirmTarget.name}?`
            : confirmTarget?.type === "deleteJob"
            ? "Delete entire job?"
            : confirmTarget?.type === "deleteInterview"
            ? `Delete ${confirmTarget.title}?`
            : confirmTarget?.type === "statusInterview"
            ? "Update Interview Status"
            : confirmTarget?.type === "sortPipeline"
            ? "Sort Pipeline Chronologically"
            : "Update Job Status"
        }
        message={
          confirmTarget?.type === "unassign"
            ? `This manager will no longer have access to this job and its interviews.`
            : confirmTarget?.type === "deleteJob"
            ? "This will permanently delete the job, all its interviews, and all candidate sessions. This action cannot be undone."
            : confirmTarget?.type === "deleteInterview"
            ? "This will permanently delete the interview and all candidate sessions associated with it. This action cannot be undone."
            : confirmTarget?.type === "statusInterview"
            ? `Are you sure you want to change the status of this interview to ${confirmTarget.newStatus}?`
            : confirmTarget?.type === "sortPipeline"
            ? "This will permanently reorder your interview pipeline stages to match their scheduled start dates. Are you sure?"
            : confirmTarget?.type === "statusJob" && confirmTarget.newStatus === "CLOSED"
            ? "Are you sure you want to close this job? Candidates will no longer be able to submit interviews."
            : confirmTarget?.type === "statusJob"
            ? `Are you sure you want to change the status of this job to ${confirmTarget.newStatus}?`
            : ""
        }
        confirmLabel={
          confirmTarget?.type === "unassign"
            ? "Remove"
            : confirmTarget?.type === "deleteJob" ||
              confirmTarget?.type === "deleteInterview"
            ? "Delete"
            : confirmTarget?.type === "sortPipeline"
            ? "Reorder Stages"
            : "Update Status"
        }
        variant={
          confirmTarget?.type === "unassign" ||
          confirmTarget?.type === "statusInterview" ||
          confirmTarget?.type === "sortPipeline" ||
          (confirmTarget?.type === "statusJob" && confirmTarget.newStatus !== "CLOSED")
            ? "warning"
            : "danger"
        }
        isLoading={confirmBusy}
        onConfirm={executeConfirmedAction}
        onCancel={() => !confirmBusy && setConfirmTarget(null)}
      />
      {/* Job Edit Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 w-full max-w-2xl shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-[var(--color-text)] mb-5">
              Edit Job Details
            </h3>
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Job Title *
                  </label>
                  <input
                    type="text"
                    value={editJobTitle}
                    onChange={(e) => setEditJobTitle(e.target.value)}
                    placeholder="e.g. Software Engineer"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Seniority *
                  </label>
                  <div className="relative">
                    <select
                      value={editJobSeniority}
                      onChange={(e) => setEditJobSeniority(e.target.value)}
                      className="w-full appearance-none px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition cursor-pointer"
                    >
                      {SENIORITY_LEVELS.map(lvl => (
                        <option key={lvl} value={lvl}>{lvl}</option>
                      ))}
                    </select>
                    <HiChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-secondary)] pointer-events-none" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                  Job Description *
                </label>
                <textarea
                  value={editJobDesc}
                  onChange={(e) => setEditJobDesc(e.target.value)}
                  placeholder="Paste the full job description here..."
                  rows={8}
                  className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Department
                  </label>
                  <input
                    type="text"
                    value={editJobDept}
                    onChange={(e) => setEditJobDept(e.target.value)}
                    placeholder="e.g. Engineering"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[var(--color-text)] mb-1.5">
                    Location
                  </label>
                  <input
                    type="text"
                    value={editJobLocation}
                    onChange={(e) => setEditJobLocation(e.target.value)}
                    placeholder="e.g. Remote"
                    className="w-full px-4 py-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-[var(--color-text)]">
                <input
                  type="checkbox"
                  checked={editJobRemote}
                  onChange={(e) => setEditJobRemote(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--color-border)] accent-[var(--color-primary)]"
                />
                Remote position
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 py-2.5 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] font-medium hover:bg-[var(--color-bg-tertiary)] transition"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveJobEdit}
                  disabled={jobEditBusy}
                  className="flex-1 py-2.5 rounded-xl bg-[var(--color-primary)] text-white font-semibold hover:opacity-90 disabled:opacity-50 transition"
                >
                  {jobEditBusy ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
