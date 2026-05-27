"use client";

import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  HiOutlineClock,
  HiOutlineUpload,
  HiOutlineShieldCheck,
  HiOutlineExclamationCircle,
  HiOutlineX,
  HiOutlineStatusOnline,
  HiOutlineEye,
  HiOutlineCheck,
  HiOutlineCode,
  HiOutlineDocumentText,
  HiOutlineCheckCircle,
  HiOutlineLockClosed,
  HiOutlineMicrophone,
} from "react-icons/hi";
import toast from "react-hot-toast";
import {
  getWebSessionContext,
  type WebSessionContext,
  saveQuestionDraft,
} from "@/lib/actions/session/actions";
import { getIdToken, signOutClient } from "@/lib/firebase-client";
import { loginUser } from "@/lib/actions/auth/actions";
import {
  ProctoringProvider,
  useProctoringData,
  useProctoringActions,
} from "@/components/proctoring/ProctoringProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism";

// ─── Timer Hook ──────────────────────────────────────

function useCountdown(durationMinutes: number, startedAt: string | null) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const [isExpired, setIsExpired] = useState(false);

  useEffect(() => {
    if (!startedAt || !durationMinutes) {
      setRemaining(null);
      return;
    }

    const startMs = new Date(startedAt).getTime();
    const endMs = startMs + durationMinutes * 60 * 1000;

    const tick = () => {
      const now = Date.now();
      const diff = Math.max(0, endMs - now);
      setRemaining(Math.ceil(diff / 1000));
      if (diff <= 0) {
        setIsExpired(true);
      }
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [durationMinutes, startedAt]);

  return { remaining, isExpired };
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// ─── Webcam Thumbnail ────────────────────────────────

function WebcamThumbnail() {
  const {
    faceCount,
    isEngineReady,
    activeStream,
    audioLevel,
    isNoiseDetected,
    noiseSensitivity,
    audioEnabled,
    isGazeViolated,
  } = useProctoringData();
  const thumbRef = useRef<HTMLVideoElement>(null);

  // Mirror the active stream reactively into the visible thumbnail
  useEffect(() => {
    if (thumbRef.current) {
      thumbRef.current.srcObject = activeStream;
      if (activeStream) {
        thumbRef.current.play().catch(() => {});
      }
    }
  }, [activeStream]);

  const borderColor =
    isGazeViolated
      ? "border-red-500 animate-pulse ring-2 ring-red-500/50"
      : faceCount === 1
      ? "border-green-500/60"
      : faceCount === 0
      ? "border-yellow-500/60"
      : "border-red-500/60";

  return (
    <div className={`relative w-32 h-24 rounded-xl overflow-hidden border-2 ${borderColor} shadow-lg bg-black/80 transition-all duration-300`}>
      <video
        ref={thumbRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover scale-x-[-1]"
      />
      {isEngineReady && (
        <div className="absolute bottom-1 left-1 flex items-center gap-1 bg-black/60 backdrop-blur-md rounded-md px-1.5 py-0.5 border border-white/10">
          <HiOutlineEye className={`w-3 h-3 ${faceCount === 1 ? "text-green-400" : "text-red-400"}`} />
          <span className="text-[10px] font-mono text-white">{faceCount}</span>
        </div>
      )}
      {audioEnabled && (
        <div className="absolute bottom-1 right-1 flex items-center gap-1 bg-black/60 backdrop-blur-md rounded-md px-1.5 py-0.5 border border-white/10">
          <HiOutlineMicrophone
            className={`w-3 h-3 transition-colors duration-150 ${
              isNoiseDetected ? "text-red-400 animate-pulse" : "text-green-400"
            }`}
          />
          <div className="w-8 h-1 bg-white/20 rounded-full overflow-hidden relative">
            <div
              className={`h-full transition-all duration-75 ${
                isNoiseDetected ? "bg-red-500" : "bg-green-400"
              }`}
              style={{
                width: `${Math.min(
                  100,
                  audioLevel > 0 ? (audioLevel / noiseSensitivity) * 50 : 0
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Gaze Warning HUD Banner */}
      {isGazeViolated && (
        <div className="absolute inset-0 flex items-center justify-center bg-red-950/40 backdrop-blur-[1px] pointer-events-none">
          <div className="bg-red-600 text-white font-bold text-[9px] uppercase tracking-wider py-1 px-2 rounded-md shadow-md animate-pulse border border-red-400/30">
            ⚠️ Looking Away
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Submit Confirmation Modal ───────────────────────

function SubmitModal({
  isOpen,
  isSubmitting,
  onConfirm,
  onCancel,
}: {
  isOpen: boolean;
  isSubmitting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-8 max-w-md w-full shadow-2xl">
        <div className="text-center">
          <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto mb-4">
            <HiOutlineUpload className="w-7 h-7 text-indigo-500" />
          </div>
          <h2 className="text-xl font-bold text-[var(--color-text)] mb-2">Submit Interview?</h2>
          <p className="text-[var(--color-text-secondary)] text-sm mb-6">
            Once submitted, you will not be able to make any further changes. Are you sure you want to proceed?
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            disabled={isSubmitting}
            className="flex-1 py-3 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] font-medium hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isSubmitting}
            className="flex-1 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium transition disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <span className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            ) : (
              "Submit"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Proctoring Status Panel Component ───────────────

function ProctoringStatusPanel({
  sessionContext,
}: {
  sessionContext: WebSessionContext;
}) {
  const proctoring = useProctoringData();
  const config = sessionContext.config;
  const isFaceEnabled = config.active_modules?.includes("face") || config.active_modules?.includes("gaze");
  const isGazeEnabled = config.active_modules?.includes("gaze");

  return (
    <div className="mt-auto pt-4 border-t border-[var(--color-border)]">
      <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
        Proctoring
      </h3>
      <div className="space-y-2">
        {isFaceEnabled && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--color-text-secondary)]">Gaze Monitor</span>
            <span className={`font-semibold flex items-center gap-1.5 ${
              proctoring.faceCount === 0
                ? "text-red-500 animate-pulse"
                : proctoring.faceCount > 1
                ? "text-red-500 animate-pulse"
                : isGazeEnabled && proctoring.isCalibrating
                ? "text-indigo-400 animate-pulse"
                : isGazeEnabled && proctoring.isGazeViolated
                ? "text-red-500 font-bold animate-pulse"
                : "text-green-500"
            }`}>
              {proctoring.faceCount === 0 ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                  No Face
                </>
              ) : proctoring.faceCount > 1 ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                  Multiple Faces
                </>
              ) : isGazeEnabled && proctoring.isCalibrating ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-ping" />
                  Calibrating...
                </>
              ) : isGazeEnabled && proctoring.isGazeViolated ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                  Looking Away
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                  Active
                </>
              )}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--color-text-secondary)]">Tab Switches</span>
          <span className={`font-medium ${
            proctoring.tabSwitchCount >= config.tab_switch_tolerance
              ? "text-red-500"
              : "text-[var(--color-text)]"
          }`}>
            {proctoring.tabSwitchCount} / {config.tab_switch_tolerance}
          </span>
        </div>

        {config.active_modules.includes("audio") && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--color-text-secondary)]">Audio Monitor</span>
              <span className={`font-semibold flex items-center gap-1.5 transition-colors duration-200 ${
                proctoring.audioEnabled
                  ? proctoring.isNoiseDetected
                    ? "text-red-500 animate-pulse"
                    : "text-green-500"
                  : "text-[var(--color-text-secondary)]"
              }`}>
                {proctoring.audioEnabled ? (
                  proctoring.isNoiseDetected ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
                      Noise Alert
                    </>
                  ) : (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                      Active
                    </>
                  )
                ) : (
                  "Disabled"
                )}
              </span>
            </div>
            {proctoring.audioEnabled && (
              <div className="flex items-center gap-2">
                <div className="flex-1 h-2 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-full overflow-hidden relative">
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-yellow-500/70 z-10"
                    style={{ left: "50%" }}
                  />
                  <div
                    className={`h-full transition-all duration-75 ${
                      proctoring.isNoiseDetected
                        ? "bg-gradient-to-r from-red-500 to-rose-600 shadow-[0_0_8px_rgba(239,68,68,0.5)]"
                        : "bg-gradient-to-r from-green-500 to-emerald-400"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        proctoring.audioLevel > 0
                          ? (proctoring.audioLevel / proctoring.noiseSensitivity) * 50
                          : 0
                      )}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono text-[var(--color-text-secondary)] w-8 text-right font-bold">
                  {((proctoring.audioLevel || 0) * 1000).toFixed(0)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Inner Session UI (Needs Proctoring Context) ─────

function SessionInner({
  context,
  onSubmitSuccess,
}: {
  context: WebSessionContext;
  onSubmitSuccess: () => void;
}) {
  const router = useRouter();
  const proctoring = useProctoringActions();
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hasStartedRef = useRef(false);
  const [startedAt, setStartedAt] = useState<string | null>(context.startedAt);
  const [isStarting, setIsStarting] = useState(!context.startedAt);
  const [startError, setStartError] = useState<string | null>(null);

  const activeModules = context.config?.active_modules || [];
  const isCameraRequired = activeModules.includes("face") || activeModules.includes("object") || activeModules.includes("gaze");
  const isMicRequired = activeModules.includes("audio");

  const { remaining, isExpired } = useCountdown(context.config.duration_minutes, startedAt);

  // ─── Start Session via API ─────────────────────────

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;

    (async () => {
      try {
        setStartError(null);
        const token = await getIdToken();
        if (!token) {
          throw new Error("Authentication expired. Please log in again.");
        }

        // Retrieve preflight results from sessionStorage to pass to start API
        let preflightPayload = null;
        if (typeof window !== "undefined") {
          const stored = sessionStorage.getItem(`preflight_results_${context.sessionId}`);
          if (stored) {
            try {
              preflightPayload = JSON.parse(stored);
            } catch (_) {}
          }
        }

        const res = await fetch("/api/interviews/start", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            orgId: context.orgId,
            jobId: context.jobId,
            interviewId: context.interviewId,
            sessionId: context.sessionId,
            client: "WEB",
            preflight: preflightPayload,
          }),
        });

        const data = await res.json();

        if (!res.ok) {
          if (data.code === "preflight_incomplete") {
            toast.error("Please complete the pre-interview checks first.");
            router.replace(`/candidate/session/${context.sessionId}/preflight`);
            return;
          }
          throw new Error(data.error || "Failed to start session");
        }

        setStartedAt(data.started_at);
        setIsStarting(false);

        // Clean up preflight sessionStorage flags
        if (typeof window !== "undefined") {
          sessionStorage.removeItem(`preflight_passed_${context.sessionId}`);
          sessionStorage.removeItem(`preflight_results_${context.sessionId}`);
        }

        // Initialize proctoring engine with required media devices
        if (isCameraRequired || isMicRequired) {
          try {
            const constraints: MediaStreamConstraints = {
              video: isCameraRequired ? { width: 640, height: 480, facingMode: "user" } : false,
              audio: isMicRequired,
            };
            const stream = await navigator.mediaDevices.getUserMedia(constraints);
            proctoring.startEngine(stream);
          } catch (err) {
            console.error("Failed to get media devices:", err);
            toast.error(
              `Required devices (${isCameraRequired ? "Camera" : ""}${isCameraRequired && isMicRequired ? " & " : ""}${isMicRequired ? "Microphone" : ""}) are blocked or unavailable.`,
            );
            proctoring.startEngine(null);
          }
        } else {
          proctoring.startEngine(null);
        }

        // Enter fullscreen
        proctoring.requestFullscreen();
      } catch (err) {
        console.error("Start session error:", err);
        const errMsg = err instanceof Error ? err.message : "Failed to start session";
        setStartError(errMsg);
        setIsStarting(false);
      }
    })();
  }, [context, proctoring, router, isCameraRequired, isMicRequired]);

  // ─── Prevent Accidental Page Exit ──────────────────

  useEffect(() => {
    if (isStarting || startError) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Are you sure you want to exit the interview? Your progress will not be saved automatically.";
      return e.returnValue;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isStarting, startError]);

  // ─── Question System States ───────────────────────
  const sortedQuestions = useMemo(() => {
    return (context.snapshot || [])
      .slice()
      .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
  }, [context.snapshot]);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, any>>(() => context.answers || {});
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  // Refs for tracking local states and queuing
  const localAnswersRef = useRef<Record<string, any>>(context.answers || {});
  const lastQueuedAnswersRef = useRef<Record<string, any>>(context.answers || {});
  const pendingSavesRef = useRef<Record<string, any>>({});
  const activeSavePromiseRef = useRef<Promise<any> | null>(null);
  const debouncedTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Keep localAnswersRef in sync with state
  useEffect(() => {
    localAnswersRef.current = answers;
  }, [answers]);

  const optionLetters = ["A", "B", "C", "D", "E", "F", "G", "H"];

  const getWordCount = (text: string) => {
    const trimmed = text.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  };

  const isQuestionAnswered = useCallback((q: any) => {
    const ans = answers[q.id];
    if (ans === undefined || ans === null) return false;
    if (q.type === "MULTI_SELECT") {
      return Array.isArray(ans) && ans.length > 0;
    }
    if (q.type === "CODE") {
      return (
        ans &&
        typeof ans === "object" &&
        Array.isArray(ans.active_work) &&
        ans.active_work.length > 0
      );
    }
    return ans !== "";
  }, [answers]);

  const triggerNextSave = useCallback(() => {
    if (activeSavePromiseRef.current) return;
    const keys = Object.keys(pendingSavesRef.current);
    if (keys.length === 0) return;

    const nextQId = keys[0];
    const nextAns = pendingSavesRef.current[nextQId];
    delete pendingSavesRef.current[nextQId];

    setIsSaving(true);
    activeSavePromiseRef.current = (async () => {
      try {
        const res = await saveQuestionDraft(
          context.orgId,
          context.jobId,
          context.interviewId,
          context.sessionId,
          nextQId,
          nextAns,
        );
        if (!res.success) {
          if (res.error === "SESSION_COMPLETED") {
            toast.error("Session completed or terminated. Input disabled.");
          } else {
            toast.error(res.error || "Failed to save draft");
          }
        } else {
          setLastSavedAt(new Date());
        }
      } catch (err) {
        console.error("Save draft error:", err);
        toast.error("Failed to save draft to cloud.");
      } finally {
        setIsSaving(false);
        activeSavePromiseRef.current = null;
        triggerNextSave();
      }
    })();
  }, [context.orgId, context.jobId, context.interviewId, context.sessionId]);

  const flushPendingText = useCallback((qId: string) => {
    if (debouncedTimerRef.current) {
      clearTimeout(debouncedTimerRef.current);
      debouncedTimerRef.current = null;
    }

    const currentVal = localAnswersRef.current[qId] ?? "";
    const lastQueuedVal = lastQueuedAnswersRef.current[qId] ?? "";

    if (currentVal !== lastQueuedVal) {
      pendingSavesRef.current[qId] = currentVal;
      lastQueuedAnswersRef.current[qId] = currentVal;
      triggerNextSave();
    }
  }, [triggerNextSave]);

  const handleAnswerChange = useCallback((qId: string, qType: string, newValue: any) => {
    // Update local state and ref immediately
    setAnswers((prev) => {
      const updated = { ...prev, [qId]: newValue };
      localAnswersRef.current = updated;
      return updated;
    });

    if (qType === "MCQ" || qType === "MULTI_SELECT") {
      // Save immediately
      pendingSavesRef.current[qId] = newValue;
      lastQueuedAnswersRef.current[qId] = newValue;
      triggerNextSave();
    } else if (qType === "TEXT") {
      // Debounce saving by 2.5 seconds
      if (debouncedTimerRef.current) {
        clearTimeout(debouncedTimerRef.current);
      }
      debouncedTimerRef.current = setTimeout(() => {
        flushPendingText(qId);
      }, 2500);
    }
  }, [flushPendingText, triggerNextSave]);

  const handleNavigate = useCallback((newIndex: number) => {
    if (newIndex < 0 || newIndex >= sortedQuestions.length) return;

    // Flush any pending text of the current question before moving
    const currentQuestion = sortedQuestions[currentQuestionIndex];
    if (currentQuestion) {
      flushPendingText(currentQuestion.id);
    }

    setCurrentQuestionIndex(newIndex);
  }, [currentQuestionIndex, sortedQuestions, flushPendingText]);

  // Clean up debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debouncedTimerRef.current) {
        clearTimeout(debouncedTimerRef.current);
      }
    };
  }, []);

  // ─── Auto-Submit on Timer Expiry ───────────────────

  useEffect(() => {
    if (isExpired && !isSubmitting) {
      handleSubmit();
    }
  }, [isExpired]);

  // ─── Submit Interview ──────────────────────────────

  const handleSubmit = async () => {
    // Flush current question's pending text synchronously
    const currentQuestion = sortedQuestions[currentQuestionIndex];
    if (currentQuestion) {
      flushPendingText(currentQuestion.id);
    }

    setIsSubmitting(true);

    try {
      // Stop proctoring and wait for the final telemetry flush to complete
      await proctoring.stopEngine();

      const token = await getIdToken();
      if (!token) {
        toast.error("Authentication expired.");
        setIsSubmitting(false);
        return;
      }

      const durationSeconds = startedAt
        ? Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)
        : null;

      const res = await fetch("/api/interviews/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          orgId: context.orgId,
          jobId: context.jobId,
          interviewId: context.interviewId,
          sessionId: context.sessionId,
          answers: localAnswersRef.current, // Pass current local answers
          duration_seconds: durationSeconds,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Submission failed");
        setIsSubmitting(false);
        return;
      }

      // Exit fullscreen
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }

      toast.success("Interview submitted successfully!");
      onSubmitSuccess();
    } catch (err) {
      console.error("Submit error:", err);
      toast.error("Submission failed. Please try again.");
      setIsSubmitting(false);
    }
  };

  // ─── Violation Logging to Firestore ────────────────
  // (Future: batch write violations to the session document)

  if (isStarting) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <div className="text-center max-w-sm w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-8 shadow-2xl flex flex-col items-center gap-6">
          <div className="relative w-16 h-16 flex items-center justify-center">
            {/* Pulsing outer ring */}
            <div className="absolute inset-0 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 animate-ping" />
            <div className="relative w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
              <HiOutlineShieldCheck className="w-7 h-7 text-indigo-500" />
            </div>
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[var(--color-text)]">Entering Secure Session</h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Configuring secure workspace and initializing proctoring monitors...
            </p>
          </div>
          <div className="flex items-center gap-2 text-indigo-500 text-sm font-semibold">
            <span className="w-4 h-4 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
            <span>Preparing environment...</span>
          </div>
        </div>
      </div>
    );
  }

  if (startError) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-8 max-w-md w-full text-center shadow-xl">
          <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
            <HiOutlineExclamationCircle className="w-8 h-8 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-[var(--color-text)] mb-2">
            Failed to Start Session
          </h2>
          <p className="text-[var(--color-text-secondary)] text-sm mb-6">
            {startError}
          </p>
          <div className="flex gap-3">
            <button
              onClick={() => router.replace("/dashboard")}
              className="flex-1 py-2.5 rounded-xl border border-[var(--color-border)] text-sm text-[var(--color-text)] font-semibold hover:bg-[var(--color-bg-tertiary)] transition"
            >
              Back to Dashboard
            </button>
            <button
              onClick={() => {
                hasStartedRef.current = false;
                setIsStarting(true);
                setStartError(null);
              }}
              className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-sm text-white font-semibold transition"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  const activeQuestion = sortedQuestions[currentQuestionIndex];
  const difficultyColors = {
    easy: "bg-green-500/10 text-green-500 border-green-500/20",
    medium: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
    hard: "bg-red-500/10 text-red-500 border-red-500/20",
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col">
      {/* ─── Header Bar ─────────────────────────────── */}
      <header className="h-16 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center justify-between px-4 sm:px-6 shrink-0 z-10">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <HiOutlineShieldCheck className="w-5 h-5 text-indigo-500" />
            <h1 className="font-semibold text-[var(--color-text)] text-sm sm:text-base truncate max-w-[200px] sm:max-w-none">
              {context.interviewTitle}
            </h1>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-green-500/10 border border-green-500/20">
            <HiOutlineStatusOnline className="w-3.5 h-3.5 text-green-500" />
            <span className="text-xs font-medium text-green-500">Live</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {/* Timer */}
          {remaining !== null && (
            <div className={`flex items-center gap-2 px-3 py-1.5 rounded-xl font-mono text-sm font-bold ${
              remaining < 300
                ? "bg-red-500/10 text-red-500 border border-red-500/20"
                : remaining < 600
                ? "bg-yellow-500/10 text-yellow-500 border border-yellow-500/20"
                : "bg-[var(--color-bg-tertiary)] text-[var(--color-text)] border border-[var(--color-border)]"
            }`}>
              <HiOutlineClock className="w-4 h-4" />
              {formatTime(remaining)}
            </div>
          )}

          {/* Submit Button */}
          <button
            onClick={() => setShowSubmitModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition"
          >
            <HiOutlineUpload className="w-4 h-4" />
            <span className="hidden sm:inline">Submit</span>
          </button>
        </div>
      </header>

      {/* ─── Main Content Area ──────────────────────── */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar (Question Navigator) */}
        <aside className="hidden md:flex w-72 bg-[var(--color-bg-secondary)] border-r border-[var(--color-border)] flex-col p-4 shrink-0 overflow-y-auto">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
              Questions
            </h2>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] font-bold text-[var(--color-text-secondary)]">
              {sortedQuestions.length} Total
            </span>
          </div>

          {sortedQuestions.length === 0 ? (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-sm text-[var(--color-text-secondary)] text-center opacity-50">
                No questions assigned
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 mb-6">
              {sortedQuestions.map((q, idx) => {
                const isActive = idx === currentQuestionIndex;
                const isAnswered = isQuestionAnswered(q);
                return (
                  <button
                    key={q.id}
                    onClick={() => handleNavigate(idx)}
                    className={`relative p-3 rounded-xl border flex flex-col gap-1.5 transition text-left cursor-pointer outline-none ${
                      isActive
                        ? "bg-indigo-500/10 border-indigo-500 ring-2 ring-indigo-500/20 text-white"
                        : isAnswered
                        ? "bg-indigo-500/5 border-indigo-500/20 text-[var(--color-text)] hover:border-indigo-500/40"
                        : "bg-[var(--color-bg-tertiary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-indigo-500/30"
                    }`}
                  >
                    {isAnswered && (
                      <div className="absolute top-2 right-2 w-3.5 h-3.5 rounded-full bg-indigo-500 flex items-center justify-center text-white shadow-sm">
                        <HiOutlineCheck className="w-2.5 h-2.5 stroke-[3]" />
                      </div>
                    )}
                    
                    <span className="text-xs font-bold font-mono">Q{idx + 1}</span>
                    
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {q.type === "CODE" && <HiOutlineCode className="w-3.5 h-3.5 text-indigo-400" />}
                      {q.type === "TEXT" && <HiOutlineDocumentText className="w-3.5 h-3.5 text-amber-400" />}
                      {(q.type === "MCQ" || q.type === "MULTI_SELECT") && (
                        <HiOutlineCheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      <span className="text-[10px] uppercase font-bold tracking-tight opacity-80">{q.type}</span>
                    </div>

                    <div className="flex items-center justify-between mt-1 text-[9px] opacity-75 font-semibold">
                      <span className="capitalize">{q.difficulty}</span>
                      <span>{q.points} pts</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Proctoring Status */}
          <ProctoringStatusPanel sessionContext={context} />
        </aside>

        {/* Workspace (Main Pane + Footer) */}
        <div className="flex-1 flex flex-col overflow-hidden bg-[var(--color-bg)]">
          {/* Main Pane */}
          <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
            {!activeQuestion ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-8">
                <HiOutlineExclamationCircle className="w-16 h-16 text-[var(--color-text-secondary)]/20 mb-4" />
                <h3 className="text-lg font-bold text-[var(--color-text)] mb-2">No Questions Available</h3>
                <p className="text-sm text-[var(--color-text-secondary)]">
                  There are no questions assigned to this interview session.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:h-full min-h-0">
                {/* Left Column: Question Details */}
                <div className="lg:col-span-5 flex flex-col bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 overflow-y-auto lg:h-full">
                  <div className="flex flex-wrap items-center gap-2 mb-4">
                    <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                      Question {currentQuestionIndex + 1}
                    </span>
                    <span className={`text-xs uppercase font-bold px-2.5 py-0.5 rounded-full border ${difficultyColors[activeQuestion.difficulty as keyof typeof difficultyColors] || difficultyColors.medium}`}>
                      {activeQuestion.difficulty}
                    </span>
                    <span className="text-xs bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-full px-2.5 py-0.5 text-[var(--color-text-secondary)] font-bold">
                      {activeQuestion.points} Points
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-2">
                    Statement
                  </h3>
                  
                  <div className="prose prose-invert max-w-none text-sm text-[var(--color-text)] leading-relaxed font-medium">
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        p: ({ node, ...props }) => <p className="mb-4 last:mb-0" {...props} />,
                        code({ node, inline, className, children, ...props }: any) {
                          const match = /language-(\w+)/.exec(className || "");
                          return !inline && match ? (
                            <SyntaxHighlighter
                              style={vscDarkPlus as any}
                              language={match[1]}
                              PreTag="div"
                              className="rounded-xl shadow-lg border border-[var(--color-border)] my-4 text-xs font-mono"
                              customStyle={{ background: "var(--color-bg-tertiary)", padding: "1rem" }}
                              {...props}
                            >
                              {String(children).replace(/\n$/, "")}
                            </SyntaxHighlighter>
                          ) : (
                            <code className="bg-[var(--color-bg-tertiary)] px-1.5 py-0.5 rounded text-indigo-400 font-mono text-xs border border-[var(--color-border)]" {...props}>
                              {children}
                            </code>
                          );
                        }
                      }}
                    >
                      {activeQuestion.text || "*No question statement provided.*"}
                    </ReactMarkdown>
                  </div>
                </div>

                {/* Right Column: Response Input Area */}
                <div className="lg:col-span-7 flex flex-col bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 overflow-y-auto lg:h-full">
                  <h3 className="text-sm font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
                    Your Answer
                  </h3>

                  <div className="flex-1 flex flex-col">
                    {activeQuestion.type === "MCQ" && (
                      <div className="space-y-3">
                        {!activeQuestion.options || activeQuestion.options.length === 0 ? (
                          <div className="p-6 rounded-xl border border-yellow-500/20 bg-yellow-500/5 text-center">
                            <p className="text-sm text-yellow-500 font-semibold">
                              No options available for this question.
                            </p>
                          </div>
                        ) : (
                          activeQuestion.options.map((opt: string, idx: number) => {
                            const letter = optionLetters[idx] || `${idx + 1}`;
                            const isSelected = answers[activeQuestion.id] === opt;
                            return (
                              <button
                                key={idx}
                                onClick={() => handleAnswerChange(activeQuestion.id, activeQuestion.type, opt)}
                                className={`w-full p-4 rounded-xl border text-left flex items-start gap-4 transition duration-200 cursor-pointer outline-none ${
                                  isSelected
                                    ? "bg-indigo-500/15 border-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.1)]"
                                    : "bg-[var(--color-bg-tertiary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-indigo-500/30 hover:text-white"
                                }`}
                              >
                                <span className={`w-6 h-6 rounded-lg font-bold font-mono text-xs flex items-center justify-center shrink-0 transition-all ${
                                  isSelected
                                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
                                    : "bg-[var(--color-bg-secondary)] border border-[var(--color-border)]"
                                }}`}>
                                  {letter}
                                </span>
                                <div className="prose prose-invert text-sm flex-1 min-w-0 [&_p]:text-sm [&_p]:m-0 -mt-0.5">
                                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{opt}</ReactMarkdown>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}

                    {activeQuestion.type === "MULTI_SELECT" && (
                      <div className="space-y-3">
                        {!activeQuestion.options || activeQuestion.options.length === 0 ? (
                          <div className="p-6 rounded-xl border border-yellow-500/20 bg-yellow-500/5 text-center">
                            <p className="text-sm text-yellow-500 font-semibold">
                              No options available for this question.
                            </p>
                          </div>
                        ) : (
                          activeQuestion.options.map((opt: string, idx: number) => {
                            const letter = optionLetters[idx] || `${idx + 1}`;
                            const rawSelections = answers[activeQuestion.id];
                            const currentSelections = Array.isArray(rawSelections)
                              ? (rawSelections as string[])
                              : [];
                            const isSelected = currentSelections.includes(opt);
                            
                            const handleToggle = () => {
                              const updated = isSelected
                                ? currentSelections.filter((x) => x !== opt)
                                : [...currentSelections, opt];
                              handleAnswerChange(activeQuestion.id, activeQuestion.type, updated);
                            };

                            return (
                              <button
                                key={idx}
                                onClick={handleToggle}
                                className={`w-full p-4 rounded-xl border text-left flex items-start gap-4 transition duration-200 cursor-pointer outline-none ${
                                  isSelected
                                    ? "bg-indigo-500/15 border-indigo-500 text-white shadow-[0_0_15px_rgba(99,102,241,0.1)]"
                                    : "bg-[var(--color-bg-tertiary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-indigo-500/30 hover:text-white"
                                }`}
                              >
                                <span className={`w-6 h-6 rounded-lg font-bold font-mono text-xs flex items-center justify-center shrink-0 transition-all ${
                                  isSelected
                                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
                                    : "bg-[var(--color-bg-secondary)] border border-[var(--color-border)]"
                                }}`}>
                                  {letter}
                                </span>
                                <div className="prose prose-invert text-sm flex-1 min-w-0 [&_p]:text-sm [&_p]:m-0 -mt-0.5">
                                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{opt}</ReactMarkdown>
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}

                    {activeQuestion.type === "TEXT" && (
                      <div className="flex-1 flex flex-col gap-3">
                        <textarea
                          value={answers[activeQuestion.id] || ""}
                          onChange={(e) => handleAnswerChange(activeQuestion.id, activeQuestion.type, e.target.value)}
                          onBlur={() => flushPendingText(activeQuestion.id)}
                          placeholder="Type your detailed answer here. Markdown formatting is supported..."
                          className="w-full flex-1 min-h-[250px] p-4 rounded-xl bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] focus:border-indigo-500 focus:outline-none text-white text-sm leading-relaxed resize-none transition duration-200"
                        />
                        <div className="flex justify-between items-center text-xs text-[var(--color-text-secondary)] font-mono font-bold">
                          <span>{getWordCount(answers[activeQuestion.id] || "")} words</span>
                          <span>{(answers[activeQuestion.id] || "").length} characters</span>
                        </div>
                      </div>
                    )}

                    {activeQuestion.type === "CODE" && (
                      <div className="bg-orange-500/5 border border-orange-500/20 rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-4 h-full">
                        <div className="w-16 h-16 rounded-2xl bg-orange-500/10 flex items-center justify-center text-orange-500 animate-pulse">
                          <HiOutlineCode className="w-8 h-8" />
                        </div>
                        <h3 className="text-lg font-bold text-white">Coding Sandbox Unavailable</h3>
                        <p className="text-sm text-[var(--color-text-secondary)] max-w-md leading-relaxed">
                          Coding questions are not supported in the web sandbox yet. Please continue with other questions or use the desktop client to complete coding challenges.
                        </p>
                        <div className="text-xs px-3 py-1.5 rounded-lg bg-orange-500/10 text-orange-400 font-mono font-medium">
                          Languages: {activeQuestion.languages?.join(", ") || "None specified"}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </main>

          {/* Footer Bar */}
          <footer className="h-16 bg-[var(--color-bg-secondary)] border-t border-[var(--color-border)] flex items-center justify-between px-6 shrink-0 z-10">
            {/* Status / Saved Indicator */}
            <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)] font-mono font-bold">
              {isSaving ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                  <span>Saving draft...</span>
                </>
              ) : lastSavedAt ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-green-500" />
                  <span>Draft saved at {lastSavedAt.toLocaleTimeString()}</span>
                </>
              ) : (
                <>
                  <span className="w-2 h-2 rounded-full bg-green-500/60" />
                  <span>All progress synced to cloud</span>
                </>
              )}
            </div>

            {/* Navigation Buttons */}
            {sortedQuestions.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleNavigate(currentQuestionIndex - 1)}
                  disabled={currentQuestionIndex === 0}
                  className="px-4 py-2 rounded-xl border border-[var(--color-border)] text-sm font-semibold text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-40 disabled:hover:bg-transparent transition cursor-pointer"
                >
                  Previous
                </button>
                <span className="text-xs font-mono font-bold text-[var(--color-text-secondary)] px-2">
                  {currentQuestionIndex + 1} of {sortedQuestions.length}
                </span>
                <button
                  onClick={() => handleNavigate(currentQuestionIndex + 1)}
                  disabled={currentQuestionIndex === sortedQuestions.length - 1}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-sm font-semibold text-white disabled:opacity-40 disabled:hover:bg-indigo-600 transition cursor-pointer"
                >
                  Next
                </button>
              </div>
            )}
          </footer>
        </div>

        {/* Webcam Thumbnail (Fixed Position) */}
        {isCameraRequired && (
          <div className="fixed bottom-20 right-4 z-20">
            <WebcamThumbnail />
          </div>
        )}
      </div>

      {/* Submit Modal */}
      <SubmitModal
        isOpen={showSubmitModal}
        isSubmitting={isSubmitting}
        onConfirm={handleSubmit}
        onCancel={() => setShowSubmitModal(false)}
      />
    </div>
  );
}

function isPreflightIncomplete(context: WebSessionContext): boolean {
  const activeModules = context.config?.active_modules || [];
  const preflight = context.preflight || {};

  if (activeModules.includes("face") || activeModules.includes("gaze")) {
    if (!preflight.camera || !preflight.calibration_completed) return true;
  } else if (activeModules.includes("object")) {
    if (!preflight.camera) return true;
  }

  if (activeModules.includes("audio")) {
    if (!preflight.microphone) return true;
  }

  return false;
}

// ─── Main Client Component (Wraps with ProctoringProvider) ───

export default function SessionClient({ sessionId }: { sessionId: string }) {
  const router = useRouter();

  const [context, setContext] = useState<WebSessionContext | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let res = await getWebSessionContext(sessionId);
      if (cancelled) return;

      if (!res.success || !res.data) {
        if (res.error === "AUTH_REQUIRED") {
          // Attempt silent session recovery
          console.log("[Session] Auth required, attempting silent cookie recovery...");
          const token = await getIdToken();
          if (token) {
            const loginRes = await loginUser(token);
            if (loginRes.success) {
              console.log("[Session] Silent cookie recovery succeeded. Waiting for cookie jar to sync...");
              for (let attempt = 1; attempt <= 2; attempt++) {
                await new Promise((resolve) => setTimeout(resolve, attempt * 150));
                res = await getWebSessionContext(sessionId);
                if (res.success || res.error !== "AUTH_REQUIRED" || cancelled) {
                  break;
                }
                console.warn(`[Session] Retry ${attempt} failed with AUTH_REQUIRED. Retrying again...`);
              }
              if (cancelled) return;
            }
          }
        }
      }

      if (!res.success || !res.data) {
        if (res.error === "AUTH_REQUIRED") {
          toast.error("Please sign in to access this session.");
          router.replace(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        if (res.error === "UNAUTHORIZED") {
          toast.error("This session belongs to a different account.");
          setError("You are not authorized to access this session. Please sign in with the correct account.");
          setIsLoading(false);
          return;
        }
        if (res.error === "DESKTOP_REQUIRED") {
          toast.error("Desktop application is required for this interview.");
          setError("DESKTOP_REQUIRED");
          setIsLoading(false);
          return;
        }
        toast.error(res.error ?? "Failed to load session");
        setError(res.error ?? "Failed to load session");
        setIsLoading(false);
        return;
      }

      // Block re-entry if the session is already in progress
      if (res.data.status === "IN_PROGRESS") {
        toast.error("This session is already in progress and cannot be resumed.");
        setError("This interview session is already in progress and cannot be resumed.");
        setIsLoading(false);
        return;
      }

      const isPreflightPassedLocal = typeof window !== "undefined"
        ? sessionStorage.getItem(`preflight_passed_${sessionId}`) === "true"
        : false;

      // Route guard: if still INVITED and preflight checks are incomplete, redirect to preflight
      if (res.data.status === "INVITED" && isPreflightIncomplete(res.data) && !isPreflightPassedLocal) {
        toast("Redirecting to system check...", { icon: "🔧" });
        router.replace(`/candidate/session/${sessionId}/preflight`);
        return;
      }

      if (res.data.status === "COMPLETED") {
        toast.error("This session has already been completed.");
        setError("This interview session has already been completed.");
        setIsLoading(false);
        return;
      }

      setContext(res.data);
      setIsLoading(false);
    })();

    return () => { cancelled = true; };
  }, [sessionId, router]);

  const handleSubmitSuccess = useCallback(() => {
    router.replace("/dashboard");
  }, [router]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <div className="text-center max-w-sm w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-8 shadow-2xl flex flex-col items-center gap-6">
          <div className="relative w-16 h-16 flex items-center justify-center">
            {/* Pulsing outer ring */}
            <div className="absolute inset-0 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 animate-ping" />
            <div className="relative w-12 h-12 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center">
              <HiOutlineShieldCheck className="w-7 h-7 text-indigo-500" />
            </div>
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[var(--color-text)]">Connecting to Session</h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Establishing a secure connection to the interview server...
            </p>
          </div>
          <div className="flex items-center gap-2 text-indigo-500 text-sm font-semibold">
            <span className="w-4 h-4 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
            <span>Establishing connection...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error || !context) {
    const isUnauthorized = error?.includes("not authorized") || error?.includes("correct account");
    const isCompleted = error?.includes("completed");
    const isDesktopRequired = error === "DESKTOP_REQUIRED";

    const handleSwitchAccount = async () => {
      await signOutClient();
      toast.success("Signed out. Redirecting to login...");
      router.replace("/login");
    };

    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <div className={`w-full max-w-md bg-[var(--color-bg-secondary)] border rounded-3xl p-8 text-center ${
          isUnauthorized ? "border-orange-500/20" : isCompleted ? "border-[var(--color-border)]" : isDesktopRequired ? "border-indigo-500/20" : "border-red-500/20"
        }`}>
          {isDesktopRequired ? (
            <div className="w-14 h-14 bg-indigo-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-indigo-500/20">
              <HiOutlineLockClosed className="w-8 h-8 text-indigo-500" />
            </div>
          ) : (
            <HiOutlineExclamationCircle className={`w-14 h-14 mx-auto mb-4 ${
              isUnauthorized ? "text-orange-500" : isCompleted ? "text-[var(--color-text-secondary)]" : "text-red-500"
            }`} />
          )}
          <h1 className="text-xl font-bold text-[var(--color-text)] mb-2">
            {isUnauthorized ? "Wrong Account" : isCompleted ? "Session Completed" : isDesktopRequired ? "Desktop App Required" : "Session Error"}
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mb-6 leading-relaxed">
            {isDesktopRequired 
              ? "This interview is configured for secure desktop application delivery. Please download and open our desktop app to proceed." 
              : error}
          </p>
          <div className="flex flex-col gap-3">
            {isUnauthorized && (
              <button
                onClick={handleSwitchAccount}
                className="w-full flex items-center justify-center gap-2 px-6 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-medium transition"
              >
                Switch Account
              </button>
            )}
            <button
              onClick={() => router.push("/dashboard")}
              className="w-full px-6 py-2.5 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-xl font-medium hover:bg-[var(--color-bg)] transition"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ProctoringProvider sessionContext={context}>
      <SessionInner context={context} onSubmitSuccess={handleSubmitSuccess} />
    </ProctoringProvider>
  );
}
