"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  HiOutlineVideoCamera,
  HiOutlineMicrophone,
  HiOutlineShieldCheck,
  HiOutlineExclamationCircle,
  HiOutlineArrowRight,
  HiOutlineRefresh,
  HiOutlineSwitchHorizontal,
  HiOutlineEye,
  HiOutlineLockClosed,
  HiOutlineCheckCircle,
} from "react-icons/hi";
import toast from "react-hot-toast";
import { getIdToken, signOutClient } from "@/lib/firebase-client";
import { loginUser } from "@/lib/actions/auth/actions";
import {
  getWebSessionContext,
  updatePreflightStatus,
  type WebSessionContext,
} from "@/lib/actions/session/actions";
import * as MediaPipeEngine from "@/lib/proctoring/MediaPipeEngine";

// ─── Types ───────────────────────────────────────────

type CheckStatus = "pending" | "testing" | "granted" | "denied";
type ModelStatus = "idle" | "loading" | "ready" | "error";

// ─── Audio Level Analyzer ────────────────────────────

function AudioVisualizer({ stream }: { stream: MediaStream | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!stream || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    const audioCtx = new AudioContextClass();
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 64; // Small size for 12 clean frequency bars
    
    const source = audioCtx.createMediaStreamSource(stream);
    source.connect(analyser);

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    let animationId: number;

    const draw = () => {
      animationId = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barCount = 12;
      const gap = 4;
      const barWidth = (canvas.width - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        // Distribute frequency bins across bars
        const val = dataArray[i % bufferLength];
        const intensity = val / 255;
        const height = Math.max(4, intensity * canvas.height * 0.95);
        const x = i * (barWidth + gap);
        const y = canvas.height - height;

        // Custom visualizer gradient
        const grad = ctx.createLinearGradient(x, y, x, canvas.height);
        if (intensity > 0.5) {
          grad.addColorStop(0, "rgb(34, 197, 94)");   // Green peak
          grad.addColorStop(1, "rgb(99, 102, 241)");  // Indigo base
        } else if (intensity > 0.15) {
          grad.addColorStop(0, "rgb(99, 102, 241)");  // Indigo
          grad.addColorStop(1, "rgb(79, 70, 229)");  // Deep Indigo
        } else {
          grad.addColorStop(0, "rgb(107, 114, 128)"); // Gray inactive
          grad.addColorStop(1, "rgb(75, 85, 99)");
        }

        ctx.fillStyle = grad;
        
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barWidth, height, 4);
        } else {
          ctx.rect(x, y, barWidth, height);
        }
        ctx.fill();
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(animationId);
      source.disconnect();
      analyser.disconnect();
      audioCtx.close();
    };
  }, [stream]);

  return (
    <canvas 
      ref={canvasRef} 
      width={200} 
      height={80} 
      className="w-full h-20" 
    />
  );
}

// ─── Live Face Detection Preview ─────────────────────

