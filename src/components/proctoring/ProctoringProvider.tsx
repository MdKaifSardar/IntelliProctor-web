"use client";

/**
 * ProctoringProvider — Thin React Orchestrator
 *
 * Consumes MediaPipeEngine, BrowserGuard, and ViolationBuffer.
 * Contains zero AI logic — only bridges modules to React state.
 */

import {
  createContext,
  useContext,
  useRef,
  useState,
  useCallback,
  useEffect,
  useMemo,
  type ReactNode,
} from "react";
import * as MediaPipeEngine from "@/lib/proctoring/MediaPipeEngine";
import * as BrowserGuard from "@/lib/proctoring/BrowserGuard";
import * as ViolationBuffer from "@/lib/proctoring/ViolationBuffer";
import { flushRiskEvents } from "@/lib/actions/session/actions";
import type { WebSessionContext } from "@/lib/actions/session/actions";
import type { BrowserViolation } from "@/lib/proctoring/BrowserGuard";
import type { Violation } from "@/lib/proctoring/ViolationBuffer";

// ─── Context Types ───────────────────────────────────

export interface ProctoringDataState {
  isEngineReady: boolean;
  faceCount: number;
  tabSwitchCount: number;
  isFullscreen: boolean;
  violationCount: number;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  activeStream: MediaStream | null;
  audioLevel: number;
  isNoiseDetected: boolean;
  noiseSensitivity: number;
  audioEnabled: boolean;
}

export interface ProctoringActionsState {
  startEngine: (stream: MediaStream | null) => void;
  stopEngine: () => Promise<void>;
  requestFullscreen: () => void;
}

const ProctoringDataContext = createContext<ProctoringDataState | null>(null);
const ProctoringActionsContext = createContext<ProctoringActionsState | null>(null);

export function useProctoringData() {
  const ctx = useContext(ProctoringDataContext);
  if (!ctx) throw new Error("useProctoringData must be used within ProctoringProvider");
  return ctx;
}

export function useProctoringActions() {
  const ctx = useContext(ProctoringActionsContext);
  if (!ctx) throw new Error("useProctoringActions must be used within ProctoringProvider");
  return ctx;
}

export function useProctoring() {
  const data = useProctoringData();
  const actions = useProctoringActions();
  return { ...data, ...actions };
}

// ─── Provider ────────────────────────────────────────

interface ProctoringProviderProps {
  children: ReactNode;
  sessionContext: WebSessionContext;
}

