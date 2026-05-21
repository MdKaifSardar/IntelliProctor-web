"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  HiOutlineClock,
  HiOutlineUpload,
  HiOutlineShieldCheck,
  HiOutlineExclamationCircle,
  HiOutlineX,
  HiOutlineStatusOnline,
  HiOutlineEye,
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineDocumentText,
  HiOutlineCheckCircle,
  HiOutlineCode,
  HiOutlineClipboardList,
} from "react-icons/hi";
import toast from "react-hot-toast";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  getWebSessionContext,
  saveQuestionDraft,
  type WebSessionContext,
} from "@/lib/actions/session/actions";
import { getIdToken, signOutClient } from "@/lib/firebase-client";
import {
  ProctoringProvider,
  useProctoring,
} from "@/components/proctoring/ProctoringProvider";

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
  const { faceCount, isEngineReady, activeStream } = useProctoring();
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
    faceCount === 1
      ? "border-green-500/60"
      : faceCount === 0
      ? "border-yellow-500/60"
      : "border-red-500/60";

  return (
    <div className={`relative w-32 h-24 rounded-xl overflow-hidden border-2 ${borderColor} shadow-lg bg-black/80`}>
      <video
        ref={thumbRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover scale-x-[-1]"
      />
      {isEngineReady && (
        <div className="absolute bottom-1 left-1 flex items-center gap-1 bg-black/60 rounded-md px-1.5 py-0.5">
          <HiOutlineEye className={`w-3 h-3 ${faceCount === 1 ? "text-green-400" : "text-red-400"}`} />
          <span className="text-[10px] font-mono text-white">{faceCount}</span>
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
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const hasStartedRef = useRef(false);
  const [startedAt, setStartedAt] = useState<string | null>(context.startedAt);
  const [isStarting, setIsStarting] = useState(!context.startedAt);
  const [startError, setStartError] = useState<string | null>(null);

  const activeModules = context.config?.active_modules || [];
  const isCameraRequired = activeModules.includes("face") || activeModules.includes("object");
  const isMicRequired = activeModules.includes("audio");

  const { remaining, isExpired } = useCountdown(context.config.duration_minutes, startedAt);

  const questions = context.snapshot || [];
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);

  // Unwrap TEXT answers if they are stored as objects, and keep all others (including CODE questions)
  const [answers, setAnswers] = useState<Record<string, any>>(() => {
    const initialAnswers = { ...context.answers };
    questions.forEach((q: any) => {
      if (q.type === "TEXT" && initialAnswers[q.id]) {
        const val = initialAnswers[q.id];
        if (val && typeof val === "object" && typeof val.text === "string") {
          initialAnswers[q.id] = val.text;
        }
      }
    });
    return initialAnswers;
  });

  const answersRef = useRef(answers);
  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "offline">("saved");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);

  const pendingSaveRef = useRef<{ questionId: string; answer: any } | null>(null);
  const debounceTimeoutRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, []);

  const getQuestionIcon = (type: string) => {
    switch (type) {
      case "MCQ":
        return HiOutlineClipboardList;
      case "MULTI_SELECT":
        return HiOutlineCheckCircle;
      case "TEXT":
        return HiOutlineDocumentText;
      case "CODE":
        return HiOutlineCode;
      default:
        return HiOutlineDocumentText;
    }
  };

  const isQuestionAnswered = (q: any) => {
    const ans = answers[q.id];
    if (ans === undefined || ans === null) return false;
    if (q.type === "MCQ") return ans !== "";
    if (q.type === "MULTI_SELECT") return Array.isArray(ans) && ans.length > 0;
    if (q.type === "TEXT") return typeof ans === "string" && ans.trim() !== "";
    if (q.type === "CODE") {
      return !!(
        ans.active_work &&
        Array.isArray(ans.active_work) &&
        ans.active_work.some((w: any) => w.code && w.code.trim() !== "")
      );
    }
    return false;
  };

  const performSave = async (qId: string, value: any) => {
    try {
      setSaveStatus("saving");
      const res = await saveQuestionDraft(context.sessionId, qId, value);
      if (res.success) {
        setSaveStatus("saved");
        setLastSavedAt(new Date());
        if (pendingSaveRef.current?.questionId === qId && pendingSaveRef.current?.answer === value) {
          pendingSaveRef.current = null;
        }
      } else {
        console.error("Save draft error:", res.error);
        setSaveStatus("offline");
      }
    } catch (err) {
      console.error("Save draft exception:", err);
      setSaveStatus("offline");
    }
  };

  const flushPendingSave = async () => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = null;
    }
    if (pendingSaveRef.current) {
      const { questionId, answer } = pendingSaveRef.current;
      pendingSaveRef.current = null;
      await performSave(questionId, answer);
    }
  };

  const handleQuestionChange = async (newIndex: number) => {
    if (newIndex < 0 || newIndex >= questions.length) return;
    await flushPendingSave();
    setCurrentQuestionIndex(newIndex);
  };

  const handleAnswerChange = async (qId: string, qType: string, value: any) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: value,
    }));

    if (qType === "TEXT") {
      pendingSaveRef.current = { questionId: qId, answer: value };
      setSaveStatus("saving");
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
      debounceTimeoutRef.current = setTimeout(async () => {
        await performSave(qId, value);
      }, 2500);
    } else {
      if (debounceTimeoutRef.current && pendingSaveRef.current?.questionId === qId) {
        clearTimeout(debounceTimeoutRef.current);
        debounceTimeoutRef.current = null;
        pendingSaveRef.current = null;
      }
      await performSave(qId, value);
    }
  };

  const handleMcqSelect = (option: string) => {
    const q = questions[currentQuestionIndex];
    if (q) {
      handleAnswerChange(q.id, "MCQ", option);
    }
  };

  const handleMultiSelectToggle = (option: string) => {
    const q = questions[currentQuestionIndex];
    if (q) {
      const currentVal = answers[q.id] || [];
      let newVal: string[];
      if (currentVal.includes(option)) {
        newVal = currentVal.filter((x: string) => x !== option);
      } else {
        newVal = [...currentVal, option];
      }
      handleAnswerChange(q.id, "MULTI_SELECT", newVal);
    }
  };

  const handleTextChange = (text: string) => {
    const q = questions[currentQuestionIndex];
    if (q) {
      handleAnswerChange(q.id, "TEXT", text);
    }
  };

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

  // ─── Auto-Submit on Timer Expiry ───────────────────

  useEffect(() => {
    if (isExpired && !isSubmitting) {
      handleSubmit();
    }
  }, [isExpired]);

  // ─── Submit Interview ──────────────────────────────

  const handleSubmit = async () => {
    setIsSubmitting(true);

    try {
      // Flush pending save first so Firestore draft is up-to-date
      let latestAnswers = { ...answersRef.current };
      if (pendingSaveRef.current) {
        latestAnswers[pendingSaveRef.current.questionId] = pendingSaveRef.current.answer;
      }
      await flushPendingSave();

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
          answers: latestAnswers, // Pass current latest answers
          duration_seconds: durationSeconds,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Submission failed");
        setIsSubmitting(false);
        return;
      }

      // Stop proctoring
      proctoring.stopEngine();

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

  const renderQuestionInput = () => {
    const q = questions[currentQuestionIndex];
    if (!q) return null;

    const currentAnswer = answers[q.id];

    switch (q.type) {
      case "MCQ": {
        const options: string[] = q.options || [];
        return (
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">
              Select One Option
            </h3>
            <div className="grid gap-3">
              {options.map((option, idx) => {
                const isSelected = currentAnswer === option;
                const optionLetter = String.fromCharCode(65 + idx); // A, B, C, D...
                return (
                  <button
                    key={idx}
                    onClick={() => handleMcqSelect(option)}
                    className={`w-full flex items-start gap-4 p-4 rounded-xl border text-left transition group ${
                      isSelected
                        ? "bg-indigo-600/10 border-indigo-500 text-white font-medium shadow-[0_0_12px_rgba(99,102,241,0.1)]"
                        : "border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold font-mono shrink-0 transition ${
                      isSelected
                        ? "bg-indigo-500 text-white"
                        : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] group-hover:bg-[var(--color-bg)]"
                    }`}>
                      {optionLetter}
                    </div>
                    <span className="text-sm font-medium pt-0.5 leading-relaxed">{option}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case "MULTI_SELECT": {
        const options: string[] = q.options || [];
        const selectedList = Array.isArray(currentAnswer) ? currentAnswer : [];
        return (
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">
              Select All That Apply
            </h3>
            <div className="grid gap-3">
              {options.map((option, idx) => {
                const isSelected = selectedList.includes(option);
                const optionLetter = String.fromCharCode(65 + idx);
                return (
                  <button
                    key={idx}
                    onClick={() => handleMultiSelectToggle(option)}
                    className={`w-full flex items-start gap-4 p-4 rounded-xl border text-left transition group ${
                      isSelected
                        ? "bg-indigo-600/10 border-indigo-500 text-white font-medium shadow-[0_0_12px_rgba(99,102,241,0.1)]"
                        : "border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                    }`}
                  >
                    <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold font-mono shrink-0 transition ${
                      isSelected
                        ? "bg-indigo-500 text-white"
                        : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] group-hover:bg-[var(--color-bg)]"
                    }`}>
                      {optionLetter}
                    </div>
                    <div className="flex-1 text-sm font-medium pt-0.5 leading-relaxed">{option}</div>
                    <div className={`w-5 h-5 rounded-md border flex items-center justify-center transition shrink-0 mt-0.5 ${
                      isSelected
                        ? "bg-indigo-600 border-indigo-500 text-white"
                        : "border-[var(--color-border)] bg-[var(--color-bg-tertiary)]"
                    }`}>
                      {isSelected && (
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                           <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      }

      case "TEXT": {
        const textVal = typeof currentAnswer === "string" ? currentAnswer : "";
        const charCount = textVal.length;
        const wordCount = textVal.trim().split(/\s+/).filter(Boolean).length;
        return (
          <div className="space-y-3 flex flex-col h-full min-h-[220px]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-2">
              Your Written Response
            </h3>
            <textarea
              value={textVal}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder="Type your essay response here. Your answer is automatically saved in the background..."
              className="flex-1 w-full p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] text-[var(--color-text)] placeholder-[var(--color-text-secondary)]/50 focus:outline-none focus:ring-2 focus:ring-indigo-500 font-sans text-sm leading-relaxed min-h-[160px] resize-y"
            />
            <div className="flex justify-between items-center text-xs text-[var(--color-text-secondary)] font-medium px-1">
              <span>Debounced auto-save (2.5s)</span>
              <div className="space-x-3 font-mono">
                <span>{charCount} characters</span>
                <span>{wordCount} words</span>
              </div>
            </div>
          </div>
        );
      }

      case "CODE": {
        return (
          <div className="border border-amber-500/20 bg-amber-500/5 rounded-2xl p-6 sm:p-8 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-500/10 flex items-center justify-center">
              <HiOutlineCode className="w-6 h-6 text-amber-500" />
            </div>
            <div className="max-w-md space-y-2">
              <h3 className="text-base font-semibold text-[var(--color-text)]">
                Coding Question (Read-Only Warning)
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                Coding questions are not supported in the web sandbox yet. Please continue with other questions or use the desktop client.
              </p>
            </div>
          </div>
        );
      }

      default:
        return null;
    }
  };

  // ─── Violation Logging to Firestore ────────────────
  // (Future: batch write violations to the session document)

  if (isStarting) {
    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
          <p className="text-[var(--color-text-secondary)] font-medium">Initializing session...</p>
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

  const currentQuestion = questions[currentQuestionIndex];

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
                ? "bg-red-500/10 text-red-500 border border-red-500/20 animate-pulse"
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
            onClick={async () => {
              await flushPendingSave();
              setShowSubmitModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition shadow-lg shadow-indigo-600/10 cursor-pointer"
          >
            <HiOutlineUpload className="w-4 h-4" />
            <span className="hidden sm:inline">Submit</span>
          </button>
        </div>
      </header>

      {/* ─── Main Content Area ──────────────────────── */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar (Question Navigator Grid/List) */}
        <aside className="hidden md:flex w-72 bg-[var(--color-bg-secondary)] border-r border-[var(--color-border)] flex-col p-4 shrink-0 overflow-hidden">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">
            Questions
          </h2>
          
          {/* Question List */}
          <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-0">
            {questions.map((q, idx) => {
              const isActive = idx === currentQuestionIndex;
              const isAnswered = isQuestionAnswered(q);
              const Icon = getQuestionIcon(q.type);
              
              return (
                <button
                  key={q.id}
                  onClick={() => handleQuestionChange(idx)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition cursor-pointer ${
                    isActive
                      ? "bg-indigo-600/10 border-indigo-500 text-white font-medium shadow-[0_0_12px_rgba(99,102,241,0.08)]"
                      : isAnswered
                      ? "bg-emerald-500/5 border-emerald-500/20 text-[var(--color-text)] hover:bg-emerald-500/10"
                      : "border-[var(--color-border)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                  }`}
                >
                  <div className={`p-1.5 rounded-lg shrink-0 transition ${
                    isActive
                      ? "bg-indigo-500/20 text-indigo-400"
                      : isAnswered
                      ? "bg-emerald-500/20 text-emerald-400"
                      : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]"
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold">Question {idx + 1}</p>
                    <p className="text-[10px] text-[var(--color-text-secondary)] uppercase font-mono tracking-wider">
                      {q.type.replace("_", " ")}
                    </p>
                  </div>
                  {isAnswered && (
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Proctoring Status */}
          <div className="mt-auto pt-4 border-t border-[var(--color-border)] bg-[var(--color-bg-secondary)] shrink-0">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-3">
              Proctoring
            </h3>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--color-text-secondary)]">Face Detection</span>
                <span className={`font-medium ${
                  proctoring.faceCount === 1 ? "text-green-500" : "text-red-500"
                }`}>
                  {proctoring.faceCount === 1 ? "OK" : proctoring.faceCount === 0 ? "Missing" : "Multiple"}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--color-text-secondary)]">Tab Switches</span>
                <span className={`font-medium ${
                  proctoring.tabSwitchCount >= context.config.tab_switch_tolerance
                    ? "text-red-500"
                    : "text-[var(--color-text)]"
                }`}>
                  {proctoring.tabSwitchCount} / {context.config.tab_switch_tolerance}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--color-text-secondary)]">Fullscreen</span>
                <span className={`font-medium ${proctoring.isFullscreen ? "text-green-500" : "text-yellow-500"}`}>
                  {proctoring.isFullscreen ? "Active" : "Inactive"}
                </span>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Pane */}
        <main className="flex-1 flex flex-col min-w-0 bg-[var(--color-bg)] overflow-hidden">
          {questions.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <HiOutlineExclamationCircle className="w-16 h-16 text-neutral-500/30 mb-4" />
              <h2 className="text-xl font-semibold text-[var(--color-text)] mb-2">No Questions Available</h2>
              <p className="text-[var(--color-text-secondary)] max-w-sm text-sm">
                This interview does not have any questions configured. Please contact the administrator.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Question Selector Dropdown */}
              <div className="md:hidden p-4 bg-[var(--color-bg-secondary)] border-b border-[var(--color-border)] shrink-0 flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                  Question {currentQuestionIndex + 1} of {questions.length}
                </span>
                <select
                  value={currentQuestionIndex}
                  onChange={(e) => handleQuestionChange(Number(e.target.value))}
                  className="bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-xl text-xs font-semibold text-[var(--color-text)] px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {questions.map((q, idx) => (
                    <option key={q.id} value={idx}>
                      Q{idx + 1}: {q.type.replace("_", " ")} ({isQuestionAnswered(q) ? "Saved" : "Unanswered"})
                    </option>
                  ))}
                </select>
              </div>

              {/* Main Split Layout: Top Pane (Question statement), Bottom Pane (Inputs) */}
              <div className="flex-1 flex flex-col overflow-hidden min-h-0">
                {/* Top Pane: Scrollable question details (40% height approx or flex-1) */}
                <div className="flex-[4] border-b border-[var(--color-border)] overflow-y-auto p-6 sm:p-8 min-h-[150px]">
                  <div className="max-w-3xl mx-auto space-y-4">
                    {/* Badges row */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 uppercase tracking-wider font-mono">
                        Question {currentQuestionIndex + 1}
                      </span>
                      <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--color-bg-tertiary)] text-[var(--color-text)] border border-[var(--color-border)] font-mono">
                        {currentQuestion.points ?? 10} Points
                      </span>
                      {currentQuestion.difficulty && (
                        <span className={`px-2.5 py-1 rounded-full text-xs font-semibold border uppercase tracking-wider font-mono ${
                          currentQuestion.difficulty === "easy"
                            ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                            : currentQuestion.difficulty === "medium"
                            ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                            : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                        }`}>
                          {currentQuestion.difficulty}
                        </span>
                      )}
                      {currentQuestion.groupId && currentQuestion.groupId !== "untagged" && (
                        <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-neutral-500/10 text-neutral-400 border border-neutral-500/20 truncate max-w-[150px]">
                          Topic: {currentQuestion.groupId}
                        </span>
                      )}
                    </div>

                    {/* Question Markdown Text */}
                    <div className="prose prose-invert max-w-none text-[var(--color-text)] leading-relaxed space-y-4 text-sm sm:text-base [&>h1]:text-2xl [&>h1]:font-extrabold [&>h1]:text-white [&>h1]:mb-4 [&>h2]:text-xl [&>h2]:font-bold [&>h2]:text-white [&>h2]:mt-6 [&>h2]:mb-3 [&>h3]:text-lg [&>h3]:font-bold [&>h3]:text-white [&>h3]:mt-4 [&>h3]:mb-2 [&>p]:text-[var(--color-text-secondary)] [&>p]:leading-relaxed [&>p]:mb-4 [&>ul]:list-disc [&>ul]:pl-6 [&>ul]:mb-4 [&>ul]:space-y-1 [&>ol]:list-decimal [&>ol]:pl-6 [&>ol]:mb-4 [&>ol]:space-y-1 [&>li]:text-[var(--color-text-secondary)] [&>pre]:bg-black/40 [&>pre]:border [&>pre]:border-[var(--color-border)] [&>pre]:p-4 [&>pre]:rounded-xl [&>pre]:overflow-x-auto [&>pre]:my-4 [&>code]:font-mono [&>code]:text-xs [&>code]:bg-neutral-800/60 [&>code]:px-1.5 [&>code]:py-0.5 [&>code]:rounded [&>code]:text-indigo-300 [&>a]:text-indigo-400 [&>a]:hover:underline [&>strong]:text-white [&>strong]:font-semibold">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {currentQuestion.text || ""}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>

                {/* Bottom Pane: Styled Input View (60% height approx or flex-2) */}
                <div className="flex-[6] overflow-y-auto p-6 sm:p-8 bg-[var(--color-bg-secondary)]/30 min-h-[250px]">
                  <div className="max-w-3xl mx-auto">
                    {/* Clicks are locked when saveStatus is saving */}
                    <div className={saveStatus === "saving" && currentQuestion.type !== "TEXT" ? "pointer-events-none opacity-80" : ""}>
                      {renderQuestionInput()}
                    </div>
                  </div>
                </div>
              </div>

              {/* Navigation Footer */}
              <footer className="h-16 border-t border-[var(--color-border)] bg-[var(--color-bg-secondary)] flex items-center justify-between px-6 shrink-0">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleQuestionChange(currentQuestionIndex - 1)}
                    disabled={currentQuestionIndex === 0}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  >
                    <HiOutlineChevronLeft className="w-4 h-4" />
                    Previous
                  </button>
                  <button
                    onClick={() => handleQuestionChange(currentQuestionIndex + 1)}
                    disabled={currentQuestionIndex === questions.length - 1}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                  >
                    Next
                    <HiOutlineChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Draft Saving Status Indicator */}
                <div className="flex items-center gap-2">
                  {saveStatus === "saving" && (
                    <div className="flex items-center gap-1.5 text-xs text-indigo-400 font-semibold bg-indigo-500/5 border border-indigo-500/10 px-3 py-1.5 rounded-xl">
                      <span className="w-3.5 h-3.5 border-2 border-indigo-500/20 border-t-indigo-400 rounded-full animate-spin" />
                      <span>Syncing draft...</span>
                    </div>
                  )}
                  {saveStatus === "saved" && (
                    <span className="text-xs text-[var(--color-text-secondary)] font-medium">
                      All changes saved {lastSavedAt ? `at ${lastSavedAt.toLocaleTimeString()}` : ""}
                    </span>
                  )}
                  {saveStatus === "offline" && (
                    <div className="flex items-center gap-1.5 text-xs text-rose-500 font-semibold bg-rose-500/10 border border-rose-500/20 px-3 py-1.5 rounded-xl">
                      <HiOutlineExclamationCircle className="w-4 h-4 animate-bounce" />
                      <span>Offline - draft not saved</span>
                    </div>
                  )}
                </div>
              </footer>
            </>
          )}
        </main>

        {/* Webcam Thumbnail (Fixed Position) */}
        {isCameraRequired && (
          <div className="fixed bottom-4 right-4 z-20">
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

  if (activeModules.includes("face")) {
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
      const res = await getWebSessionContext(sessionId);
      if (cancelled) return;

      if (!res.success || !res.data) {
        if (res.error === "AUTH_REQUIRED") {
          toast.error("Please sign in to access this session.");
          router.replace("/login");
          return;
        }
        if (res.error === "UNAUTHORIZED") {
          toast.error("This session belongs to a different account.");
          setError("You are not authorized to access this session. Please sign in with the correct account.");
          setIsLoading(false);
          return;
        }
        toast.error(res.error ?? "Failed to load session");
        setError(res.error ?? "Failed to load session");
        setIsLoading(false);
        return;
      }

      // Route guard: if still INVITED and preflight checks are incomplete, redirect to preflight
      if (res.data.status === "INVITED" && isPreflightIncomplete(res.data)) {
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
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
          <p className="text-[var(--color-text-secondary)] font-medium">Connecting to session...</p>
        </div>
      </div>
    );
  }

  if (error || !context) {
    const isUnauthorized = error?.includes("not authorized") || error?.includes("correct account");
    const isCompleted = error?.includes("completed");

    const handleSwitchAccount = async () => {
      await signOutClient();
      toast.success("Signed out. Redirecting to login...");
      router.replace("/login");
    };

    return (
      <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4">
        <div className={`w-full max-w-md bg-[var(--color-bg-secondary)] border rounded-3xl p-8 text-center ${
          isUnauthorized ? "border-orange-500/20" : isCompleted ? "border-[var(--color-border)]" : "border-red-500/20"
        }`}>
          <HiOutlineExclamationCircle className={`w-14 h-14 mx-auto mb-4 ${
            isUnauthorized ? "text-orange-500" : isCompleted ? "text-[var(--color-text-secondary)]" : "text-red-500"
          }`} />
          <h1 className="text-xl font-bold text-[var(--color-text)] mb-2">
            {isUnauthorized ? "Wrong Account" : isCompleted ? "Session Completed" : "Session Error"}
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mb-6 leading-relaxed">{error}</p>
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
