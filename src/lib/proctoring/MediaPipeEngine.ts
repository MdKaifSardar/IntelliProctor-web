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
  yaw?: number;
  pitch?: number;
}

interface MediaPipeEngineInstance {
  detectFaces: (video: HTMLVideoElement, timestamp: number) => DetectionResult;
  dispose: () => void;
}

type InitStatus = "idle" | "loading" | "ready" | "error";

let _status: InitStatus = "idle";
let _initPromise: Promise<void> | null = null;
let _error: string | null = null;

function log(...args: unknown[]) {
  console.log("[MediaPipeEngine]", ...args);
}

/**
 * Initialize the MediaPipe FaceLandmarker model.
 * Safe to call multiple times — subsequent calls return the same promise.
 */
export function initialize(): Promise<void> {
  if (_status === "ready") {
    log("Already initialized, skipping");
    return Promise.resolve();
  }
  if (_initPromise) {
    log("Init already in progress, returning existing promise");
    return _initPromise;
  }

  log("Status: idle → loading");
  _status = "loading";
  _initPromise = _doInit();
  return _initPromise;
}

async function _doInit(): Promise<void> {
  try {
    log("Importing @mediapipe/tasks-vision...");
    const vision = await import("@mediapipe/tasks-vision");
    const { FaceLandmarker, FilesetResolver } = vision;

    log("Loading WASM fileset from CDN...");
    const wasmFileset = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm",
    );
    log("WASM fileset loaded");

    const modelOptions = {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        delegate: "GPU" as const,
      },
      runningMode: "VIDEO" as const,
      numFaces: 3,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: true,
    };

    let landmarker: Awaited<ReturnType<typeof FaceLandmarker.createFromOptions>>;

    // Try GPU first, fallback to CPU
    try {
      log("Creating FaceLandmarker (delegate: GPU)...");
      landmarker = await FaceLandmarker.createFromOptions(wasmFileset, modelOptions);
      log("FaceLandmarker created (GPU)");
    } catch (gpuErr) {
      log("GPU delegate failed, falling back to CPU:", gpuErr);
      landmarker = await FaceLandmarker.createFromOptions(wasmFileset, {
        ...modelOptions,
        baseOptions: { ...modelOptions.baseOptions, delegate: "CPU" },
      });
      log("FaceLandmarker created (CPU fallback)");
    }

    _instance = {
      detectFaces: (video: HTMLVideoElement, timestamp: number): DetectionResult => {
        try {
          const result = landmarker.detectForVideo(video, timestamp);
          const faceCount = result.faceLandmarks?.length ?? 0;
          
          if (faceCount > 0 && result.facialTransformationMatrixes && result.facialTransformationMatrixes.length > 0) {
            const m = result.facialTransformationMatrixes[0].data; // Float32Array (16) column-major
            
            const r20 = m[2];
            const r21 = m[6];
            const r22 = m[10];

            const pitch = Math.asin(-r21);
            const yaw = Math.atan2(r20, r22);

            return {
              faceCount,
              timestamp,
              yaw,
              pitch,
            };
          }
          
          return {
            faceCount,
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
        log("Disposed");
      },
    };

    _status = "ready";
    _error = null;
    log("Status: loading → ready ✅");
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
