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
  HiOutlineExclamationCircle,
  HiChevronDown,
  HiOutlineDocumentText,
  HiOutlineTrash,
} from "react-icons/hi";
import { useAppSelector } from "@/store/hooks";
import {
  getInterview,
  updateInterviewStatus,
  updateInterview,
  deleteInterview,
  type InterviewDetail,
} from "@/lib/actions/interview/actions";
import { getJob } from "@/lib/actions/job/actions";
import ConfirmModal from "@/components/ConfirmModal";
import InterviewDetailSkeleton from "@/components/ui/Skeleton/InterviewDetailSkeleton";

const statusColors: Record<string, string> = {
  DRAFT: "bg-gray-500/10 text-gray-400",
  ACTIVE: "bg-green-500/10 text-green-500",
  SCHEDULED: "bg-blue-500/10 text-blue-500",
  COMPLETED: "bg-purple-500/10 text-purple-500",
  ARCHIVED: "bg-gray-500/10 text-gray-400",
};

export default function InterviewDetailPage() {
  const params = useParams();
  const router = useRouter();
  const orgId = params.orgId as string;
  const jobId = params.jobId as string;
  const interviewId = params.interviewId as string;
  const currentRole = useAppSelector((s) => s.organization.currentRole);

  const [interview, setInterview] = useState<InterviewDetail | null>(null);
  const [job, setJob] = useState<any>(null);
  const [canAdvance, setCanAdvance] = useState(false);

  // Loading States
  const [isInitialLoad, setIsInitialLoad] = useState(true);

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
  const [editEnableFullscreenGuard, setEditEnableFullscreenGuard] = useState(true);
  const [editEnableTabSwitchGuard, setEditEnableTabSwitchGuard] = useState(true);
  const [editEnableCopyPasteGuard, setEditEnableCopyPasteGuard] = useState(true);
  const [editEnableMouseLeaveGuard, setEditEnableMouseLeaveGuard] = useState(true);
  const [editEnableContextMenuGuard, setEditEnableContextMenuGuard] = useState(true);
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
    setEditEnableFullscreenGuard(config.enable_fullscreen_guard ?? true);
    setEditEnableTabSwitchGuard(config.enable_tab_switch_guard ?? true);
    setEditEnableCopyPasteGuard(config.enable_copy_paste_guard ?? true);
    setEditEnableMouseLeaveGuard(config.enable_mouseleave_guard ?? true);
    setEditEnableContextMenuGuard(config.enable_context_menu_guard ?? true);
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
        audio_enabled: editModules.includes("audio") ? (interview.deliveryMethod === "WEB" ? true : editAudioEnabled) : false,
        noise_sensitivity: editNoiseSens,
        gaze_sensitivity: editGazeSens,
        face_absence_timeout: editFaceTimeout,
        alert_cooldown: editAlertCooldown,
        time_limit_minutes: editTimeLimit,
        shuffle_options: interview.config.shuffle_options,
        blueprint: interview.config.blueprint,
        enable_fullscreen_guard: editEnableFullscreenGuard,
        enable_tab_switch_guard: editEnableTabSwitchGuard,
        enable_copy_paste_guard: editEnableCopyPasteGuard,
        enable_mouseleave_guard: editEnableMouseLeaveGuard,
        enable_context_menu_guard: editEnableContextMenuGuard,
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
        <InterviewDetailSkeleton />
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
                <div className="flex items-center gap-3">
                  <h1 className="text-2xl font-bold text-[var(--color-text)]">
                    {interview.title}
                  </h1>
                  {interview.deliveryMethod && (
                    <span className="px-2 py-1 rounded-md text-[10px] font-bold tracking-wider uppercase border border-[var(--color-border)] text-[var(--color-text-secondary)] bg-[var(--color-bg-tertiary)] mt-1">
                      {interview.deliveryMethod}
                    </span>
                  )}
                </div>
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
                  Scheduled Duration
                </p>
                <p className="text-2xl font-bold text-[var(--color-text)]">
                  {interview.config.time_limit_minutes}m
                </p>
              </div>
            </div>

            <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4 hover:shadow-md transition">
              <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center">
                <HiOutlineExclamationCircle className="w-6 h-6 text-purple-500" />
              </div>
              <div>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  Status
                </p>
                <p className="text-2xl font-bold text-[var(--color-text)]">
                  {interview.status}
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
                    {["face", "gaze", "object", "audio"].map((mod) => (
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
                    className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 transition-all ${!editModules.includes("gaze") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}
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
                      disabled={!editModules.includes("gaze")}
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

                {/* Audio */}
                {interview.deliveryMethod !== "AI_INTERVIEW_WEB" && (
                  <div className={`bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 transition-all ${!editModules.includes("audio") ? "opacity-40 grayscale pointer-events-none select-none" : ""}`}>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-sm font-semibold text-[var(--color-text)] uppercase tracking-wider">
                        Audio Monitoring
                      </span>
                      {interview.deliveryMethod !== "WEB" && (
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
                      )}
                    </div>
                    {(editAudioEnabled || interview.deliveryMethod === "WEB") && (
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
                          value={editNoiseSens || 0.01}
                          disabled={!editModules.includes("audio")}
                          onChange={(e) => setEditNoiseSens(parseFloat(e.target.value))}
                          className="w-full accent-[var(--color-primary)]"
                        />
                        <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                          Lower values detect quieter background noise
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Web Browser Guard Settings */}
                {(interview.deliveryMethod === "WEB" || interview.deliveryMethod === "AI_INTERVIEW_WEB") && (
                  <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-semibold text-[var(--color-text)] uppercase tracking-wider">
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
                          onClick={() => setEditEnableFullscreenGuard(!editEnableFullscreenGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            editEnableFullscreenGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            editEnableFullscreenGuard ? "left-[18px]" : "left-0.5"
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
                          onClick={() => setEditEnableTabSwitchGuard(!editEnableTabSwitchGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            editEnableTabSwitchGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            editEnableTabSwitchGuard ? "left-[18px]" : "left-0.5"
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
                          onClick={() => setEditEnableCopyPasteGuard(!editEnableCopyPasteGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            editEnableCopyPasteGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            editEnableCopyPasteGuard ? "left-[18px]" : "left-0.5"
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
                          onClick={() => setEditEnableMouseLeaveGuard(!editEnableMouseLeaveGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            editEnableMouseLeaveGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            editEnableMouseLeaveGuard ? "left-[18px]" : "left-0.5"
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
                          onClick={() => setEditEnableContextMenuGuard(!editEnableContextMenuGuard)}
                          className={`w-10 h-6 rounded-full transition-all relative shrink-0 ${
                            editEnableContextMenuGuard ? "bg-[var(--color-primary)]" : "bg-[var(--color-border)]"
                          }`}
                        >
                          <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all duration-200 ${
                            editEnableContextMenuGuard ? "left-[18px]" : "left-0.5"
                          }`} />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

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
                        ["gaze", "Gaze Violation", "gaze"],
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
                              [key as keyof typeof prev]: parseFloat(
                                e.target.value,
                              ),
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
                    View and manage the automated assessment questions,
                    programming tasks, and multiple-choice questions for this
                    interview.
                  </p>
                </div>
              </div>
              <button
                onClick={() =>
                  router.push(
                    `/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/questions`,
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold text-sm hover:from-indigo-600 hover:to-violet-700 transition shadow-lg shadow-indigo-500/20 w-full sm:w-auto cursor-pointer"
              >
                <HiOutlineEye className="w-4 h-4" />
                Manage Questions
              </button>
            </div>
          </div>

          {/* Candidates Management Section */}
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-indigo-500/10 flex items-center justify-center shrink-0">
                  <HiOutlineUsers className="w-6 h-6 text-indigo-500" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-[var(--color-text)]">
                    Candidates Management
                  </h2>
                  <p className="text-sm text-[var(--color-text-secondary)] mt-1 max-w-xl">
                    Invite new candidates, track session progress, and manage
                    hiring decisions. Currently tracking{" "}
                    <span className="text-[var(--color-text)] font-bold">
                      {interview.candidateCount}
                    </span>{" "}
                    candidate{interview.candidateCount !== 1 ? "s" : ""}.
                  </p>
                </div>
              </div>
              <button
                onClick={() =>
                  router.push(
                    `/org/${orgId}/jobs/${jobId}/interviews/${interviewId}/candidates`,
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold text-sm hover:from-indigo-600 hover:to-violet-700 transition shadow-lg shadow-indigo-500/20 w-full sm:w-auto cursor-pointer"
              >
                <HiOutlineUsers className="w-4 h-4" />
                Manage Candidates
              </button>
            </div>
          </div>
        </>
      )}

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
    </div>
  );
}
