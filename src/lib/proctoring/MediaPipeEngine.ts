/**
 * MediaPipeEngine — Singleton AI Face Detection Engine
 *
 * Pure TypeScript module with zero React dependency.
 * Once initialized, persists across Next.js client-side navigations.
 * Both Preflight and Session pages consume the same instance.
 */

let _instance: MediaPipeEngineInstance | null = null;

interface DetectionResult {
  faceCount: number;
  timestamp: number;
}

interface MediaPipeEngineInstance {
  detectFaces: (video: HTMLVideoElement, timestamp: number) => DetectionResult;
  dispose: () => void;
}

type InitStatus = "idle" | "loading" | "ready" | "error";

let _status: InitStatus = "idle";
let _initPromise: Promise<void> | null = null;
let _error: string | null = null;

/**
 * Initialize the MediaPipe FaceLandmarker model.
 * Safe to call multiple times — subsequent calls return the same promise.
 */
export function initialize(): Promise<void> {
  if (_status === "ready") return Promise.resolve();
  if (_initPromise) return _initPromise;

  _status = "loading";
  _initPromise = _doInit();
  return _initPromise;
}

async function _doInit(): Promise<void> {
  try {
    const vision = await import("@mediapipe/tasks-vision");
    const { FaceLandmarker, FilesetResolver } = vision;

    const wasmFileset = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm",
    );

    const landmarker = await FaceLandmarker.createFromOptions(wasmFileset, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        delegate: "GPU",
      },
      runningMode: "VIDEO",
      numFaces: 3,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: false,
    });

    _instance = {
      detectFaces: (video: HTMLVideoElement, timestamp: number): DetectionResult => {
        try {
          const result = landmarker.detectForVideo(video, timestamp);
          return {
            faceCount: result.faceLandmarks?.length ?? 0,
            timestamp,
          };
        } catch {
          return { faceCount: 0, timestamp };
        }
      },
      dispose: () => {
        landmarker.close();
        _instance = null;
        _status = "idle";
        _initPromise = null;
      },
    };

    _status = "ready";
    _error = null;
  } catch (err) {
    _status = "error";
    _error = err instanceof Error ? err.message : "MediaPipe initialization failed";
    _initPromise = null;
    console.error("[MediaPipeEngine] Init failed:", err);
  }
}

/**
 * Run face detection on a single video frame.
 * Returns { faceCount: 0 } if engine is not ready.
 */
export function detectFaces(video: HTMLVideoElement, timestamp: number): DetectionResult {
  if (!_instance) return { faceCount: 0, timestamp };
  return _instance.detectFaces(video, timestamp);
}

/** Check if the engine is ready to process frames. */
export function isReady(): boolean {
  return _status === "ready";
}

/** Get the current initialization status. */
export function getStatus(): InitStatus {
  return _status;
}

/** Get the error message if initialization failed. */
export function getError(): string | null {
  return _error;
}

/** Fully dispose the engine (only call on page unload). */
export function dispose(): void {
  _instance?.dispose();
}
