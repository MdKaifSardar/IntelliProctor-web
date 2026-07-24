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
  isCalibrated: boolean;
  isCalibrating: boolean;
  calibrationProgress: number;
  calibrationWarning: string | null;
  yaw: number;
  pitch: number;
  isGazeViolated: boolean;
  hardwareDisableCount: number;
  isKickedOut: boolean;
  isCameraMuted: boolean;
  isMicMuted: boolean;
  fullscreenExitCount: number;
}

export interface ProctoringActionsState {
  startEngine: (stream: MediaStream | null) => void;
  stopEngine: () => Promise<void>;
  requestFullscreen: () => void;
  startCalibration: () => void;
  stopCalibration: () => void;
  resetCalibration: () => void;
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

  const [hardwareDisableCount, setHardwareDisableCount] = useState(0);
  const [isKickedOut, setIsKickedOut] = useState(false);
  const [isCameraMuted, setIsCameraMuted] = useState(false);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [fullscreenExitCount, setFullscreenExitCount] = useState(0);
  const fullscreenExitCountRef = useRef<number>(0);
  const wasVideoActiveRef = useRef<boolean>(true);
  const wasAudioActiveRef = useRef<boolean>(true);
  const hardwareDisableCountRef = useRef<number>(0);
  const monitorIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Gaze States
  const [isCalibrated, setIsCalibratedState] = useState(false);
  const [isCalibrating, setIsCalibratingState] = useState(false);
  const isCalibratedRef = useRef(false);
  const isCalibratingRef = useRef(false);

  const setIsCalibrated = useCallback((val: boolean) => {
    isCalibratedRef.current = val;
    setIsCalibratedState(val);
  }, []);

  const setIsCalibrating = useCallback((val: boolean) => {
    isCalibratingRef.current = val;
    setIsCalibratingState(val);
  }, []);

  const [calibrationProgress, setCalibrationProgress] = useState(0);
  const [calibrationWarning, setCalibrationWarning] = useState<string | null>(null);
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [isGazeViolated, setIsGazeViolated] = useState(false);

  // Gaze References (High-Performance math & counters)
  const baselineYawRef = useRef(0);
  const baselinePitchRef = useRef(0);
  const accumYawRef = useRef(0);
  const accumPitchRef = useRef(0);
  const calibFramesCountRef = useRef(0);
  const gazeViolatedRef = useRef(false);
  const gazeViolationCounterRef = useRef(0);
  const pitchViolationCounterRef = useRef(0);
  const lastGazeCheckRef = useRef(0);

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

      const isFsGuardActive = ((config as any)?.enable_fullscreen_guard ?? true) !== false;
      const isTabGuardActive = ((config as any)?.enable_tab_switch_guard ?? true) !== false;

      if (violation.type === "FULLSCREEN_EXIT" && isFsGuardActive) {
        fullscreenExitCountRef.current += 1;
        setFullscreenExitCount(fullscreenExitCountRef.current);
        if (fullscreenExitCountRef.current > 3) {
          setIsKickedOut(true);
        }
      }

