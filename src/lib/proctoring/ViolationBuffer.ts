/**
 * ViolationBuffer — Batched Violation Writer
 *
 * Pure TypeScript module with zero React dependency.
 * Buffers violations in memory and flushes them periodically
 * via a provided callback (typically a server action).
 */

export interface Violation {
  type: string;
  timestamp: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  detail: string;
}

type FlushCallback = (violations: Violation[]) => Promise<void>;

function log(...args: unknown[]) {
  console.log("[ViolationBuffer]", ...args);
}

const FLUSH_INTERVAL_MS = 30_000; // 30 seconds

let _buffer: Violation[] = [];
let _intervalId: ReturnType<typeof setInterval> | null = null;
let _flushCallback: FlushCallback | null = null;
let _isFlushing = false;

/** Add a violation to the buffer. */
export function push(violation: Violation): void {
  _buffer.push(violation);
  log(`Push: ${violation.type} (buffer: ${_buffer.length})`);
}

/** Get the current buffer size (for UI display). */
export function getBufferSize(): number {
  return _buffer.length;
}

/**
 * Start the auto-flush interval.
 * The callback receives the batched violations to write to Firestore.
 */
export function startAutoFlush(callback: FlushCallback): void {
  _flushCallback = callback;

  if (_intervalId) clearInterval(_intervalId);

  _intervalId = setInterval(() => {
    flush();
  }, FLUSH_INTERVAL_MS);
}

/**
 * Flush all buffered violations immediately via the callback.
 * Safe to call concurrently — deduplicates with a flushing guard.
 */
export async function flush(): Promise<void> {
  if (_isFlushing || _buffer.length === 0 || !_flushCallback) return;

  _isFlushing = true;
  const batch = [..._buffer];
  _buffer = [];

  log(`Flushing ${batch.length} violations → server action`);

  try {
    await _flushCallback(batch);
    log("Flush success");
  } catch (err) {
    // On failure, put the violations back at the front of the buffer
    _buffer = [...batch, ..._buffer];
    log(`Flush FAILED, re-queued ${batch.length} violations`);
    console.error("[ViolationBuffer] Flush failed:", err);
  } finally {
    _isFlushing = false;
  }
}

/** Stop auto-flush and force-flush any remaining violations. */
export async function stop(): Promise<void> {
  if (_intervalId) {
    clearInterval(_intervalId);
    _intervalId = null;
  }
  await flush();
}

/** Clear all state (for testing or full reset). */
export function reset(): void {
  _buffer = [];
  _isFlushing = false;
  if (_intervalId) {
    clearInterval(_intervalId);
    _intervalId = null;
  }
  _flushCallback = null;
}
