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
} from "react-icons/hi";
import toast from "react-hot-toast";
import {
  getWebSessionContext,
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
          answers: context.answers, // Pass current answers (for Phase 1, this is minimal)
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
      <div className="flex-1 flex">
        {/* Sidebar (Question Navigator Placeholder) */}
        <aside className="hidden md:flex w-64 bg-[var(--color-bg-secondary)] border-r border-[var(--color-border)] flex-col p-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)] mb-4">
            Questions
          </h2>
          <div className="flex-1 flex items-center justify-center">
            <p className="text-sm text-[var(--color-text-secondary)] text-center opacity-50">
              Question navigator will appear here
            </p>
          </div>

          {/* Proctoring Status */}
          <div className="mt-auto pt-4 border-t border-[var(--color-border)]">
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
        <main className="flex-1 p-4 sm:p-8 overflow-y-auto">
          <div className="max-w-3xl mx-auto">
            <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-8 min-h-[400px] flex flex-col items-center justify-center text-center">
              <HiOutlineShieldCheck className="w-16 h-16 text-indigo-500/20 mb-4" />
              <h2 className="text-xl font-semibold text-[var(--color-text)] mb-2">
                Interview Session Active
              </h2>
              <p className="text-[var(--color-text-secondary)] max-w-md">
                Question rendering will be implemented in Phase 2. 
                Your proctoring session is active and monitoring is in progress.
              </p>
            </div>
          </div>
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
