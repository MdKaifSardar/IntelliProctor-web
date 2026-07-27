"use client";

import React, { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  startAIInterviewSession,
  AIInterviewSessionContext,
} from "@/lib/actions/ai-interview/actions";
import {
  AIInterviewOrchestrator,
  QuestionData,
} from "@/lib/ai/interviewer/AIInterviewOrchestrator";
import { AIInterviewTurn, AIInterviewState } from "@/lib/models/ai-interview";
import { WaveformVisualizer } from "@/components/ai-interview/WaveformVisualizer";
import { SubtitleReel } from "@/components/ai-interview/SubtitleReel";
import { PromptCardViewer } from "@/components/ai-interview/PromptCardViewer";
import { ProctoringProvider } from "@/components/proctoring/ProctoringProvider";
import { HiOutlineClock as HiClockIcon, HiOutlineShieldCheck, HiOutlineCheckCircle, HiOutlineExclamation, HiOutlineSparkles, HiOutlineAcademicCap } from "react-icons/hi";
import toast from "react-hot-toast";

interface AISessionClientProps {
  sessionId: string;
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
              setTimeout(() => {
                router.push(`/dashboard`);
              }, 3000);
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
  }, [sessionId, router]);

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
      <div className="min-h-screen bg-[var(--color-bg-primary)] text-[var(--color-text)] flex flex-col">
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
          </div>
        </header>

        {/* Main Content Layout Grid */}
        <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 max-w-7xl mx-auto w-full">
          {/* Left Column: Waveform & Subtitles */}
          <div className="lg:col-span-2 flex flex-col gap-6">
            <WaveformVisualizer state={aiState as any} />
            <SubtitleReel turns={turns} interimTranscript={interimTranscript} />
          </div>

          {/* Right Column: Visual Prompt Cards & Topics List */}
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
          </div>
        </main>
      </div>
    </ProctoringProvider>
  );
}
