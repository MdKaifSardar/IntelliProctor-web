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
} from "react-icons/hi";
import ConfirmModal from "@/components/ConfirmModal";
import { useAppSelector } from "@/store/hooks";
import {
  getJob,
  updateJobStatus,
  assignManager,
  unassignManager,
  updateJobPipeline,
  removeInterviewFromPipeline,
  deleteJob,
} from "@/lib/actions/job/actions";
import {
  listInterviews,
  createInterview,
  deleteInterview,
  updateInterview,
  updateInterviewStatus,
} from "@/lib/actions/interview/actions";
import { listOrgMembers } from "@/lib/actions/org/actions";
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
  stageIds: string[];
}

interface Interview {
  id: string;
  title: string;
  status: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  candidateCount: number;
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
  | { type: "deleteInterview"; id: string; title: string };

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
  const [addToStage, setAddToStage] = useState(true);
  const [createBusy, setCreateBusy] = useState(false);
  const [pipelineBusy, setPipelineBusy] = useState(false);
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [showAssignDropdown, setShowAssignDropdown] = useState(false);
  const [assignBusy, setAssignBusy] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(
    null,
  );
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [updatingInterviewId, setUpdatingInterviewId] = useState<string | null>(null);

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

    const [jobRes, intRes, membersRes] = await Promise.all([
      getJob(orgId, jobId),
      listInterviews(orgId, jobId),
      listOrgMembers(orgId),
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
    if (membersRes.success && membersRes.data) setOrgMembers(membersRes.data);
    
    setIsLoading(false);
    setIsRevalidating(false);
  };

  // Available HMs = org members with HIRING_MANAGER role who are NOT already assigned
  const availableManagers = orgMembers.filter(
    (m) =>
      m.role === "HIRING_MANAGER" && !job?.assignedManagers?.includes(m.uid),
  );

  // Assigned HMs resolved to member info
  const assignedManagerDetails = orgMembers.filter((m) =>
    job?.assignedManagers?.includes(m.uid),
  );

  const handleAssign = async (managerUid: string) => {
    setAssignBusy(true);
    const res = await assignManager(orgId, jobId, managerUid);
    if (res.success) {
      toast.success("Manager assigned");
      sessionStorage.setItem("jobsListStale", "true");
      loadData();
    } else {
      toast.error(res.error ?? "Failed to assign");
    }
    setAssignBusy(false);
    setShowAssignDropdown(false);
  };

  // Destructive actions only set the confirm target — never call server actions directly
  const requestUnassign = (uid: string, name: string) => {
    setConfirmTarget({ type: "unassign", uid, name });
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
      const res = await unassignManager(orgId, jobId, confirmTarget.uid);
      if (res.success) {
        toast.success("Manager unassigned");
        sessionStorage.setItem("jobsListStale", "true");
        loadData();
      } else {
        toast.error(res.error ?? "Failed to unassign");
      }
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
      const res = await deleteInterview(orgId, jobId, confirmTarget.id);
      if (res.success) {
        toast.success("Interview deleted");
        loadData();
      } else {
        toast.error(res.error ?? "Failed to delete interview");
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
    }

    setConfirmBusy(false);
    setConfirmTarget(null);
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
      scheduled_start: newInterviewStart,
      scheduled_end: newInterviewEnd,
      addToStage,
      config: {
        active_modules: cfgActiveModules,
        detect_multiple_faces: cfgDetectMultipleFaces,
        forbidden_objects: cfgForbiddenObjects,
        confidence_threshold: cfgConfidence,
        audio_enabled: cfgActiveModules.includes("audio") ? cfgAudioEnabled : false,
        noise_sensitivity: cfgNoiseSensitivity,
        gaze_sensitivity: cfgGazeSensitivity,
        face_absence_timeout: cfgFaceTimeout,
        alert_cooldown: cfgAlertCooldown,
        time_limit_minutes: cfgTimeLimit,
        shuffle_options: cfgShuffleOptions,
        risk_weights: cfgWeights,
      },
    });
    if (result.success) {
      toast.success("Interview created");
      sessionStorage.setItem("jobsListStale", "true");
      setShowCreateInterview(false);
      setNewInterviewTitle("");
      setNewInterviewStart("");
      setNewInterviewEnd("");
      setShowAdvanced(false);
      loadData();
    } else {
      toast.error(result.error ?? "Failed");
    }
    setCreateBusy(false);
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

      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[var(--color-text)]">
            {job.title}
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            {[job.department, job.location, job.remote && "Remote"]
              .filter(Boolean)
              .join(" · ") || "No details"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`px-3 py-1 rounded-full text-xs font-medium ${
              statusColors[job.status] ?? statusColors.DRAFT
            }`}
          >
            {job.status}
          </span>
          {isAdmin && (
            <div className="relative inline-block group/jobstatus">
              <select
                value={job.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className={`appearance-none py-1.5 pl-3 pr-8 rounded-xl text-xs font-bold border border-[var(--color-border)] cursor-pointer focus:ring-2 focus:ring-[var(--color-primary)]/50 transition-all bg-[var(--color-bg-secondary)] text-[var(--color-text)] hover:border-[var(--color-primary)]/40 min-w-[100px] text-left`}
              >
                <option value="DRAFT">Draft</option>
                <option value="ACTIVE">Active</option>
                <option value="PAUSED">Paused</option>
                <option value="CLOSED">Closed</option>
              </select>
              <HiChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--color-text-secondary)] pointer-events-none group-hover/jobstatus:text-[var(--color-text)] transition-colors" />
            </div>
          )}
          {isAdmin && (
            <button
              onClick={() => setConfirmTarget({ type: "deleteJob" })}
              className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 transition"
              title="Delete Job"
            >
              <HiOutlineTrash className="w-5 h-5" />
            </button>
          )}
        </div>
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

      {/* Assigned Managers Section (Admin only) */}
      {isAdmin && (
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
              Assigned Hiring Managers
            </h2>
            <div className="relative">
              <button
                onClick={() => setShowAssignDropdown(!showAssignDropdown)}
                disabled={availableManagers.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--color-primary)] border border-[var(--color-primary)]/20 hover:bg-[var(--color-primary)]/10 disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <HiOutlineUserAdd className="w-3.5 h-3.5" />
                Assign
              </button>
              {/* Dropdown */}
              {showAssignDropdown && availableManagers.length > 0 && (
                <div className="absolute right-0 top-full mt-1 w-64 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl shadow-xl z-20 py-1 max-h-48 overflow-y-auto">
                  {availableManagers.map((m) => (
                    <button
                      key={m.uid}
                      onClick={() => handleAssign(m.uid)}
                      disabled={assignBusy}
                      className="w-full text-left px-4 py-2.5 hover:bg-[var(--color-bg-tertiary)] transition"
                    >
                      <p className="text-sm font-medium text-[var(--color-text)]">
                        {m.displayName || m.email}
                      </p>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {m.email}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {assignedManagerDetails.length === 0 ? (
            <p className="text-sm text-[var(--color-text-secondary)]">
              No hiring managers assigned yet.
              {availableManagers.length === 0
                ? " Add members with the Hiring Manager role from the Members page first."
                : " Click Assign to add one."}
            </p>
          ) : (
            <div className="space-y-2">
              {assignedManagerDetails.map((m) => (
                <div
                  key={m.uid}
                  className="flex items-center justify-between bg-[var(--color-bg)] rounded-xl px-4 py-3 border border-[var(--color-border)]"
                >
                  <div>
                    <p className="text-sm font-medium text-[var(--color-text)]">
                      {m.displayName || m.email}
                    </p>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      {m.email}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      requestUnassign(m.uid, m.displayName || m.email)
                    }
                    className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition"
                    title="Remove manager"
                  >
                    <HiOutlineX className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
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
              <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-3 flex items-center gap-2">
                <HiOutlineSwitchVertical className="w-3.5 h-3.5" />
                Interview Pipeline
              </p>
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
                      className="flex-1 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 flex items-center justify-between hover:border-[var(--color-primary)]/40 transition group cursor-pointer"
                      onClick={() =>
                        router.push(`/org/${orgId}/jobs/${jobId}/interviews/${iv.id}`)
                      }
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition text-sm">
                            {iv.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-[var(--color-text-secondary)]">
                          {iv.scheduledStart && (
                            <span className="flex items-center gap-1">
                              <HiOutlineCalendar className="w-3 h-3" />
                              {new Date(iv.scheduledStart).toLocaleDateString("en-IN")}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <HiOutlineUsers className="w-3 h-3" />
                            {iv.candidateCount} candidate{iv.candidateCount !== 1 ? "s" : ""}
                          </span>
                        </div>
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
                          <div className="flex flex-col gap-1">
                            <button
                              onClick={() => handleMoveStage(iv.id, "up")}
                              disabled={idx === 0 || pipelineBusy}
                              className="p-1.5 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-20 transition"
                              title="Move stage up"
                            >
                              <HiOutlineChevronUp className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleMoveStage(iv.id, "down")}
                              disabled={idx === pipelineInterviews.length - 1 || pipelineBusy}
                              className="p-1.5 rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-20 transition"
                              title="Move stage down"
                            >
                              <HiOutlineChevronDown className="w-4 h-4" />
                            </button>
                          </div>
                          
                          <div className="border-t border-[var(--color-border)] pt-1 mt-1 flex flex-col gap-1">
                            <button
                              onClick={() => handleRemoveFromPipeline(iv.id)}
                              className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/10 transition"
                              title="Remove from Pipeline"
                            >
                              <HiOutlineX className="w-4 h-4" />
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
                        <div className="sm:hidden absolute right-2 top-2 flex items-center gap-1.5 z-10">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleRemoveFromPipeline(iv.id); }}
                            className="p-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-red-400 shadow-sm"
                            title="Remove from Pipeline"
                          >
                            <HiOutlineX className="w-4 h-4" />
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
                        <div className="sm:hidden absolute right-2 bottom-2 flex items-center gap-1.5 z-10">
                          <button
                            onClick={(e) => { e.stopPropagation(); handleMoveStage(iv.id, "up"); }}
                            disabled={idx === 0 || pipelineBusy}
                            className="p-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)] disabled:opacity-20 shadow-sm"
                            title="Move up"
                          >
                            <HiOutlineChevronUp className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); handleMoveStage(iv.id, "down"); }}
                            disabled={idx === pipelineInterviews.length - 1 || pipelineBusy}
                            className="p-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)] disabled:opacity-20 shadow-sm"
                            title="Move down"
                          >
                            <HiOutlineChevronDown className="w-4 h-4" />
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
                      className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 flex items-center justify-between hover:border-[var(--color-primary)]/40 transition group cursor-pointer"
                      onClick={() =>
                        router.push(`/org/${orgId}/jobs/${jobId}/interviews/${iv.id}`)
                      }
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="font-semibold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition text-sm">
                            {iv.title}
                          </h3>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-[var(--color-text-secondary)]">
                          {iv.scheduledStart && (
                            <span className="flex items-center gap-1">
                              <HiOutlineCalendar className="w-3 h-3" />
                              {new Date(iv.scheduledStart).toLocaleDateString("en-IN")}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <HiOutlineUsers className="w-3 h-3" />
                            {iv.candidateCount} candidate{iv.candidateCount !== 1 ? "s" : ""}
                          </span>
                        </div>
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
                    {["face", "object", "audio"].map((mod) => (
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
                <div className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 transition-all ${!cfgActiveModules.includes("audio") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                      Audio Monitoring
                    </h3>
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
                  </div>
                  {cfgAudioEnabled && (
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

                {/* Face & Gaze */}
                <div className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 space-y-5 transition-all ${!cfgActiveModules.includes("face") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}>
                  <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                    Face & Gaze
                  </h3>
                  <div>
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
                      disabled={!cfgActiveModules.includes("face")}
                      onChange={(e) =>
                        setCfgGazeSensitivity(parseFloat(e.target.value))
                      }
                      className="w-full accent-[var(--color-primary)]"
                    />
                  </div>
                  <div>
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
                            ["gaze", "Gaze Violation", "face"],
                            ["audio", "Audio Noise", "audio"],
                          ] as const
                        ).map(([key, label, module]) => {
                          const isModuleActive = cfgActiveModules.includes(module);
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
            : "Update Status"
        }
        variant={
          confirmTarget?.type === "unassign" ||
          confirmTarget?.type === "statusInterview" ||
          (confirmTarget?.type === "statusJob" && confirmTarget.newStatus !== "CLOSED")
            ? "warning"
            : "danger"
        }
        isLoading={confirmBusy}
        onConfirm={executeConfirmedAction}
        onCancel={() => !confirmBusy && setConfirmTarget(null)}
      />
    </div>
  );
}
