"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  startAIInterviewSession,
  submitAIInterviewSession,
  AIInterviewSessionContext,
} from "@/lib/actions/ai-interview/actions";
import {
  AIInterviewOrchestrator,
  QuestionData,
} from "@/lib/ai/interviewer/AIInterviewOrchestrator";
import { AIInterviewTurn, AIInterviewState } from "@/lib/models/ai-interview";
import { WaveformVisualizer } from "@/components/ai-interview/WaveformVisualizer";
import { SubtitleOverlay } from "@/components/ai-interview/SubtitleOverlay";
import { PromptCardViewer } from "@/components/ai-interview/PromptCardViewer";
import { ProctoringProvider, useProctoring } from "@/components/proctoring/ProctoringProvider";
import { WebcamThumbnail, ProctoringStatusPanel } from "./SessionClient";
import {
  HiOutlineClock as HiClockIcon,
  HiOutlineCheckCircle,
  HiOutlineExclamation,
  HiOutlineSparkles,
  HiOutlineAcademicCap,
  HiOutlineUpload,
  HiOutlineX,
  HiOutlineLockClosed,
  HiOutlineMicrophone,
  HiOutlineExclamationCircle,
} from "react-icons/hi";
import toast from "react-hot-toast";

interface AISessionClientProps {
  sessionId: string;
}