function useFaceDetectionPreview(
  videoEl: HTMLVideoElement | null,
  isModelReady: boolean,
  isCalibrating?: boolean,
  onCalibrationFrame?: (result: any) => void,
) {
  const [faceCount, setFaceCount] = useState(0);
  const rafRef = useRef<number>(0);
  const lastCheckRef = useRef<number>(0);

  useEffect(() => {
    if (!videoEl || !isModelReady) return;

    const tick = () => {
      const now = performance.now();
      const throttleMs = isCalibrating ? 100 : 300;
      if (videoEl.readyState >= 2 && now - lastCheckRef.current > throttleMs) {
        lastCheckRef.current = now;
        const result = MediaPipeEngine.detectFaces(videoEl, now);
        setFaceCount(result.faceCount);
        if (isCalibrating && onCalibrationFrame) {
          onCalibrationFrame(result);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => cancelAnimationFrame(rafRef.current);
  }, [videoEl, isModelReady, isCalibrating, onCalibrationFrame]);

  return faceCount;
}

// ─── Main Component ──────────────────────────────────

export default function PreflightClient({ sessionId }: { sessionId: string }) {
  const router = useRouter();

  const [context, setContext] = useState<WebSessionContext | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cameraStatus, setCameraStatus] = useState<CheckStatus>("pending");
  const [micStatus, setMicStatus] = useState<CheckStatus>("pending");
  const [modelStatus, setModelStatus] = useState<ModelStatus>("idle");

  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [micStream, setMicStream] = useState<MediaStream | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  // Gaze Calibration States
  const [isGazeCalibrated, setIsGazeCalibrated] = useState(false);
  const [gazeCalibrating, setGazeCalibrating] = useState(false);
  const [calibProgress, setCalibProgress] = useState(0);
  const [calibWarning, setCalibWarning] = useState<string | null>(null);

  // Gaze Calibration References
  const calibFrames = useRef(0);
  const calibAccumYaw = useRef(0);
  const calibAccumPitch = useRef(0);

  const startCalibration = useCallback(() => {
    calibFrames.current = 0;
    calibAccumYaw.current = 0;
    calibAccumPitch.current = 0;
    setCalibProgress(0);
    setCalibWarning(null);
    setIsGazeCalibrated(false);
    setGazeCalibrating(true);
  }, []);

  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);

  const onCalibrationFrame = useCallback((result: any) => {
    if (calibFrames.current >= 40) return;

    if (result.faceCount === 0) {
      setCalibWarning("Face not detected. Look at the screen.");
      return;
    }
    if (result.faceCount > 1) {
      setCalibWarning("Multiple faces detected.");
      return;
    }

    const rawYaw = result.yaw ? (result.yaw * 2) / Math.PI : 0;
    const rawPitch = result.pitch ? (result.pitch * 2) / Math.PI : 0;

    const degYaw = Math.abs(rawYaw * 90);
    const degPitch = Math.abs(rawPitch * 90);
    const offsetLimit = 20.0;

    if (degYaw > offsetLimit || degPitch > offsetLimit) {
      setCalibWarning("Look Straight to Continue!");
    } else {
      setCalibWarning(null);
      calibAccumYaw.current += rawYaw;
      calibAccumPitch.current += rawPitch;
      calibFrames.current += 1;

      const progress = Math.min(1.0, calibFrames.current / 40);
      setCalibProgress(progress);

      if (calibFrames.current >= 40) {
        // Defer unmount of overlay by 1.2s to show visual completion feedback
        setCalibProgress(1.0);
        setCalibWarning("success");
        toast.success("Calibration complete!");

        const baselineYaw = calibAccumYaw.current / 40;
        const baselinePitch = calibAccumPitch.current / 40;
        try {
          sessionStorage.setItem(
            `gaze_calibration_${sessionId}`,
            JSON.stringify({ baselineYaw, baselinePitch })
          );
        } catch (_) {}

        setTimeout(() => {
          setGazeCalibrating(false);
          setIsGazeCalibrated(true);
          setCalibWarning(null);
        }, 1200);
      }
    }
  }, [sessionId]);

  const faceCount = useFaceDetectionPreview(
    videoElement,
    modelStatus === "ready",
    gazeCalibrating,
    onCalibrationFrame,
  );

  // ─── Prevent Context Menu (Right Click) Globally ───

  useEffect(() => {
    const isContextMenuEnabled = (context?.config?.enable_context_menu_guard ?? true) !== false;
    if (!isContextMenuEnabled) return;

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };
    document.addEventListener("contextmenu", handleContextMenu);
    return () => {
      document.removeEventListener("contextmenu", handleContextMenu);
    };
  }, [context?.config?.enable_context_menu_guard]);

  // ─── Sync camera stream to video element (after React renders it) ───

  useEffect(() => {
    if (cameraStatus === "granted" && cameraStream && videoPreviewRef.current) {
      console.log("[Preflight] Video element mounted, syncing srcObject");
      videoPreviewRef.current.srcObject = cameraStream;
      videoPreviewRef.current.play().catch(() => {});
    }
  }, [cameraStatus, cameraStream, videoElement]); // videoElement triggers when ref callback fires

  // ─── Load Session Context ──────────────────────────

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let res = await getWebSessionContext(sessionId);
      if (cancelled) return;

      if (!res.success || !res.data) {
        if (res.error === "AUTH_REQUIRED") {
          // Attempt silent session recovery
          console.log("[Preflight] Auth required, attempting silent cookie recovery...");
          const token = await getIdToken();
          if (token) {
            const loginRes = await loginUser(token);
            if (loginRes.success) {
              console.log("[Preflight] Silent cookie recovery succeeded. Waiting for cookie jar to sync...");
              for (let attempt = 1; attempt <= 2; attempt++) {
                await new Promise((resolve) => setTimeout(resolve, attempt * 150));
                res = await getWebSessionContext(sessionId);
                if (res.success || res.error !== "AUTH_REQUIRED" || cancelled) {
                  break;
                }
                console.warn(`[Preflight] Retry ${attempt} failed with AUTH_REQUIRED. Retrying again...`);
              }
              if (cancelled) return;
            }
          }
        }
      }

      if (!res.success || !res.data) {
        if (res.error === "AUTH_REQUIRED") {
          toast.error("Please sign in to access this interview.");
          router.replace(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        if (res.error === "UNAUTHORIZED") {
          toast.error("This session belongs to a different account.");
          setError("You are not authorized to access this interview. Please sign in with the correct account.");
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

      if (res.data.status === "IN_PROGRESS") {
        toast.error("This session is already in progress and cannot be resumed.");
        setError("This interview session is already in progress and cannot be resumed.");
        setIsLoading(false);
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

  // ─── Camera Test ───────────────────────────────────

  const testCamera = useCallback(async () => {
    setCameraStatus("testing");
    try {
      console.log("[Preflight] Requesting camera stream...");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      console.log("[Preflight] Camera stream acquired");
      setCameraStream(stream);
      setCameraStatus("granted");
      toast.success("Camera connected");

      // Start loading AI model immediately after camera is ready
      loadAIModel();
    } catch (err) {
      console.error("[Preflight] Camera access denied:", err);
      setCameraStatus("denied");
      toast.error("Camera access was denied. Please enable it in your browser settings.");
    }
  }, []);

  // ─── AI Model Loading ─────────────────────────────

  const loadAIModel = useCallback(async () => {
    if (MediaPipeEngine.isReady()) {
      setModelStatus("ready");
      return;
    }

    setModelStatus("loading");
    await MediaPipeEngine.initialize();

    if (MediaPipeEngine.isReady()) {
      setModelStatus("ready");
      toast.success("AI proctoring engine ready");
    } else {
      setModelStatus("error");
      toast.error("AI proctoring model failed to load. Please refresh the page to retry.");
    }
  }, []);

  // ─── Microphone Test ───────────────────────────────

  const testMicrophone = useCallback(async () => {
    setMicStatus("testing");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicStream(stream);
      setMicStatus("granted");
      toast.success("Microphone connected");
    } catch (err) {
      console.error("[Preflight] Microphone access denied:", err);
      setMicStatus("denied");
      toast.error("Microphone access was denied. Please enable it in your browser settings.");
    }
  }, []);

  // ─── Stream Refs for Unmount Cleanup ────────────────
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    cameraStreamRef.current = cameraStream;
  }, [cameraStream]);

  useEffect(() => {
    micStreamRef.current = micStream;
  }, [micStream]);

  useEffect(() => {
    return () => {
      console.log("[Preflight] Unmounting, cleaning up streams");
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // ─── Start Interview ──────────────────────────────

  const activeModules = context?.config?.active_modules || [];
  const isCameraRequired = activeModules.includes("face") || activeModules.includes("object") || activeModules.includes("gaze");
  const isMicRequired = activeModules.includes("audio");
  const isAIRequired = activeModules.includes("face") || activeModules.includes("gaze");
  const isGazeRequired = activeModules.includes("gaze");

  const allChecksPass =
    (!isCameraRequired || cameraStatus === "granted") &&
    (!isMicRequired || micStatus === "granted") &&
    (!isAIRequired || modelStatus === "ready") &&
    (!isGazeRequired || isGazeCalibrated);

  const handleStartInterview = async () => {
    if (!allChecksPass || !context) return;

    if (isCameraRequired) {
      const videoTrack = cameraStream?.getVideoTracks()[0];
      const isVideoActive = !!(videoTrack && videoTrack.readyState === "live" && !videoTrack.muted && videoTrack.enabled);
      if (!isVideoActive) {
        toast.error("Camera is turned off or unavailable. Please re-enable it to proceed.");
        setCameraStatus("denied");
        return;
      }
    }

    if (isMicRequired) {
      const audioTrack = micStream?.getAudioTracks()[0];
      const isAudioActive = !!(audioTrack && audioTrack.readyState === "live" && !audioTrack.muted && audioTrack.enabled);
      if (!isAudioActive) {
        toast.error("Microphone is turned off or unavailable. Please re-enable it to proceed.");
        setMicStatus("denied");
        return;
      }
    }

    // Trigger fullscreen synchronously under user interaction gesture if guard is enabled
    if ((context?.config?.enable_fullscreen_guard ?? true) !== false) {
      try {
        await document.documentElement.requestFullscreen();
      } catch (err) {
        console.warn("Fullscreen request blocked by browser gesture validation:", err);
      }
    }

    setIsStarting(true);

    // Persist only the active preflight checks in one atomic write
    const preflightData = {
      camera: isCameraRequired ? (cameraStatus === "granted") : false,
      microphone: isMicRequired ? (micStatus === "granted") : false,
      calibration_completed: isAIRequired ? (modelStatus === "ready") && (!isGazeRequired || isGazeCalibrated) : false,
    };

    console.log("[Preflight] Saving preflight status...");
    const res = await updatePreflightStatus(sessionId, preflightData);

    if (!res.success) {
      toast.error("Failed to save preflight status. Please try again.");
      setIsStarting(false);
      return;
    }
    console.log("[Preflight] Preflight status saved, navigating to session...");

    // Set client-side session storage flags to bypass Next.js layout cache loop and sync preflight to start API
    sessionStorage.setItem(`preflight_passed_${sessionId}`, "true");
    sessionStorage.setItem(`preflight_results_${sessionId}`, JSON.stringify(preflightData));

    // Release preflight streams before navigating (prevents hardware lock)
    cameraStream?.getTracks().forEach((t) => t.stop());
    micStream?.getTracks().forEach((t) => t.stop());
    setCameraStream(null);
    setMicStream(null);

    // Small delay to ensure hardware is fully released
    await new Promise((r) => setTimeout(r, 200));

    router.push(`/candidate/session/${sessionId}`);
  };

  // ─── Render ────────────────────────────────────────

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
            <h2 className="text-xl font-bold text-[var(--color-text)]">Loading Session</h2>
            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
              Fetching interview configuration and credentials...
            </p>
          </div>
          <div className="flex items-center gap-2 text-indigo-500 text-sm font-semibold">
            <span className="w-4 h-4 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
            <span>Loading...</span>
          </div>
        </div>
      </div>
    );
  }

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

  if (error) {
    const isUnauthorized = error.includes("not authorized") || error.includes("correct account");
    const isCompleted = error.includes("completed");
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
            {isUnauthorized ? "Wrong Account" : isCompleted ? "Session Completed" : isDesktopRequired ? "Desktop App Required" : "Something Went Wrong"}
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
                <HiOutlineSwitchHorizontal className="w-4 h-4" />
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
    <div className="min-h-screen bg-[var(--color-bg)] flex items-center justify-center p-4 relative">
      <div className="absolute top-4 left-4 sm:top-6 sm:left-6">
        <button
          onClick={() => router.push("/dashboard")}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text)] bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl transition shadow-sm cursor-pointer"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Dashboard
        </button>
      </div>

      <div className="w-full max-w-2xl">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-indigo-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-indigo-500/20">
            <HiOutlineShieldCheck className="w-8 h-8 text-indigo-500" />
          </div>
          <h1 className="text-2xl font-bold text-[var(--color-text)] mb-1">
            Pre-Interview System Check
          </h1>
          <p className="text-[var(--color-text-secondary)]">
            {context?.interviewTitle}
          </p>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Please verify your camera, microphone, and AI proctoring before starting
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-6 sm:p-8 shadow-xl">
          {(isCameraRequired || isMicRequired) && (
            <div className={`grid gap-6 ${isCameraRequired && isMicRequired ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"}`}>
              {/* Camera Section */}
              {isCameraRequired && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
                      cameraStatus === "granted"
                        ? "bg-green-500/10 border border-green-500/20"
                        : cameraStatus === "denied"
                        ? "bg-red-500/10 border border-red-500/20"
                        : "bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]"
                    }`}>
                      <HiOutlineVideoCamera className={`w-5 h-5 ${
                        cameraStatus === "granted" ? "text-green-500"
                          : cameraStatus === "denied" ? "text-red-500"
                          : "text-[var(--color-text-secondary)]"
                      }`} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[var(--color-text)]">Camera</h3>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {cameraStatus === "granted" ? "Connected"
                          : cameraStatus === "denied" ? "Access denied"
                          : cameraStatus === "testing" ? "Requesting..."
                          : "Not connected"}
                      </p>
                    </div>
                  </div>

                  {/* Video Preview */}
                  <div className="relative aspect-[4/3] bg-black/80 rounded-2xl overflow-hidden border border-[var(--color-border)]">
                    {cameraStatus === "granted" ? (
                      <>
                        <video
                          ref={(el) => { videoPreviewRef.current = el; setVideoElement(el); }}
                          autoPlay
                          playsInline
                          muted
                          className="w-full h-full object-cover scale-x-[-1]"
                        />
                        {/* Face detection overlay */}
                        {modelStatus === "ready" && (
                          <div className={`absolute top-2 right-2 flex items-center gap-1.5 px-2.5 py-1 rounded-lg backdrop-blur-sm text-xs font-medium ${
                            faceCount === 1
                              ? "bg-green-500/20 text-green-400 border border-green-500/30"
                              : faceCount === 0
                              ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/30"
                              : "bg-red-500/20 text-red-400 border border-red-500/30"
                          }`}>
                            <HiOutlineEye className="w-3.5 h-3.5" />
                            {faceCount === 1 ? "Face Detected" : faceCount === 0 ? "No Face" : `${faceCount} Faces`}
                          </div>
                        )}

                        {/* Calibration Overlay */}
                        {gazeCalibrating && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-[2px] transition-all">
                            {/* Outer pulsing ring */}
                            <div className="relative w-16 h-16 flex items-center justify-center">
                              <div className="absolute inset-0 rounded-full border-4 border-indigo-500 animate-ping opacity-75" />
                              {/* Inner target circle */}
                              <div className="w-8 h-8 rounded-full bg-indigo-500 border-2 border-white flex items-center justify-center shadow-lg">
                                <div className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
                              </div>
                            </div>
                            
                            <p className="text-white font-semibold text-sm mt-4 animate-pulse">
                              Look directly at the dot
                            </p>
                            
                            {calibWarning === "success" ? (
                              <div className="flex items-center gap-1.5 text-green-400 text-xs font-semibold mt-1.5 bg-green-950/80 px-3 py-1 rounded-xl border border-green-500/30 animate-pulse">
                                <HiOutlineCheckCircle className="w-4 h-4 shrink-0" />
                                <span>Calibration Complete!</span>
                              </div>
                            ) : calibWarning ? (
                              <div className="flex items-center gap-1.5 text-yellow-400 text-xs font-medium mt-1.5 bg-yellow-950/80 px-2.5 py-1 rounded border border-yellow-800/50 animate-bounce">
                                <HiOutlineExclamationCircle className="w-4 h-4 shrink-0" />
                                <span>{calibWarning}</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-indigo-400 text-xs font-medium mt-1.5 bg-indigo-950/80 px-2.5 py-1 rounded border border-indigo-500/20">
                                <span className="relative flex h-2 w-2 shrink-0">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                                </span>
                                <span>Looking straight... keep still</span>
                              </div>
                            )}
                            
                            <div className="w-48 bg-white/10 border border-white/5 h-2 rounded-full mt-3 overflow-hidden shadow-inner">
                              <div 
                                className="bg-indigo-500 h-full rounded-full transition-all duration-100 ease-out"
                                style={{ width: `${calibProgress * 100}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                        <HiOutlineVideoCamera className="w-10 h-10 text-white/20" />
                        <p className="text-sm text-white/40">Camera preview</p>
                      </div>
                    )}
                  </div>

                  {cameraStatus !== "granted" && (
                    <button
                      onClick={testCamera}
                      disabled={cameraStatus === "testing"}
                      className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition disabled:opacity-50"
                    >
                      {cameraStatus === "testing" ? (
                        <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                      ) : cameraStatus === "denied" ? (
                        <><HiOutlineRefresh className="w-4 h-4" /> Retry Camera</>
                      ) : (
                        <><HiOutlineVideoCamera className="w-4 h-4" /> Enable Camera</>
                      )}
                    </button>
                  )}

                  {cameraStatus === "granted" && isGazeRequired && modelStatus === "ready" && (
                    <div className="mt-2">
                      {gazeCalibrating ? (
                        <div className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)] font-medium text-sm">
                          <span className="w-4 h-4 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
                          Calibrating Gaze... ({Math.round(calibProgress * 100)}%)
                        </div>
                      ) : isGazeCalibrated ? (
                        <div className="flex items-center gap-2 text-green-500 text-sm font-medium bg-green-500/10 px-3 py-2.5 rounded-xl border border-green-500/20 justify-center">
                          <HiOutlineShieldCheck className="w-5 h-5 flex-shrink-0" />
                          <span>Gaze calibrated</span>
                          <button
                            onClick={startCalibration}
                            className="ml-auto flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 font-medium px-2 py-1 rounded bg-indigo-500/10 hover:bg-indigo-500/20 transition border border-indigo-500/20"
                          >
                            <HiOutlineRefresh className="w-3 h-3" /> Recalibrate
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={startCalibration}
                          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition"
                        >
                          <HiOutlineEye className="w-4 h-4" /> Start Gaze Calibration
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Microphone Section */}
              {isMicRequired && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
                      micStatus === "granted"
                        ? "bg-green-500/10 border border-green-500/20"
                        : micStatus === "denied"
                        ? "bg-red-500/10 border border-red-500/20"
                        : "bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]"
                    }`}>
                      <HiOutlineMicrophone className={`w-5 h-5 ${
                        micStatus === "granted" ? "text-green-500"
                          : micStatus === "denied" ? "text-red-500"
                          : "text-[var(--color-text-secondary)]"
                      }`} />
                    </div>
                    <div>
                      <h3 className="font-semibold text-[var(--color-text)]">Microphone</h3>
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {micStatus === "granted" ? "Connected"
                          : micStatus === "denied" ? "Access denied"
                          : micStatus === "testing" ? "Requesting..."
                          : "Not connected"}
                      </p>
                    </div>
                  </div>

                  {/* Audio Level Visualizer */}
                  <div className="aspect-[4/3] bg-[var(--color-bg-tertiary)] rounded-2xl border border-[var(--color-border)] flex flex-col items-center justify-center gap-4 p-6">
                    {micStatus === "granted" ? (
                      <>
                        <AudioVisualizer stream={micStream} />
                        <p className="text-sm text-green-500 font-medium">Microphone active</p>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-3">
                        <HiOutlineMicrophone className="w-10 h-10 text-[var(--color-text-secondary)] opacity-20" />
                        <p className="text-sm text-[var(--color-text-secondary)] opacity-40">Audio level preview</p>
                      </div>
                    )}
                  </div>

                  {micStatus !== "granted" && (
                    <button
                      onClick={testMicrophone}
                      disabled={micStatus === "testing"}
                      className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm transition disabled:opacity-50"
                    >
                      {micStatus === "testing" ? (
                        <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                      ) : micStatus === "denied" ? (
                        <><HiOutlineRefresh className="w-4 h-4" /> Retry Microphone</>
                      ) : (
                        <><HiOutlineMicrophone className="w-4 h-4" /> Enable Microphone</>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* AI Proctoring Status */}
          {isAIRequired && (
            <div className="mt-6 pt-5 border-t border-[var(--color-border)]">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition ${
                  modelStatus === "ready"
                    ? "bg-green-500/10 border border-green-500/20"
                    : modelStatus === "error"
                    ? "bg-yellow-500/10 border border-yellow-500/20"
                    : modelStatus === "loading"
                    ? "bg-indigo-500/10 border border-indigo-500/20"
                    : "bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]"
                }`}>
                  <HiOutlineEye className={`w-5 h-5 ${
                    modelStatus === "ready" ? "text-green-500"
                      : modelStatus === "error" ? "text-yellow-500"
                      : modelStatus === "loading" ? "text-indigo-500 animate-pulse"
                      : "text-[var(--color-text-secondary)]"
                  }`} />
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-[var(--color-text)]">AI Proctoring</h3>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {modelStatus === "ready"
                      ? "Engine loaded — face tracking active"
                      : modelStatus === "loading"
                      ? "Downloading AI model..."
                      : modelStatus === "error"
                      ? "Model failed to load — proctoring degraded"
                      : "Waiting for camera"}
                  </p>
                </div>
                {modelStatus === "loading" && (
                  <div className="w-5 h-5 border-2 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin" />
                )}
                {modelStatus === "ready" && (
                  <span className="text-xs font-medium text-green-500 bg-green-500/10 px-2.5 py-1 rounded-lg border border-green-500/20">
                    Ready
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Start Interview Button */}
          <div className="mt-6 pt-5 border-t border-[var(--color-border)]">
            <button
              onClick={handleStartInterview}
              disabled={!allChecksPass || isStarting}
              className="w-full flex items-center justify-center gap-2 py-4 rounded-2xl bg-green-600 hover:bg-green-700 text-white font-semibold text-lg transition disabled:opacity-30 disabled:cursor-not-allowed"
            >
              {isStarting ? (
                <>
                  <span className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  Preparing session...
                </>
              ) : (
                <>
                  Start Interview
                  <HiOutlineArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
             {!allChecksPass && (
              <p className="text-xs text-center text-[var(--color-text-secondary)] mt-3">
                {modelStatus === "error"
                  ? "AI proctoring model failed to load. Please refresh the page or check your connection to proceed."
                  : (isCameraRequired && cameraStatus !== "granted") || (isMicRequired && micStatus !== "granted")
                  ? `Please enable the required ${isCameraRequired && cameraStatus !== "granted" ? "camera" : ""}${isCameraRequired && cameraStatus !== "granted" && isMicRequired && micStatus !== "granted" ? " and " : ""}${isMicRequired && micStatus !== "granted" ? "microphone" : ""} to proceed`
                  : isGazeRequired && !isGazeCalibrated && modelStatus === "ready"
                  ? "Please complete the gaze calibration step above to proceed"
                  : "Waiting for AI model to finish loading..."}
              </p>
            )}
          </div>
        </div>

        {/* Guidelines */}
        <div className="mt-6 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5">
          <h3 className="font-semibold text-[var(--color-text)] mb-3 text-sm">Interview Guidelines</h3>
          <ul className="space-y-2 text-sm text-[var(--color-text-secondary)]">
            {(isCameraRequired || isMicRequired) && (
              <li className="flex items-start gap-2">
                <span className="text-indigo-500 mt-0.5">•</span>
                {isCameraRequired && isMicRequired
                  ? "Ensure you are in a well-lit, quiet environment"
                  : isCameraRequired
                  ? "Ensure you are in a well-lit environment"
                  : "Ensure you are in a quiet environment"}
              </li>
            )}
            {isCameraRequired && (
              <li className="flex items-start gap-2">
                <span className="text-indigo-500 mt-0.5">•</span>
                Your face must remain visible in the camera throughout the interview
              </li>
            )}
            <li className="flex items-start gap-2">
              <span className="text-indigo-500 mt-0.5">•</span>
              Do not switch tabs or leave the interview window
            </li>
            <li className="flex items-start gap-2">
              <span className="text-indigo-500 mt-0.5">•</span>
              The interview will be proctored — all activity is monitored
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