export function ProctoringProvider({
  children,
  sessionContext,
}: ProctoringProviderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const animFrameRef = useRef<number>(0);
  const engineRunningRef = useRef(false);
  const lastCheckRef = useRef<number>(0);
  const faceAbsentSinceRef = useRef<number | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const audioIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastNoiseTimeRef = useRef<number>(0);

  const [isEngineReady, setIsEngineReady] = useState(MediaPipeEngine.isReady());
  const [faceCount, setFaceCount] = useState(1);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [violationCount, setViolationCount] = useState(0);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [isNoiseDetected, setIsNoiseDetected] = useState(false);

  const config = sessionContext.config;
  const sessionId = sessionContext.sessionId;

  // ─── Violation Handler (shared by all modules) ─────

  const handleViolation = useCallback(
    (violation: BrowserViolation | Violation) => {
      ViolationBuffer.push(violation as Violation);
      setViolationCount((c) => c + 1);

      // Sync tab switch count from BrowserGuard
      const guardState = BrowserGuard.getState();
      setTabSwitchCount(guardState.tabSwitchCount);
      setIsFullscreen(guardState.isFullscreen);
    },
    [],
  );

  // ─── Face Detection Loop ──────────────────────────

  const analyzeFrame = useCallback(() => {
    if (!engineRunningRef.current) return;

    const video = videoRef.current;
    const now = performance.now();

    // Throttle to ~4fps (every 250ms)
    if (video && video.readyState >= 2 && now - lastCheckRef.current > 250) {
      lastCheckRef.current = now;
      const result = MediaPipeEngine.detectFaces(video, now);
      setFaceCount(result.faceCount);

      // Face absence tracking (dynamic grace window from config)
      const faceAbsenceTimeoutSec = config.face_absence_timeout ?? 3;
      const absenceTimeoutMs = faceAbsenceTimeoutSec * 1000;
      if (result.faceCount === 0) {
        if (!faceAbsentSinceRef.current) {
          faceAbsentSinceRef.current = Date.now();
        } else if (Date.now() - faceAbsentSinceRef.current > absenceTimeoutMs) {
          handleViolation({
            type: "FACE_ABSENT",
            timestamp: new Date().toISOString(),
            severity: "MEDIUM",
            detail: `No face detected for more than ${faceAbsenceTimeoutSec} seconds`,
          });
          faceAbsentSinceRef.current = Date.now(); // Reset cooldown
        }
      } else {
        faceAbsentSinceRef.current = null;
      }

      // Multiple face detection
      if (result.faceCount > 1 && config.multiple_face_detection) {
        handleViolation({
          type: "MULTIPLE_FACES",
          timestamp: new Date().toISOString(),
          severity: "HIGH",
          detail: `${result.faceCount} faces detected in frame`,
        });
      }
    }

    animFrameRef.current = requestAnimationFrame(analyzeFrame);
  }, [config.multiple_face_detection, config.face_absence_timeout, handleViolation]);

  // ─── Engine Controls ──────────────────────────────

  const startEngine = useCallback(
    (stream: MediaStream | null) => {
      // Attach video source
      if (stream && videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }

      setActiveStream(stream);
      engineRunningRef.current = true;

      const isFaceEnabled = config.active_modules?.includes("face");

      // Initialize MediaPipe if not already ready (should be warm from preflight) and face module is enabled
      if (stream && isFaceEnabled) {
        if (MediaPipeEngine.isReady()) {
          setIsEngineReady(true);
          animFrameRef.current = requestAnimationFrame(analyzeFrame);
        } else {
          MediaPipeEngine.initialize().then(() => {
            setIsEngineReady(MediaPipeEngine.isReady());
            if (engineRunningRef.current) {
              animFrameRef.current = requestAnimationFrame(analyzeFrame);
            }
          });
        }
      } else {
        // If face detection is not enabled or there is no stream, engine is "ready" by default
        setIsEngineReady(true);
      }

      // Initialize audio levels checking if audio module is enabled
      const isAudioEnabled = config.active_modules?.includes("audio") && config.audio_enabled;
      if (stream && isAudioEnabled && stream.getAudioTracks().length > 0) {
        try {
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          const ctx = new AudioContextClass();
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;

          const source = ctx.createMediaStreamSource(stream);
          source.connect(analyser);

          audioCtxRef.current = ctx;
          audioAnalyserRef.current = analyser;
          audioSourceRef.current = source;

          ctx.resume().catch(() => {});

          const bufferLength = analyser.frequencyBinCount;
          const dataArray = new Float32Array(bufferLength);
          const sensitivity = config.noise_sensitivity ?? 0.01;

          audioIntervalRef.current = setInterval(() => {
            if (!engineRunningRef.current) return;
            analyser.getFloatTimeDomainData(dataArray);

            let sum = 0;
            for (let i = 0; i < bufferLength; i++) {
              sum += dataArray[i] * dataArray[i];
            }
            const rms = Math.sqrt(sum / bufferLength);

            // Update live monitoring state
            setAudioLevel(rms);
            setIsNoiseDetected(rms > sensitivity);

            if (rms > sensitivity) {
              const now = Date.now();
              if (now - lastNoiseTimeRef.current > 5000) {
                lastNoiseTimeRef.current = now;
                handleViolation({
                  type: "NOISE_DETECTED",
                  timestamp: new Date().toISOString(),
                  severity: "LOW",
                  detail: `Ambient audio volume (${rms.toFixed(4)}) exceeded sensitivity threshold (${sensitivity})`,
                });
              }
            }
          }, 150);
        } catch (err) {
          console.error("Failed to initialize Web Audio proctoring:", err);
        }
      }

      // Attach browser guard
      BrowserGuard.attach({
        tabSwitchTolerance: config.tab_switch_tolerance,
        onViolation: handleViolation,
      });

      // Start violation buffer auto-flush
      ViolationBuffer.startAutoFlush(async (violations) => {
        const res = await flushRiskEvents(sessionId, violations);
        if (!res.success) {
          throw new Error(res.error || "Failed to flush risk events");
        }
      });
    },
    [
      analyzeFrame,
      config.tab_switch_tolerance,
      handleViolation,
      sessionId,
      setActiveStream,
      config.active_modules,
      config.audio_enabled,
      config.noise_sensitivity,
    ],
  );

  const stopEngine = useCallback(async () => {
    engineRunningRef.current = false;

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }

    // Stop and clean up audio context & interval
    if (audioIntervalRef.current) {
      clearInterval(audioIntervalRef.current);
      audioIntervalRef.current = null;
    }
    try {
      audioSourceRef.current?.disconnect();
      audioSourceRef.current = null;
      audioCtxRef.current?.close();
      audioCtxRef.current = null;
      audioAnalyserRef.current = null;
    } catch (err) {
      console.error("Error closing AudioContext:", err);
    }

    // Stop video stream
    if (videoRef.current?.srcObject) {
      const tracks = (videoRef.current.srcObject as MediaStream).getTracks();
      tracks.forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }

    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
    }

    setActiveStream(null);

    // Detach browser guard
    BrowserGuard.detach();

    // Stop and await the flush of remaining violations
    await ViolationBuffer.stop();

    // Reset audio state variables
    setAudioLevel(0);
    setIsNoiseDetected(false);
  }, [activeStream, setActiveStream]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      engineRunningRef.current = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioIntervalRef.current) clearInterval(audioIntervalRef.current);
      try {
        audioSourceRef.current?.disconnect();
        audioCtxRef.current?.close();
      } catch (_) {}
      BrowserGuard.detach();
      ViolationBuffer.stop();
      setAudioLevel(0);
      setIsNoiseDetected(false);
    };
  }, []);

  const actionsValue = useMemo(() => ({
    startEngine,
    stopEngine,
    requestFullscreen: BrowserGuard.requestFullscreen,
  }), [startEngine, stopEngine]);

  return (
    <ProctoringActionsContext.Provider value={actionsValue}>
      <ProctoringDataContext.Provider
        value={{
          isEngineReady,
          faceCount,
          tabSwitchCount,
          isFullscreen,
          violationCount,
          videoRef,
          activeStream,
          audioLevel,
          isNoiseDetected,
          noiseSensitivity: config.noise_sensitivity ?? 0.01,
          audioEnabled: !!(config.active_modules?.includes("audio") && config.audio_enabled),
        }}
      >
        {/* Tiny active video wrapper to prevent browser decoding/compositing throttling */}
        <div
          style={{
            position: "fixed",
            bottom: 0,
            right: 0,
            width: "1px",
            height: "1px",
            overflow: "hidden",
            opacity: 0.01,
            pointerEvents: "none",
            zIndex: -9999,
          }}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        </div>
        {children}
      </ProctoringDataContext.Provider>
    </ProctoringActionsContext.Provider>
  );
}
