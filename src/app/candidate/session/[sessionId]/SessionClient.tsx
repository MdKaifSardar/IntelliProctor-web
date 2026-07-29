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
  HiOutlineTerminal,
  HiPlay,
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
  useProctoring,
} from "@/components/proctoring/ProctoringProvider";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism";
import { AISessionClient } from "./AISessionClient";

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

// ─── Draggable Webcam Thumbnail ───────────────────────

export function WebcamThumbnail() {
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
  const containerRef = useRef<HTMLDivElement>(null);

  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragOffsetRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Initialize position to bottom-right corner on mount
  useEffect(() => {
    const boxWidth = 144;  // 36rem (w-36)
    const boxHeight = 112; // 28rem (h-28)
    const defaultX = window.innerWidth - boxWidth - 24;
    const defaultY = window.innerHeight - boxHeight - 80;
    setPosition({ x: Math.max(16, defaultX), y: Math.max(16, defaultY) });

    const handleResize = () => {
      setPosition((prev) => {
        if (!prev) return null;
        const maxX = window.innerWidth - boxWidth - 16;
        const maxY = window.innerHeight - boxHeight - 16;
        return {
          x: Math.min(Math.max(16, prev.x), Math.max(16, maxX)),
          y: Math.min(Math.max(16, prev.y), Math.max(16, maxY)),
        };
      });
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Pointer event handlers for hardware-accelerated smooth drag
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    dragOffsetRef.current = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const boxWidth = 144;
    const boxHeight = 112;
    const maxX = window.innerWidth - boxWidth - 16;
    const maxY = window.innerHeight - boxHeight - 16;

    const newX = Math.min(Math.max(16, e.clientX - dragOffsetRef.current.x), Math.max(16, maxX));
    const newY = Math.min(Math.max(16, e.clientY - dragOffsetRef.current.y), Math.max(16, maxY));

    setPosition({ x: newX, y: newY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }
  };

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
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={
        position
          ? { left: `${position.x}px`, top: `${position.y}px` }
          : { right: "16px", bottom: "80px" }
      }
      className={`fixed z-[80] select-none touch-none cursor-grab active:cursor-grabbing ${
        isDragging ? "scale-105 shadow-2xl transition-none" : "transition-all duration-200 shadow-xl"
      }`}
    >
      <div className={`relative w-36 h-28 rounded-2xl overflow-hidden border-2 ${borderColor} bg-black/90 shadow-2xl backdrop-blur-md group`}>
        {/* Drag Grip Handle Indicator */}
        <div className="absolute top-0 inset-x-0 h-4 bg-gradient-to-b from-black/80 to-transparent z-10 flex items-center justify-center pointer-events-none opacity-60 group-hover:opacity-100 transition-opacity">
          <div className="w-6 h-1 rounded-full bg-white/40" />
        </div>

        <video
          ref={thumbRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover scale-x-[-1] pointer-events-none"
        />

        {isEngineReady && (
          <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 bg-black/70 backdrop-blur-md rounded-md px-1.5 py-0.5 border border-white/10">
            <HiOutlineEye className={`w-3 h-3 ${faceCount === 1 ? "text-green-400" : "text-red-400"}`} />
            <span className="text-[10px] font-mono text-white">{faceCount}</span>
          </div>
        )}

        {audioEnabled && (
          <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1 bg-black/70 backdrop-blur-md rounded-md px-1.5 py-0.5 border border-white/10">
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

export function ProctoringStatusPanel({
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
            <span className="text-[var(--color-text-secondary)]">
              {isGazeEnabled ? "Gaze Monitor" : "Face Monitor"}
            </span>
            <span className={`font-semibold flex items-center gap-1.5 ${
              proctoring.isCameraMuted || !proctoring.activeStream
                ? "text-[var(--color-text-secondary)]"
                : proctoring.faceCount === 0
                ? "text-red-500 animate-pulse"
                : proctoring.faceCount > 1
                ? "text-red-500 animate-pulse"
                : isGazeEnabled && proctoring.isCalibrating
                ? "text-indigo-400 animate-pulse"
                : isGazeEnabled && proctoring.isGazeViolated
                ? "text-red-500 font-bold animate-pulse"
                : "text-green-500"
            }`}>
              {proctoring.isCameraMuted || !proctoring.activeStream ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                  Offline
                </>
              ) : proctoring.faceCount === 0 ? (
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

        {(config.enable_tab_switch_guard ?? true) && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--color-text-secondary)]">Tab/Win Switches</span>
            <span className={`font-medium ${
              proctoring.tabSwitchCount >= config.tab_switch_tolerance
                ? "text-red-500"
                : "text-[var(--color-text)]"
            }`}>
              {proctoring.tabSwitchCount} / {config.tab_switch_tolerance}
            </span>
          </div>
        )}

        {(config.enable_fullscreen_guard ?? true) && (
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--color-text-secondary)]">Window Exits</span>
            <span className={`font-medium ${
              proctoring.fullscreenExitCount >= 3
                ? "text-red-500"
                : "text-[var(--color-text)]"
            }`}>
              {proctoring.fullscreenExitCount} / 3
            </span>
          </div>
        )}

        {config.active_modules.includes("audio") && (
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--color-text-secondary)]">Audio Monitor</span>
              <span className={`font-semibold flex items-center gap-1.5 transition-colors duration-200 ${
                proctoring.isMicMuted || !proctoring.activeStream
                  ? "text-[var(--color-text-secondary)]"
                  : proctoring.audioEnabled
                  ? proctoring.isNoiseDetected
                    ? "text-red-500 animate-pulse"
                    : "text-green-500"
                  : "text-[var(--color-text-secondary)]"
              }`}>
                {proctoring.isMicMuted || !proctoring.activeStream ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                    Offline
                  </>
                ) : proctoring.audioEnabled ? (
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
            {proctoring.audioEnabled && !(proctoring.isMicMuted || !proctoring.activeStream) && (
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
                        (proctoring.audioLevel || 0) > 0
                          ? ((proctoring.audioLevel || 0) / proctoring.noiseSensitivity) * 50
                          : 0
                      )}%`,
                    }}
                  />
                </div>
                <span className="text-[10px] font-mono text-[var(--color-text-secondary)] w-8 text-right font-bold">
                  {((isNaN(proctoring.audioLevel) ? 0 : proctoring.audioLevel || 0) * 1000).toFixed(0)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function normalizeLanguageId(l: string): string {
  const normalized = l.toLowerCase();
  if (normalized.startsWith("python")) return "python";
  if (normalized.startsWith("g++") || normalized.startsWith("cpp") || normalized === "c++") return "cpp";
  if (normalized.startsWith("gcc") || normalized === "c") return "c";
  if (normalized.startsWith("openjdk") || normalized === "java") return "java";
  if (normalized.startsWith("typescript") || normalized.startsWith("nodejs") || normalized === "javascript" || normalized === "js") return "javascript";
  return normalized;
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
  const proctoring = useProctoring();
  const { isFullscreen, isKickedOut, tabSwitchCount, isCameraMuted, isMicMuted, hardwareDisableCount, fullscreenExitCount } = useProctoringData();
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hasStartedRef = useRef(false);
  const [startedAt, setStartedAt] = useState<string | null>(context.startedAt);
  const [isStarting, setIsStarting] = useState(!context.startedAt);
  const [startError, setStartError] = useState<string | null>(null);
  const [isCursorOutside, setIsCursorOutside] = useState(false);

  useEffect(() => {
    const isMouseLeaveGuardActive = (context.config?.enable_mouseleave_guard ?? true) !== false;
    if (!isMouseLeaveGuardActive) return;

    const handleMouseLeave = () => setIsCursorOutside(true);
    const handleMouseEnter = () => setIsCursorOutside(false);

    document.addEventListener("mouseleave", handleMouseLeave);
    document.addEventListener("mouseenter", handleMouseEnter);

    return () => {
      document.removeEventListener("mouseleave", handleMouseLeave);
      document.removeEventListener("mouseenter", handleMouseEnter);
    };
  }, [context.config?.enable_mouseleave_guard]);

  const activeModules = context.config?.active_modules || [];
  const isCameraRequired = activeModules.includes("face") || activeModules.includes("object") || activeModules.includes("gaze");
  const isMicRequired = activeModules.includes("audio");

  const { remaining, isExpired } = useCountdown(context.config.duration_minutes, startedAt);

  useEffect(() => {
    if (isKickedOut) {
      if (tabSwitchCount > 3) {
        toast.error("You have been disconnected from the session due to repeated tab or window switching violations.", {
          duration: 6000,
        });
      } else if (fullscreenExitCount > 3) {
        toast.error("You have been disconnected from the session due to repeated fullscreen exit violations.", {
          duration: 6000,
        });
      } else {
        toast.error("You have been disconnected from the session due to a hardware (Camera/Microphone) access violation.", {
          duration: 6000,
        });
      }
      handleSubmit();
    }
  }, [isKickedOut, tabSwitchCount, fullscreenExitCount]);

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

  // ─── Prevent Context Menu (Right Click) Globally ───

  useEffect(() => {
    const isContextMenuEnabled = (context.config?.enable_context_menu_guard ?? true) !== false;
    if (!isContextMenuEnabled) return;

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    document.addEventListener("contextmenu", handleContextMenu);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [context.config?.enable_context_menu_guard]);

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

  // ─── Coding IDE States ────────────────────────────
  const [selectedLang, setSelectedLang] = useState<string>("");
  const [localWork, setLocalWork] = useState<Record<string, string>>({});
  const [isTerminalVisible, setIsTerminalVisible] = useState<boolean>(false);
  const [terminalHeight, setTerminalHeight] = useState<number>(250);
  const [activeTerminalTab, setActiveTerminalTab] = useState<"testCases" | "submit" | "console">("console");
  const [loadingTab, setLoadingTab] = useState<"testCases" | "submit" | "console" | null>(null);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [terminalLogs, setTerminalLogs] = useState<string>("");
  const [testResults, setTestResults] = useState<any[] | null>(null);
  const [submissionSummary, setSubmissionSummary] = useState<any[] | null>(null);
  const [selectedTestCaseIndex, setSelectedTestCaseIndex] = useState<number>(0);

  const pollTimerRef = useRef<NodeJS.Timeout | null>(null);
  const autoSaveTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastInitializedQuestionIdRef = useRef<string | null>(null);

  const flushCodeDraft = useCallback(async (qId: string, customWork?: Record<string, string>) => {
    const work = customWork || localWork;
    const q = sortedQuestions.find((x: any) => x.id === qId);
    if (!q || q.type !== "CODE") return;

    const rawLangs = q.languages || ["python"];
    const availableLangs = [...new Set(rawLangs.map(normalizeLanguageId))] as string[];
    const activeWorkArray: { lang: string; code: string }[] = [];

    availableLangs.forEach((l: string) => {
      const code = work[l];
      if (code !== undefined && code.trim().length > 0) {
        activeWorkArray.push({ lang: l, code: code });
      }
    });

    if (activeWorkArray.length === 0) return;

    setIsSaving(true);
    try {
      const token = await getIdToken();
      if (!token) return;

      const res = await fetch("/api/interviews/save-draft", {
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
          questionId: qId,
          active_work: activeWorkArray,
        }),
      });

      if (res.ok) {
        setLastSavedAt(new Date());
        setAnswers((prev) => ({
          ...prev,
          [qId]: {
            type: "CODE",
            lang: selectedLang,
            active_work: activeWorkArray,
          },
        }));
      } else {
        const data = await res.json();
        console.error("Save code draft failed:", data.error);
      }
    } catch (err) {
      console.error("Save code draft error:", err);
    } finally {
      setIsSaving(false);
    }
  }, [context, sortedQuestions, localWork, selectedLang]);

  const stopPolling = useCallback((finalLogs: string) => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setIsRunning(false);
    setLoadingTab(null);
    setTerminalLogs((prev) => prev + finalLogs);
  }, []);

  const pollExecutionStatus = useCallback((token: string, qId: string) => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
    }

    let attempts = 0;
    const maxAttempts = 60; // 60 * 1.5s = 90s (Matches Server Lock/Execution Timeout)

    pollTimerRef.current = setInterval(async () => {
      attempts++;
      if (attempts > maxAttempts) {
        stopPolling(">> Execution Timeout: No response from server after 90 seconds.\n");
        return;
      }

      try {
        const idToken = await getIdToken();
        if (!idToken) return;

        const url = `/api/interviews/session-answers?orgId=${context.orgId}&jobId=${context.jobId}&interviewId=${context.interviewId}&sessionId=${context.sessionId}&questionId=${qId}`;
        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${idToken}`,
          },
        });

        if (!res.ok) {
          console.error("Poll execution answers failed:", res.statusText);
          return;
        }

        const data = await res.json();
        const meta = data.meta || {};
        const isEvaluating = meta.is_evaluating === true;
        const latestToken = meta.active_token;

        const evals = data.evaluations || [];
        const currentEval = evals.find((e: any) => e.token === token);

        if (currentEval) {
          const type = currentEval.type || "EXECUTION";
          const logs = currentEval.logs || "";
          const timeVal = currentEval.time || "";
          const memoryVal = currentEval.memory || "";
          const results = currentEval.testResults || [];

          // Sync states
          if (type === "SUBMIT") {
            setSubmissionSummary(results);
            setActiveTerminalTab("submit");
          } else {
            setTestResults(results);
            if (results.length > 0) {
              setActiveTerminalTab("testCases");
            } else {
              setActiveTerminalTab("console");
            }
          }

          const stats = `\n>> Execution details: Time: ${timeVal}s, Memory: ${memoryVal} KB\n`;
          stopPolling(`>> ${type} Complete.\n\n${logs}${stats}`);

          // Update the main answers object with evaluations from polling
          setAnswers((prev) => {
            const prevAns = prev[qId] || {};
            return {
              ...prev,
              [qId]: {
                ...prevAns,
                meta: meta,
                evaluations: evals,
              },
            };
          });
        } else if (!isEvaluating && latestToken === token) {
          stopPolling(">> Error: Execution completed but no results were found.\n");
        }
      } catch (err) {
        console.error("Error polling execution answers:", err);
      }
    }, 1500);
  }, [context, stopPolling]);

  const initializeCodingState = useCallback((q: any) => {
    if (!q || q.type !== "CODE") return;

    // Gate the initialization to switch question events only (prevents autosave/polling loops)
    if (q.id === lastInitializedQuestionIdRef.current) return;
    lastInitializedQuestionIdRef.current = q.id;

    const ans = answers[q.id];
    const rawLangs = q.languages || ["python"];
    const availableLangs = [...new Set(rawLangs.map(normalizeLanguageId))] as string[];

    // 1. Determine active language
    const currentLang = ans?.lang ? normalizeLanguageId(ans.lang) : availableLangs[0];
    setSelectedLang(currentLang);

    // 2. Hydrate workspace map for ALL supported languages
    const workMap: Record<string, string> = {};
    availableLangs.forEach((l: string) => {
      let code = q.starterCodes?.[l] || "";
      if (!code && q.starterCodes) {
        const foundKey = Object.keys(q.starterCodes).find(k => normalizeLanguageId(k) === l);
        if (foundKey) {
          code = q.starterCodes[foundKey];
        }
      }
      if (!code) {
        code = `// Start coding in ${l} here...`;
      }

      if (ans && ans.type === "CODE" && Array.isArray(ans.active_work)) {
        const found = ans.active_work.find((item: any) => normalizeLanguageId(item.lang) === l);
        if (found) {
          code = found.code || "";
        }
      }
      workMap[l] = code;
    });

    setLocalWork(workMap);

    // 3. Hydrate previous runs and submits from candidate evaluations history
    const evals = ans?.evaluations || [];
    const runEvals = evals.filter((e: any) => e.type === "RUN" || e.type === "EXECUTION");
    const submitEvals = evals.filter((e: any) => e.type === "SUBMIT");

    const latestRun = runEvals.length > 0 ? runEvals[runEvals.length - 1] : null;
    const latestSubmit = submitEvals.length > 0 ? submitEvals[submitEvals.length - 1] : null;
    const latestEval = evals.length > 0 ? evals[evals.length - 1] : null;

    setTestResults(latestRun?.testResults || null);
    setSubmissionSummary(latestSubmit?.testResults || null);
    setTerminalLogs(latestEval?.logs || "");
    setIsRunning(false);
    setLoadingTab(null);
    setSelectedTestCaseIndex(0);

    // Determine active terminal tab based on the latest evaluation
    if (latestEval) {
      if (latestEval.type === "SUBMIT") {
        setActiveTerminalTab("submit");
      } else if (latestRun && latestRun.testResults && latestRun.testResults.length > 0) {
        setActiveTerminalTab("testCases");
      } else {
        setActiveTerminalTab("console");
      }
    } else {
      setActiveTerminalTab("console");
    }

    // 4. Self-healing check (restores monitor on page reload if compilation is currently active)
    const meta = ans?.meta;
    if (meta?.is_evaluating === true && meta?.active_token) {
      setIsRunning(true);
      setIsTerminalVisible(true);
      setTerminalLogs(">> Resuming execution monitor...\n");
      const activeTab = meta.status === "PENDING" && meta.last_result?.type === "SUBMIT" ? "submit" : "testCases";
      setActiveTerminalTab(activeTab as any);
      setLoadingTab(activeTab as any);
      pollExecutionStatus(meta.active_token, q.id);
    }
  }, [answers, pollExecutionStatus]);

  const handleRunCode = async (isSubmit: boolean) => {
    const q = sortedQuestions[currentQuestionIndex];
    if (!q || q.type !== "CODE" || isRunning) return;

    const code = localWork[selectedLang] || "";
    if (!code.trim()) {
      toast.error("Please write some code before running.");
      return;
    }



    // Save draft first to keep it fully synced
    await flushCodeDraft(q.id);

    setIsRunning(true);
    setIsTerminalVisible(true);
    setTerminalLogs(`>> Initiating execution environment for ${selectedLang}...\n`);
    const targetTab = isSubmit ? "submit" : "testCases";
    setActiveTerminalTab(targetTab);
    setLoadingTab(targetTab);

    try {
      const idToken = await getIdToken();
      if (!idToken) {
        toast.error("Authentication expired. Please log in again.");
        setIsRunning(false);
        setLoadingTab(null);
        return;
      }

      const res = await fetch("/api/interviews/execute", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          orgId: context.orgId,
          jobId: context.jobId,
          interviewId: context.interviewId,
          sessionId: context.sessionId,
          questionId: q.id,
          lang: selectedLang,
          code: code,
          isSubmit: isSubmit,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setIsRunning(false);
        setLoadingTab(null);
        const errMsg = res.status === 429
          ? ">> Server is busy with another execution. Please wait.\n"
          : `>> Trigger Error: ${data.error || "Execution failed"}\n`;
        setTerminalLogs((prev) => prev + errMsg);
        toast.error(data.error || "Failed to trigger code execution");
        return;
      }

      if (data.token) {
        pollExecutionStatus(data.token, q.id);
      }
    } catch (err) {
      console.error("Execute code trigger error:", err);
      setIsRunning(false);
      setLoadingTab(null);
      setTerminalLogs((prev) => prev + `>> Trigger Error: Network request failed\n`);
      toast.error("Network error. Failed to execute code.");
    }
  };

  const handleCodeChange = (lang: string, code: string) => {
    setLocalWork((prev) => ({
      ...prev,
      [lang]: code,
    }));
  };

  // Synchronize local workspace state on question loads
  useEffect(() => {
    const q = sortedQuestions[currentQuestionIndex];
    if (q && q.type === "CODE") {
      initializeCodingState(q);
    }

    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [currentQuestionIndex, sortedQuestions, initializeCodingState]);

  // Set up auto-saving (every 30 seconds) for CODE questions
  useEffect(() => {
    const q = sortedQuestions[currentQuestionIndex];
    if (!q || q.type !== "CODE") return;

    autoSaveTimerRef.current = setInterval(() => {
      flushCodeDraft(q.id);
    }, 30000);

    return () => {
      if (autoSaveTimerRef.current) {
        clearInterval(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [currentQuestionIndex, sortedQuestions, flushCodeDraft]);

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

    const currentQuestion = sortedQuestions[currentQuestionIndex];
    if (currentQuestion) {
      if (currentQuestion.type === "CODE") {
        flushCodeDraft(currentQuestion.id);
      } else {
        flushPendingText(currentQuestion.id);
      }
    }

    setCurrentQuestionIndex(newIndex);
  }, [currentQuestionIndex, sortedQuestions, flushPendingText, flushCodeDraft]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (debouncedTimerRef.current) clearTimeout(debouncedTimerRef.current);
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (autoSaveTimerRef.current) clearInterval(autoSaveTimerRef.current);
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
    const currentQuestion = sortedQuestions[currentQuestionIndex];
    if (currentQuestion) {
      if (currentQuestion.type === "CODE") {
        await flushCodeDraft(currentQuestion.id);
      } else {
        flushPendingText(currentQuestion.id);
      }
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

  // Defensive lock-out overlay if required hardware is disabled during active session
  if (startedAt && (isCameraMuted || isMicMuted)) {
    return (
      <div className="fixed inset-0 z-[110] bg-black/95 backdrop-blur-md flex items-center justify-center p-4">
        <div className="bg-[var(--color-bg-secondary)] border border-red-500/20 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl flex flex-col items-center gap-6">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center animate-pulse">
            <HiOutlineMicrophone className="w-8 h-8 text-red-500" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[var(--color-text)]">Hardware Stream Terminated</h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              {isCameraMuted && isMicMuted
                ? "Both camera and microphone access are required. Your session is being terminated due to hardware disconnection."
                : isCameraMuted
                ? "Your camera stream is required for this session. Your session is being terminated due to camera disconnection."
                : "Your microphone stream is required for this session. Your session is being terminated due to microphone disconnection."}
            </p>
          </div>
          <div className="w-full bg-red-500/10 border border-red-500/20 rounded-2xl p-4 text-xs text-red-400 font-semibold flex flex-col items-center gap-3">
            <span>⚠️ Saving your progress and auto-submitting the interview...</span>
            <span className="w-6 h-6 border-2 border-red-500/25 border-t-red-500 rounded-full animate-spin" />
          </div>
        </div>
      </div>
    );
  }

  // Defensive lock-out overlay if fullscreen is exited during active session
  const isFsGuardActive = (context.config?.enable_fullscreen_guard ?? true) !== false;
  if (startedAt && isFsGuardActive && !isFullscreen && !isSubmitting) {
    return (
      <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
        <div className="bg-[var(--color-bg-secondary)] border border-red-500/20 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl flex flex-col items-center gap-6">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center animate-pulse">
            <HiOutlineLockClosed className="w-8 h-8 text-red-500" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[var(--color-text)]">Fullscreen Mode Required</h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              This is a secure interview environment. You must remain in fullscreen mode to view questions and submit answers.
            </p>
          </div>
          <button
            onClick={() => {
              proctoring.requestFullscreen();
            }}
            className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition duration-200 shadow-md cursor-pointer outline-none"
          >
            Re-enter Fullscreen
          </button>
          <div className="w-full bg-red-500/10 border border-red-500/20 rounded-2xl p-4 text-xs text-red-400 font-semibold">
            ⚠️ Exiting fullscreen repeatedly will result in automatic submission. (Exits: {fullscreenExitCount}/3)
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
          <main className="flex-1 p-4 sm:p-6 overflow-hidden min-h-0">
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
                  
                  <div className="prose prose-invert max-w-none text-sm text-[var(--color-text)] leading-relaxed font-medium select-none">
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
                <div className="lg:col-span-7 flex flex-col bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 overflow-hidden lg:h-full">
                  <h3 className="text-sm font-bold text-[var(--color-text-secondary)] uppercase tracking-wider mb-4">
                    Your Answer
                  </h3>

                  <div className="flex-1 flex flex-col min-h-0">
                    {activeQuestion.type === "MCQ" && (
                      <div className="space-y-3 overflow-y-auto flex-1 pr-1">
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
                      <div className="space-y-3 overflow-y-auto flex-1 pr-1">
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
                      <div className="flex-1 flex flex-col gap-3 min-h-0">
                        <textarea
                          value={answers[activeQuestion.id] || ""}
                          onChange={(e) => handleAnswerChange(activeQuestion.id, activeQuestion.type, e.target.value)}
                          onBlur={() => flushPendingText(activeQuestion.id)}
                          placeholder="Type your detailed answer here. Markdown formatting is supported..."
                          className="w-full flex-1 p-4 rounded-xl bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] focus:border-indigo-500 focus:outline-none text-white text-sm leading-relaxed resize-none transition duration-200 min-h-0"
                        />
                        <div className="flex justify-between items-center text-xs text-[var(--color-text-secondary)] font-mono font-bold">
                          <span>{getWordCount(answers[activeQuestion.id] || "")} words</span>
                          <span>{(answers[activeQuestion.id] || "").length} characters</span>
                        </div>
                      </div>
                    )}

                    {activeQuestion.type === "CODE" && (
                      <div className="flex-1 flex flex-col min-h-0 h-full relative">
                        {/* Editor Header Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--color-border)] mb-3 shrink-0">
                          {/* Language Tabs */}
                          <div className="flex items-center gap-1.5 overflow-x-auto">
                            {(() => {
                              const rawLangs = activeQuestion.languages || ["python"];
                              const normalizedLangs = [...new Set(rawLangs.map(normalizeLanguageId))] as string[];
                              return normalizedLangs.map((lang: string) => {
                                const isActive = lang === selectedLang;
                                return (
                                  <button
                                    key={lang}
                                    onClick={() => setSelectedLang(lang)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition select-none cursor-pointer outline-none ${
                                      isActive
                                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/20"
                                        : "bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-white"
                                    }`}
                                  >
                                    {lang === "python" ? "Python" :
                                     lang === "java" ? "Java" :
                                     lang === "cpp" ? "C++" :
                                     lang === "c" ? "C" :
                                     lang === "javascript" ? "TypeScript" :
                                     lang.toUpperCase()}
                                  </button>
                                );
                              });
                            })()}
                          </div>

                          {/* Toolbar Actions */}
                          <div className="flex items-center gap-2">
                            {/* Toggle Terminal */}
                            <button
                              onClick={() => setIsTerminalVisible(!isTerminalVisible)}
                              className={`p-2 rounded-lg border transition cursor-pointer select-none outline-none ${
                                isTerminalVisible
                                  ? "bg-indigo-500/10 border-indigo-500 text-indigo-400"
                                  : "bg-[var(--color-bg-tertiary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-white"
                              }`}
                              title="Toggle Terminal"
                            >
                              <HiOutlineTerminal className="w-4 h-4" />
                            </button>

                            {/* Run Code */}
                            <button
                              onClick={() => handleRunCode(false)}
                              disabled={isRunning}
                              className="px-3.5 py-1.5 rounded-lg bg-green-600/15 border border-green-500/30 text-green-400 text-xs font-bold transition hover:bg-green-600/25 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-1.5 select-none cursor-pointer outline-none"
                            >
                              <HiPlay className="w-3.5 h-3.5" />
                              <span>RUN</span>
                            </button>

                            {/* Submit Solution */}
                            <button
                              onClick={() => handleRunCode(true)}
                              disabled={isRunning}
                              className="px-3.5 py-1.5 rounded-lg bg-orange-600/15 border border-orange-500/30 text-orange-400 text-xs font-bold transition hover:bg-orange-600/25 disabled:opacity-50 disabled:pointer-events-none flex items-center gap-1.5 select-none cursor-pointer outline-none"
                            >
                              <HiOutlineUpload className="w-3.5 h-3.5" />
                              <span>SUBMIT</span>
                            </button>
                          </div>
                        </div>

                        {/* Editor Space */}
                        <div className="flex-1 flex overflow-hidden bg-[#0d1117] rounded-xl border border-[var(--color-border)] relative min-h-0">
                          {/* Line Number Gutter */}
                          <div
                            id="editor-gutter"
                            className="w-10 bg-[#090d13] text-right pr-2.5 select-none border-r border-[var(--color-border)] font-mono text-[11px] text-white/25 overflow-hidden py-4 shrink-0"
                          >
                            {Array.from({ length: Math.max(1, (localWork[selectedLang] || "").split("\n").length) }).map((_, i) => (
                              <div key={i} style={{ height: "20px", lineHeight: "20px" }}>
                                {i + 1}
                              </div>
                            ))}
                          </div>

                          {/* Code Input Textarea */}
                          <textarea
                            id="workspace-code-textarea"
                            value={localWork[selectedLang] || ""}
                            onChange={(e) => handleCodeChange(selectedLang, e.target.value)}
                            onScroll={(e) => {
                              const gutter = document.getElementById("editor-gutter");
                              if (gutter) gutter.scrollTop = e.currentTarget.scrollTop;
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Tab") {
                                e.preventDefault();
                                const start = e.currentTarget.selectionStart;
                                const end = e.currentTarget.selectionEnd;
                                const val = e.currentTarget.value;
                                const newVal = val.substring(0, start) + "    " + val.substring(end);
                                setLocalWork((prev) => ({
                                  ...prev,
                                  [selectedLang]: newVal,
                                }));
                                setTimeout(() => {
                                  e.currentTarget.selectionStart = e.currentTarget.selectionEnd = start + 4;
                                }, 0);
                              }
                            }}
                            className="flex-1 bg-transparent text-white font-mono text-[11px] p-4 focus:outline-none resize-none h-full overflow-y-auto leading-5"
                            style={{ lineHeight: "20px", whiteSpace: "pre", wordBreak: "normal" }}
                            placeholder="// Write your code here..."
                          />
                        </div>

                        {/* Mock Terminal (Inside Workspace, at the bottom) */}
                        {isTerminalVisible && (
                          <div 
                            className="mt-3 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl overflow-hidden flex flex-col shrink-0 relative"
                            style={{ height: `${terminalHeight}px` }}
                          >
                            {/* Drag Handle */}
                            <div
                              onMouseDown={(e) => {
                                e.preventDefault();
                                const startY = e.clientY;
                                const startH = terminalHeight;
                                const handleMouseMove = (moveEvent: MouseEvent) => {
                                  const deltaY = moveEvent.clientY - startY;
                                  const newH = Math.max(120, Math.min(600, startH - deltaY));
                                  setTerminalHeight(newH);
                                };
                                const handleMouseUp = () => {
                                  window.removeEventListener("mousemove", handleMouseMove);
                                  window.removeEventListener("mouseup", handleMouseUp);
                                };
                                window.addEventListener("mousemove", handleMouseMove);
                                window.addEventListener("mouseup", handleMouseUp);
                              }}
                              className="h-1 bg-[var(--color-border)] hover:bg-indigo-500/50 cursor-ns-resize transition-colors w-full shrink-0"
                            />

                            {/* Terminal Tabs / Close Bar */}
                            <div className="h-9 px-3 bg-black/40 border-b border-[var(--color-border)] flex items-center justify-between shrink-0">
                              <div className="flex items-center gap-1.5 h-full">
                                {(["testCases", "submit", "console"] as const).map((tab) => {
                                  const isActive = activeTerminalTab === tab;
                                  const label = tab === "testCases" ? "Test Cases" :
                                                tab === "submit" ? "Submit" : "Console";
                                  return (
                                    <button
                                      key={tab}
                                      onClick={() => setActiveTerminalTab(tab)}
                                      className={`px-3 h-full text-[10px] uppercase font-bold tracking-wider transition border-b-2 select-none cursor-pointer outline-none ${
                                        isActive
                                          ? "text-white border-green-400"
                                          : "text-[var(--color-text-secondary)] border-transparent hover:text-white"
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>

                              <button
                                onClick={() => setIsTerminalVisible(false)}
                                className="text-[var(--color-text-secondary)] hover:text-white p-1 rounded transition select-none cursor-pointer outline-none"
                              >
                                <HiOutlineX className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* Tab Content Panel */}
                            <div className="flex-1 overflow-y-auto p-4 font-mono text-xs bg-[#090d13] text-[#D4D4D4] relative">
                              
                              {/* 1. Test Cases View */}
                              {activeTerminalTab === "testCases" && (() => {
                                const baseCases = activeQuestion.publicTestCases?.map((tc: any, idx: number) => ({
                                  id: tc.id || `tc_${idx}`,
                                  input: tc.input || "",
                                  inputs: tc.inputs || null,
                                  expected: tc.output || tc.expected || "",
                                  actual: null,
                                  passed: false,
                                })) || [];

                                const resultsToShow = baseCases.map((base: any, idx: number) => {
                                  if (testResults && idx < testResults.length) {
                                    return {
                                      ...base,
                                      ...testResults[idx],
                                      inputs: testResults[idx].inputs || base.inputs,
                                    };
                                  }
                                  return base;
                                });

                                if (resultsToShow.length === 0) {
                                  return <div className="text-center py-8 text-white/40">No test cases available</div>;
                                }

                                const activeIdx = Math.min(selectedTestCaseIndex, resultsToShow.length - 1);
                                const currentCase = resultsToShow[activeIdx];
                                const hasRun = testResults !== null;
                                const isRedacted = hasRun && currentCase.actual === null && currentCase.expected === null;

                                return (
                                  <div className="flex gap-4 h-full min-h-0">
                                    {/* Sidebar */}
                                    <div className="w-28 border-r border-white/5 pr-3 overflow-y-auto flex flex-col gap-1 shrink-0">
                                      {resultsToShow.map((tc: any, idx: number) => {
                                        const isSel = idx === activeIdx;
                                        return (
                                          <button
                                            key={tc.id}
                                            onClick={() => setSelectedTestCaseIndex(idx)}
                                            className={`w-full text-left p-2 rounded-lg text-[10px] font-bold flex items-center gap-1.5 transition select-none cursor-pointer outline-none ${
                                              isSel ? "bg-white/10 text-white" : "text-white/40 hover:text-white/70"
                                            }`}
                                          >
                                            <span className={`w-1.5 h-1.5 rounded-full ${
                                              hasRun
                                                ? tc.passed
                                                  ? "bg-green-400"
                                                  : "bg-red-400"
                                                : "bg-white/20"
                                            }`} />
                                            <span>Case {idx + 1}</span>
                                          </button>
                                        );
                                      })}
                                    </div>

                                    {/* Detail Panel */}
                                    <div className="flex-1 overflow-y-auto space-y-3">
                                      {isRedacted ? (
                                        <div className="p-3 bg-indigo-950/30 border border-indigo-500/20 rounded-lg flex items-center gap-2.5">
                                          <HiOutlineLockClosed className="w-5 h-5 text-indigo-400" />
                                          <div>
                                            <div className="text-white font-bold text-xs">Hidden Test Case</div>
                                            <div className="text-[10px] text-white/50">Detailed inputs and outputs are hidden for grading security.</div>
                                          </div>
                                        </div>
                                      ) : (
                                        <>
                                          <div>
                                            <div className="text-[9px] uppercase tracking-wider text-white/30 font-bold mb-1">Input</div>
                                            {currentCase.inputs && Object.keys(currentCase.inputs).length > 0 ? (
                                              <div className="p-2 bg-black/40 rounded text-[10px] space-y-1 overflow-x-auto">
                                                {Object.keys(currentCase.inputs).map((key) => (
                                                  <div key={key} className="flex gap-2">
                                                    <span className="text-indigo-400 font-semibold">{key}:</span>
                                                    <span className="text-white/80 select-all font-mono whitespace-pre-wrap">{String(currentCase.inputs[key])}</span>
                                                  </div>
                                                ))}
                                              </div>
                                            ) : (
                                              <pre className="p-2 bg-black/40 rounded text-[10px] select-all overflow-x-auto whitespace-pre-wrap">{currentCase.input || "(Empty)"}</pre>
                                            )}
                                          </div>
                                          <div>
                                            <div className="text-[9px] uppercase tracking-wider text-white/30 font-bold mb-1">Expected Output</div>
                                            <pre className="p-2 bg-black/40 rounded text-[10px] select-all overflow-x-auto whitespace-pre-wrap">{currentCase.expected || "(Empty)"}</pre>
                                          </div>
                                          <div>
                                            <div className="text-[9px] uppercase tracking-wider text-white/30 font-bold mb-1">Actual Output</div>
                                            <pre className={`p-2 bg-black/40 rounded text-[10px] select-all overflow-x-auto whitespace-pre-wrap ${
                                              hasRun && !currentCase.passed ? "text-red-400" : "text-white/70"
                                            }`}>{hasRun ? (currentCase.actual || currentCase.error || "(Empty)") : "(Not run yet)"}</pre>
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                );
                              })()}

                              {/* 2. Submit View */}
                              {activeTerminalTab === "submit" && (() => {
                                if (!submissionSummary || submissionSummary.length === 0) {
                                  return (
                                    <div className="flex flex-col items-center justify-center text-center py-8 text-white/30 gap-1.5">
                                      <HiOutlineUpload className="w-6 h-6 opacity-35" />
                                      <span>Ready for Evaluation.<br />Submit your solution to evaluate all test cases.</span>
                                    </div>
                                  );
                                }
                                return (
                                  <div className="space-y-2">
                                    {submissionSummary.map((res: any, idx: number) => (
                                      <div
                                        key={res.id || idx}
                                        className={`p-3 rounded-lg border flex items-center justify-between bg-white/[0.02] ${
                                          res.passed
                                            ? "border-green-500/10"
                                            : "border-red-500/10"
                                        }`}
                                      >
                                        <div className="flex items-center gap-2">
                                          <span className={`w-2 h-2 rounded-full ${res.passed ? "bg-green-400" : "bg-red-400"}`} />
                                          <span className="font-bold text-white text-[11px]">Test Case #{idx + 1}</span>
                                        </div>
                                        <span className={`font-black text-[9px] tracking-wider ${res.passed ? "text-green-400" : "text-red-400"}`}>
                                          {res.passed ? "PASSED" : "FAILED"}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                );
                              })()}

                              {/* 3. Console View */}
                              {activeTerminalTab === "console" && (
                                <pre className="whitespace-pre-wrap leading-relaxed select-all text-[11px] text-white/80">
                                  {terminalLogs.trim() || "Waiting for execution..."}
                                </pre>
                              )}

                              {/* Loading overlay */}
                              {loadingTab === activeTerminalTab && (
                                <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-3 z-10">
                                  <span className="w-6 h-6 border-2 border-indigo-500/20 border-t-indigo-400 rounded-full animate-spin" />
                                  <span className="text-[11px] text-white/70 font-semibold tracking-wider">Evaluating Code...</span>
                                </div>
                              )}

                            </div>
                          </div>
                        )}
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

        {/* Draggable Webcam Thumbnail */}
        {isCameraRequired && <WebcamThumbnail />}
      </div>

      {/* Submit Modal */}
      <SubmitModal
        isOpen={showSubmitModal}
        isSubmitting={isSubmitting}
        onConfirm={handleSubmit}
        onCancel={() => setShowSubmitModal(false)}
      />

      {/* Workspace Lock Blur Overlay */}
      {((context.config?.enable_mouseleave_guard ?? true) !== false) && isCursorOutside && startedAt && !isSubmitting && (
        <div className="fixed inset-0 z-[90] bg-[var(--color-bg)]/60 backdrop-blur-lg flex items-center justify-center pointer-events-none select-none">
          <div className="bg-[var(--color-bg-secondary)] border border-yellow-500/20 rounded-3xl p-8 max-w-sm text-center shadow-2xl flex flex-col items-center gap-6">
            <div className="w-16 h-16 rounded-2xl bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center animate-pulse">
              <HiOutlineLockClosed className="w-8 h-8 text-yellow-500" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-[var(--color-text)]">Workspace Locked</h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Your cursor left the exam area. Move your pointer back inside this window to view questions and resume.
              </p>
            </div>
          </div>
        </div>
      )}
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

  if (context.deliveryMethod === "AI_INTERVIEW_WEB") {
    return <AISessionClient sessionId={sessionId} />;
  }

  return (
    <ProctoringProvider sessionContext={context}>
      <SessionInner context={context} onSubmitSuccess={handleSubmitSuccess} />
    </ProctoringProvider>
  );
}