function AISessionInner({
  context,
  aiState,
  turns,
  interimTranscript,
  activeQuestion,
  activeQuestionIndex,
  webSessionContext,
  orchestratorRef,
}: {
  context: AIInterviewSessionContext;
  aiState: AIInterviewState;
  turns: AIInterviewTurn[];
  interimTranscript: string;
  activeQuestion: QuestionData | null;
  activeQuestionIndex: number;
  webSessionContext: any;
  orchestratorRef: React.RefObject<AIInterviewOrchestrator | null>;
}) {
  const router = useRouter();
  const proctoring = useProctoring();
  const {
    isFullscreen,
    isKickedOut,
    tabSwitchCount,
    fullscreenExitCount,
    isCameraMuted,
    isMicMuted,
  } = proctoring;

  const [isCursorOutside, setIsCursorOutside] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const hasStartedEngine = useRef(false);
  const hasTriggeredKickout = useRef(false);

  // ─── 1. Mouse Leave Guard ─────────────────────────
  useEffect(() => {
    const isMouseLeaveGuardActive =
      (webSessionContext.config?.enable_mouseleave_guard ?? true) !== false;
    if (!isMouseLeaveGuardActive) return;

    const handleMouseLeave = () => setIsCursorOutside(true);
    const handleMouseEnter = () => setIsCursorOutside(false);

    document.addEventListener("mouseleave", handleMouseLeave);
    document.addEventListener("mouseenter", handleMouseEnter);

    return () => {
      document.removeEventListener("mouseleave", handleMouseLeave);
      document.removeEventListener("mouseenter", handleMouseEnter);
    };
  }, [webSessionContext.config?.enable_mouseleave_guard]);

  // ─── 2. Prevent Context Menu (Right Click) ────────
  useEffect(() => {
    const isContextMenuEnabled =
      (webSessionContext.config?.enable_context_menu_guard ?? true) !== false;
    if (!isContextMenuEnabled) return;

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    document.addEventListener("contextmenu", handleContextMenu);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [webSessionContext.config?.enable_context_menu_guard]);

  // ─── 3. Prevent Accidental Page Exit (BeforeUnload)
  useEffect(() => {
    if (isSubmitting) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue =
        "Are you sure you want to exit the AI interview? Your progress will be saved.";
      return e.returnValue;
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isSubmitting]);

  // ─── 4. Media Engine Initialization ───────────────
  useEffect(() => {
    if (hasStartedEngine.current) return;
    hasStartedEngine.current = true;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: "user" },
          audio: true,
        });
        proctoring.startEngine(stream);
      } catch (err) {
        console.error("[AISessionInner] Failed to access media devices:", err);
        proctoring.startEngine(null);
      }
    })();
  }, [proctoring]);

  // ─── 5. Final Submit & Teardown Handler ───────────
  const handleFinalSubmit = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (orchestratorRef.current) {
        orchestratorRef.current.destroy();
      }

      // Stop proctoring engine & release camera/mic hardware tracks
      await proctoring.stopEngine();

      // Exit fullscreen if active
      if (typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }

      const res = await submitAIInterviewSession(context.sessionId, turns);
      if (res.success) {
        toast.success("AI Voice Interview Submitted!");
        router.replace("/dashboard");
      } else {
        toast.error(res.error || "Failed to submit interview");
        setIsSubmitting(false);
      }
    } catch (err: any) {
      console.error("[AISessionInner] Submit error:", err);
      toast.error(err.message || "An unexpected error occurred");
      setIsSubmitting(false);
    }
  }, [context.sessionId, turns, isSubmitting, proctoring, router, orchestratorRef]);

  // ─── 6. Reactive Kickout Listener ─────────────────
  useEffect(() => {
    if (isKickedOut && !hasTriggeredKickout.current) {
      hasTriggeredKickout.current = true;
      if (tabSwitchCount > 3) {
        toast.error(
          "Session terminated due to repeated tab/window switching violations.",
          { duration: 6000 }
        );
      } else if (fullscreenExitCount > 3) {
        toast.error(
          "Session terminated due to repeated fullscreen exit violations.",
          { duration: 6000 }
        );
      } else {
        toast.error(
          "Session terminated due to hardware (Camera/Mic) access violations.",
          { duration: 6000 }
        );
      }
      handleFinalSubmit();
    }
  }, [isKickedOut, tabSwitchCount, fullscreenExitCount, handleFinalSubmit]);

  const isFsGuardActive =
    (webSessionContext.config?.enable_fullscreen_guard ?? true) !== false;
  const isMouseLeaveGuardActive =
    (webSessionContext.config?.enable_mouseleave_guard ?? true) !== false;

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)] text-[var(--color-text)] flex flex-col relative">
      {/* Draggable Webcam Thumbnail Overlay */}
      <WebcamThumbnail />

      {/* Top Header Bar */}
      <header className="h-16 px-6 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <HiOutlineSparkles className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight">{context.interviewTitle}</h1>
            <span className="text-[10px] uppercase font-semibold text-[var(--color-text-secondary)] tracking-wider">
              AI Voice Interview • {context.aiConfig.persona.replace("_", " ")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-xs font-mono font-medium">
            <HiClockIcon className="w-4 h-4 text-indigo-400" />
            <span>Topic {activeQuestionIndex + 1} of {context.questions.length}</span>
          </div>

          <button
            onClick={() => setShowSubmitModal(true)}
            disabled={isSubmitting}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition shadow-sm disabled:opacity-50"
          >
            <HiOutlineUpload className="w-4 h-4" />
            <span>Submit Interview</span>
          </button>
        </div>
      </header>

      {/* Main Content Layout Grid */}
      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 max-w-7xl mx-auto w-full">
        {/* Left Column: Waveform & Subtitles */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          <WaveformVisualizer state={aiState as any} />
          <SubtitleOverlay turns={turns} interimTranscript={interimTranscript} />
        </div>

        {/* Right Column: Visual Prompt Cards, Topics List & Proctoring Panel */}
        <div className="flex flex-col gap-6">
          {activeQuestion?.promptCard ? (
            <PromptCardViewer card={activeQuestion.promptCard} />
          ) : (
            <div className="p-5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl flex flex-col gap-3">
              <div className="flex items-center gap-2 text-indigo-400">
                <HiOutlineAcademicCap className="w-5 h-5" />
                <h3 className="text-xs font-bold uppercase tracking-wider">Current Topic</h3>
              </div>
              <p className="text-sm font-medium text-[var(--color-text)] leading-relaxed">
                {activeQuestion?.text || "Conversation initialising..."}
              </p>
            </div>
          )}

          {/* Questions Topics Progress Checklist */}
          <div className="p-5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl flex flex-col gap-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
              Interview Topics
            </h4>
            <div className="flex flex-col gap-2">
              {context.questions.map((q, idx) => {
                const isCurrent = idx === activeQuestionIndex;
                const isPast = idx < activeQuestionIndex;
                return (
                  <div
                    key={q.questionId}
                    className={`flex items-center justify-between p-3 rounded-2xl border text-xs font-medium transition-all ${
                      isCurrent
                        ? "bg-indigo-500/10 border-indigo-500/30 text-indigo-300"
                        : isPast
                        ? "bg-emerald-500/5 border-emerald-500/20 text-emerald-400"
                        : "bg-[var(--color-bg-tertiary)] border-[var(--color-border)] text-[var(--color-text-secondary)] opacity-60"
                    }`}
                  >
                    <span className="truncate pr-2">Topic {idx + 1}: {q.text}</span>
                    {isPast ? (
                      <HiOutlineCheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : isCurrent ? (
                      <span className="w-2 h-2 rounded-full bg-indigo-500 animate-ping shrink-0" />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Real-time Proctoring Status HUD Panel */}
          <div className="p-5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl">
            <ProctoringStatusPanel sessionContext={webSessionContext} />
          </div>
        </div>
      </main>

      {/* Defensive lock-out overlay if required hardware is disabled during active session */}
      {context.startedAt && (isCameraMuted || isMicMuted) && (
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
      )}

      {/* Defensive lock-out overlay if fullscreen is exited during active session */}
      {context.startedAt && isFsGuardActive && !isFullscreen && !isSubmitting && (
        <div className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[var(--color-bg-secondary)] border border-red-500/20 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl flex flex-col items-center gap-6">
            <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center animate-pulse">
              <HiOutlineLockClosed className="w-8 h-8 text-red-500" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-[var(--color-text)]">Fullscreen Mode Required</h2>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                This is a secure interview environment. You must remain in fullscreen mode during your AI Voice Interview.
              </p>
            </div>
            <button
              onClick={() => proctoring.requestFullscreen()}
              className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition duration-200 shadow-md cursor-pointer outline-none"
            >
              Re-enter Fullscreen
            </button>
            <div className="w-full bg-red-500/10 border border-red-500/20 rounded-2xl p-4 text-xs text-red-400 font-semibold">
              ⚠️ Exiting fullscreen repeatedly will result in automatic submission. (Exits: {fullscreenExitCount}/3)
            </div>
          </div>
        </div>
      )}

      {/* Workspace Lock Blur Overlay */}
      {isMouseLeaveGuardActive && isCursorOutside && context.startedAt && !isSubmitting && (
        <div className="fixed inset-0 z-[90] bg-[var(--color-bg-primary)]/60 backdrop-blur-lg flex items-center justify-center pointer-events-none select-none">
          <div className="bg-[var(--color-bg-secondary)] border border-yellow-500/20 rounded-3xl p-8 max-w-sm text-center shadow-2xl flex flex-col items-center gap-6">
            <div className="w-16 h-16 rounded-2xl bg-yellow-500/10 border border-yellow-500/20 flex items-center justify-center animate-pulse">
              <HiOutlineLockClosed className="w-8 h-8 text-yellow-500" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-bold text-[var(--color-text)]">Workspace Locked</h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Your cursor left the exam area. Move your pointer back inside this window to resume your interview.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* End & Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-8 max-w-md w-full shadow-2xl">
            <div className="text-center">
              <div className="w-14 h-14 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center mx-auto mb-4">
                <HiOutlineUpload className="w-7 h-7 text-indigo-500" />
              </div>
              <h2 className="text-xl font-bold text-[var(--color-text)] mb-2">Submit AI Interview?</h2>
              <p className="text-[var(--color-text-secondary)] text-sm mb-6">
                Are you sure you want to complete and submit your AI Voice Interview now? Your transcript will be finalized and evaluated.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowSubmitModal(false)}
                disabled={isSubmitting}
                className="flex-1 py-3 rounded-xl border border-[var(--color-border)] text-[var(--color-text)] font-medium hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleFinalSubmit}
                disabled={isSubmitting}
                className="flex-1 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? (
                  <span className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                ) : (
                  "Confirm & Submit"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AISessionClient({ sessionId }: AISessionClientProps) {
  const router = useRouter();
  const [context, setContext] = useState<AIInterviewSessionContext | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aiState, setAiState] = useState<AIInterviewState>("GREETING");
  const [turns, setTurns] = useState<AIInterviewTurn[]>([]);
  const [activeQuestion, setActiveQuestion] = useState<QuestionData | null>(null);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState<number>(0);
  const [interimTranscript, setInterimTranscript] = useState<string>("");

  const orchestratorRef = useRef<AIInterviewOrchestrator | null>(null);

  useEffect(() => {
    async function initSession() {
      try {
        const res = await startAIInterviewSession(sessionId);
        if (!res.success || !res.data) {
          setError(res.error || "Failed to start AI interview session");
          setIsLoading(false);
          return;
        }

        setContext(res.data);
        setTurns(res.data.transcript || []);
        setIsLoading(false);

        // Instantiate Orchestrator
        const orchestrator = new AIInterviewOrchestrator(
          res.data.sessionId,
          res.data.candidateName || "Candidate",
          res.data.aiConfig.persona,
          res.data.aiConfig.voice,
          res.data.aiConfig.max_probes_per_question,
          res.data.questions,
          res.data.transcript,
          {
            onStateChange: (state) => setAiState(state),
            onTurnAdded: (turn) => setTurns((prev) => [...prev, turn]),
            onActiveQuestionChanged: (q, idx) => {
              setActiveQuestion(q);
              setActiveQuestionIndex(idx);
            },
            onCompleted: () => {
              toast.success("AI Voice Interview Completed!");
            },
            onError: (err) => toast.error(err),
          }
        );

        orchestratorRef.current = orchestrator;
        orchestrator.startSession();
      } catch (err: any) {
        console.error("[AISessionClient] Error:", err);
        setError(err.message || "An unexpected error occurred");
        setIsLoading(false);
      }
    }

    initSession();

    return () => {
      if (orchestratorRef.current) {
        orchestratorRef.current.destroy();
      }
    };
  }, [sessionId]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[var(--color-bg-primary)] flex flex-col items-center justify-center p-6 text-[var(--color-text)]">
        <HiOutlineSparkles className="w-12 h-12 text-indigo-500 animate-spin mb-4" />
        <h2 className="text-xl font-bold tracking-tight">Initializing AI Voice Interviewer...</h2>
        <p className="text-xs text-[var(--color-text-secondary)] mt-2">
          Loading neural voice engine, proctoring guard, and question rubrics.
        </p>
      </div>
    );
  }

  if (error || !context) {
    return (
      <div className="min-h-screen bg-[var(--color-bg-primary)] flex flex-col items-center justify-center p-6 text-[var(--color-text)]">
        <div className="p-4 rounded-full bg-red-500/10 border border-red-500/20 text-red-400 mb-4">
          <HiOutlineExclamation className="w-10 h-10" />
        </div>
        <h2 className="text-lg font-bold">Interview Access Error</h2>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1 mb-6">{error}</p>
        <button
          onClick={() => router.push("/dashboard")}
          className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-lg transition-all"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const webSessionContext = {
    sessionId: context.sessionId,
    orgId: context.orgId,
    jobId: context.jobId,
    interviewId: context.interviewId,
    candidateEmail: context.candidateEmail,
    candidateName: context.candidateName,
    status: context.status,
    interviewTitle: context.interviewTitle,
    duration: 60,
    scheduledStart: context.startedAt,
    scheduledEnd: null,
    startedAt: context.startedAt,
    snapshot: [],
    answers: {},
    preflight: { camera: true, microphone: true, calibration_completed: true },
    config: {
      active_modules: ["face", "object", "audio"],
      forbidden_objects: ["cell phone", "book"],
      multiple_face_detection: true,
      tab_switch_tolerance: 3,
      duration_minutes: 60,
      audio_enabled: true,
      noise_sensitivity: 0.01,
      face_absence_timeout: 3,
      gaze_sensitivity: 0.2,
      enable_fullscreen_guard: true,
      enable_tab_switch_guard: true,
      enable_copy_paste_guard: true,
      enable_mouseleave_guard: true,
      enable_context_menu_guard: true,
    },
    deliveryMethod: "AI_INTERVIEW_WEB" as const,
  };

  return (
    <ProctoringProvider sessionContext={webSessionContext as any}>
      <AISessionInner
        context={context}
        aiState={aiState}
        turns={turns}
        interimTranscript={interimTranscript}
        activeQuestion={activeQuestion}
        activeQuestionIndex={activeQuestionIndex}
        webSessionContext={webSessionContext}
        orchestratorRef={orchestratorRef}
      />
    </ProctoringProvider>
  );
}