      // Kickout if tab switches exceed tolerance
      if (isTabGuardActive && guardState.tabSwitchCount > (config.tab_switch_tolerance ?? 3)) {
        setIsKickedOut(true);
      }
    },
    [],
  );

  // ─── Face Detection Loop ──────────────────────────

  const analyzeFrame = useCallback(() => {
    if (!engineRunningRef.current) return;

    const video = videoRef.current;
    const now = performance.now();

    // Throttle to ~4fps (every 250ms) for standard face count tracking
    if (video && video.readyState >= 2 && now - lastCheckRef.current > 250) {
      lastCheckRef.current = now;
      const result = MediaPipeEngine.detectFaces(video, now);
      setFaceCount(result.faceCount);

      const isGazeEnabled = config.active_modules?.includes("gaze");

      // ─── Face Absence & Multiple Face Checks ───
      const faceAbsenceTimeoutSec = config.face_absence_timeout ?? 3;
      const absenceTimeoutMs = faceAbsenceTimeoutSec * 1000;
      if (result.faceCount === 0) {
        // Reset gaze violation states if face is missing
        gazeViolationCounterRef.current = 0;
        pitchViolationCounterRef.current = 0;
        if (gazeViolatedRef.current) {
          gazeViolatedRef.current = false;
          setIsGazeViolated(false);
        }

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

        // If calibrating: show feedback
        if (isCalibratingRef.current) {
          setCalibrationWarning("Face not detected. Look at the screen.");
        }
      } else {
        faceAbsentSinceRef.current = null;
      }

      if (result.faceCount > 1) {
        if (config.multiple_face_detection) {
          handleViolation({
            type: "MULTIPLE_FACES",
            timestamp: new Date().toISOString(),
            severity: "HIGH",
            detail: `${result.faceCount} faces detected in frame`,
          });
        }
        if (isCalibratingRef.current) {
          setCalibrationWarning("Multiple faces detected.");
        }
      }

      // ─── Gaze Calibration & Tracking Loop (FaceCount === 1) ───
      if (result.faceCount === 1) {
        // Convert radians rotation to normalized (-1.0 to 1.0) units like backend Python (fractions of 90 degrees)
        const rawYaw = result.yaw ? (result.yaw * 2) / Math.PI : 0;
        const rawPitch = result.pitch ? (result.pitch * 2) / Math.PI : 0;

        setYaw(rawYaw);
        setPitch(rawPitch);

        // A. Calibration Phase
        if (isCalibratingRef.current) {
          const degYaw = Math.abs(rawYaw * 90);
          const degPitch = Math.abs(rawPitch * 90);
          const offsetLimit = 20.0; // Max allowed degrees from screen center during calibration

          if (degYaw > offsetLimit || degPitch > offsetLimit) {
            setCalibrationWarning("Look Straight to Continue!");
          } else {
            setCalibrationWarning(null);
            accumYawRef.current += rawYaw;
            accumPitchRef.current += rawPitch;
            calibFramesCountRef.current += 1;

            const progress = Math.min(1.0, calibFramesCountRef.current / 60);
            setCalibrationProgress(progress);

            if (calibFramesCountRef.current >= 60) {
              baselineYawRef.current = accumYawRef.current / 60;
              baselinePitchRef.current = accumPitchRef.current / 60;
              setIsCalibrated(true);
              setIsCalibrating(false);
              setCalibrationWarning(null);

              try {
                sessionStorage.setItem(
                  `gaze_calibration_${sessionId}`,
                  JSON.stringify({
                    baselineYaw: baselineYawRef.current,
                    baselinePitch: baselinePitchRef.current,
                  })
                );
              } catch (_) {}
            }
          }
        }

        // B. Active Tracking Phase
        if (isCalibratedRef.current && isGazeEnabled && !isCalibratingRef.current && now - lastGazeCheckRef.current > 200) {
          lastGazeCheckRef.current = now;

          const calibratedYaw = rawYaw - baselineYawRef.current;
          const calibratedPitch = rawPitch - baselinePitchRef.current;

          const sens = config.gaze_sensitivity ?? 0.5;
          const threshold = 35.0 * (1.1 - sens); // Scale to degrees (e.g. 21 deg at 0.5 sensitivity)
          const yawThreshold = threshold / 90.0;
          const pitchThresholdUp = threshold / 90.0;
          const pitchThresholdDown = (threshold * 0.75) / 90.0;

          const isLookingAway = Math.abs(calibratedYaw) > yawThreshold;
          const isPitchViolation =
            calibratedPitch < -pitchThresholdUp || calibratedPitch > pitchThresholdDown;

          // Yaw Violation Check (Left/Right)
          if (isLookingAway) {
            gazeViolationCounterRef.current += 1;
            if (gazeViolationCounterRef.current > 3) {
              if (!gazeViolatedRef.current) {
                gazeViolatedRef.current = true;
                setIsGazeViolated(true);
                handleViolation({
                  type: "LOOKING_AWAY",
                  timestamp: new Date().toISOString(),
                  severity: "LOW",
                  detail: `Extensive looking away (yaw: ${calibratedYaw.toFixed(2)})`,
                });
              }
            }
          } else {
            gazeViolationCounterRef.current = 0;
          }

          // Pitch Violation Check (Up/Down)
          if (isPitchViolation) {
            pitchViolationCounterRef.current += 1;
            if (pitchViolationCounterRef.current > 3) {
              if (!gazeViolatedRef.current) {
                gazeViolatedRef.current = true;
                setIsGazeViolated(true);
                handleViolation({
                  type: "PITCH_VIOLATION",
                  timestamp: new Date().toISOString(),
                  severity: "MEDIUM",
                  detail: `Looking Up/Down detected (pitch: ${calibratedPitch.toFixed(2)})`,
                });
              }
            }
          } else {
            pitchViolationCounterRef.current = 0;
          }

          // Reset flag when candidate looks back at screen
          if (!isLookingAway && !isPitchViolation) {
            if (gazeViolatedRef.current) {
              gazeViolatedRef.current = false;
              setIsGazeViolated(false);
            }
          }
        }
      }
    }

    animFrameRef.current = requestAnimationFrame(analyzeFrame);
  }, [
    config.multiple_face_detection,
    config.face_absence_timeout,
    config.active_modules,
    config.gaze_sensitivity,
    sessionId,
    handleViolation,
  ]);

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

      // Load saved calibration offsets if available
      try {
        const saved = sessionStorage.getItem(`gaze_calibration_${sessionId}`);
        if (saved) {
          const parsed = JSON.parse(saved);
          baselineYawRef.current = parsed.baselineYaw ?? 0;
          baselinePitchRef.current = parsed.baselinePitch ?? 0;
          setIsCalibrated(true);
        } else {
          setIsCalibrated(false);
        }
      } catch (_) {
        setIsCalibrated(false);
      }

      const isFaceEnabled = config.active_modules?.includes("face") || config.active_modules?.includes("gaze");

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
        enableFullscreenGuard: (config as any).enable_fullscreen_guard ?? true,
        enableTabSwitchGuard: (config as any).enable_tab_switch_guard ?? true,
        enableCopyPasteGuard: (config as any).enable_copy_paste_guard ?? true,
        enableMouseLeaveGuard: (config as any).enable_mouseleave_guard ?? true,
        enableContextMenuGuard: (config as any).enable_context_menu_guard ?? true,
        onViolation: handleViolation,
      });

      // Start violation buffer auto-flush
      ViolationBuffer.startAutoFlush(async (violations) => {
        const res = await flushRiskEvents(sessionId, violations);
        if (!res.success) {
          throw new Error(res.error || "Failed to flush risk events");
        }
      });

      // Monitor camera/microphone hardware tracks if proctoring modules are active
      const isVideoRequired = !!(config.active_modules?.includes("face") || config.active_modules?.includes("gaze") || config.active_modules?.includes("object"));
      const isAudioRequired = !!(config.active_modules?.includes("audio") && config.audio_enabled);

      if (!stream) {
        if (isVideoRequired) {
          setIsCameraMuted(true);
          handleViolation({
            type: "CAMERA_DISABLED",
            timestamp: new Date().toISOString(),
            severity: "HIGH",
            detail: "Camera stream is missing on session entry",
          });
        }
        if (isAudioRequired) {
          setIsMicMuted(true);
          handleViolation({
            type: "MIC_DISABLED",
            timestamp: new Date().toISOString(),
            severity: "HIGH",
            detail: "Microphone stream is missing on session entry",
          });
        }
        if (isVideoRequired || isAudioRequired) {
          setIsKickedOut(true);
        }
      } else {
        const hasVideoTrack = stream.getVideoTracks().length > 0;
        const hasAudioTrack = stream.getAudioTracks().length > 0;
        const missingVideo = isVideoRequired && !hasVideoTrack;
        const missingAudio = isAudioRequired && !hasAudioTrack;
        
        if (missingVideo) {
          setIsCameraMuted(true);
          handleViolation({
            type: "CAMERA_DISABLED",
            timestamp: new Date().toISOString(),
            severity: "HIGH",
            detail: "Camera track is disabled on session entry",
          });
        }
        if (missingAudio) {
          setIsMicMuted(true);
          handleViolation({
            type: "MIC_DISABLED",
            timestamp: new Date().toISOString(),
            severity: "HIGH",
            detail: "Microphone track is disabled on session entry",
          });
        }
        
        if (missingVideo || missingAudio) {
          setIsKickedOut(true);
        }
      }

      if (stream && (isVideoRequired || isAudioRequired)) {
        // Initialize baseline states based on current tracks
        const initialVideo = stream.getVideoTracks()[0];
        const initialAudio = stream.getAudioTracks()[0];
        wasVideoActiveRef.current = !!(initialVideo && initialVideo.readyState === "live" && !initialVideo.muted && initialVideo.enabled);
        wasAudioActiveRef.current = !!(initialAudio && initialAudio.readyState === "live" && !initialAudio.muted && initialAudio.enabled);

        monitorIntervalRef.current = setInterval(() => {
          if (!engineRunningRef.current) return;

          const videoTrack = stream.getVideoTracks()[0];
          const audioTrack = stream.getAudioTracks()[0];

          // 1. Verify Video Track (if camera proctoring is active)
          if (isVideoRequired) {
            const isVideoActive = !!(videoTrack && videoTrack.readyState === "live" && !videoTrack.muted && videoTrack.enabled);
            setIsCameraMuted(!isVideoActive);
            if (wasVideoActiveRef.current && !isVideoActive) {
              hardwareDisableCountRef.current += 1;
              setHardwareDisableCount(hardwareDisableCountRef.current);
              
              handleViolation({
                type: "CAMERA_DISABLED",
                timestamp: new Date().toISOString(),
                severity: "HIGH",
                detail: `Camera stream stopped or muted (Attempt #${hardwareDisableCountRef.current})`,
              });
              wasVideoActiveRef.current = false;
              setIsKickedOut(true);
              if (monitorIntervalRef.current) clearInterval(monitorIntervalRef.current);
            } else if (!wasVideoActiveRef.current && isVideoActive) {
              wasVideoActiveRef.current = true; // Recovered/re-enabled
            }
          }

          // 2. Verify Audio Track (if microphone proctoring is active)
          if (isAudioRequired) {
            const isAudioActive = !!(audioTrack && audioTrack.readyState === "live" && !audioTrack.muted && audioTrack.enabled);
            setIsMicMuted(!isAudioActive);
            if (wasAudioActiveRef.current && !isAudioActive) {
              hardwareDisableCountRef.current += 1;
              setHardwareDisableCount(hardwareDisableCountRef.current);
              
              handleViolation({
                type: "MIC_DISABLED",
                timestamp: new Date().toISOString(),
                severity: "HIGH",
                detail: `Microphone stream stopped or muted (Attempt #${hardwareDisableCountRef.current})`,
              });
              wasAudioActiveRef.current = false;
              setIsKickedOut(true);
              if (monitorIntervalRef.current) clearInterval(monitorIntervalRef.current);
            } else if (!wasAudioActiveRef.current && isAudioActive) {
              wasAudioActiveRef.current = true; // Recovered/re-enabled
            }
          }
        }, 1000);
      }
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
    if (monitorIntervalRef.current) {
      clearInterval(monitorIntervalRef.current);
      monitorIntervalRef.current = null;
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
    setIsCameraMuted(false);
    setIsMicMuted(false);
  }, [activeStream, setActiveStream]);

  const startCalibration = useCallback(() => {
    setIsCalibrating(true);
    setIsCalibrated(false);
    setCalibrationProgress(0);
    setCalibrationWarning(null);
    accumYawRef.current = 0;
    accumPitchRef.current = 0;
    calibFramesCountRef.current = 0;
  }, []);

  const stopCalibration = useCallback(() => {
    setIsCalibrating(false);
    setCalibrationProgress(0);
    setCalibrationWarning(null);
  }, []);

  const resetCalibration = useCallback(() => {
    setIsCalibrating(false);
    setIsCalibrated(false);
    setCalibrationProgress(0);
    setCalibrationWarning(null);
    baselineYawRef.current = 0;
    baselinePitchRef.current = 0;
    try {
      sessionStorage.removeItem(`gaze_calibration_${sessionId}`);
    } catch (_) {}
  }, [sessionId]);

  // Tab switching / visibility detection during calibration
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden" && isCalibrating) {
        stopCalibration();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isCalibrating, stopCalibration]);

  // Sync fullscreen state reactively with browser state
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    handleFsChange(); // Initialize
    return () => {
      document.removeEventListener("fullscreenchange", handleFsChange);
    };
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      engineRunningRef.current = false;
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioIntervalRef.current) clearInterval(audioIntervalRef.current);
      if (monitorIntervalRef.current) clearInterval(monitorIntervalRef.current);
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
    startCalibration,
    stopCalibration,
    resetCalibration,
  }), [startEngine, stopEngine, startCalibration, stopCalibration, resetCalibration]);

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
          isCalibrated,
          isCalibrating,
          calibrationProgress,
          calibrationWarning,
          yaw,
          pitch,
          isGazeViolated,
          hardwareDisableCount,
          isKickedOut,
          isCameraMuted,
          isMicMuted,
          fullscreenExitCount,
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
