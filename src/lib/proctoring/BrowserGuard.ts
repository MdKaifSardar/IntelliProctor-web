/**
 * BrowserGuard — Browser Event Monitor
 *
 * Pure TypeScript module with zero React dependency.
 * Monitors tab switches, fullscreen state, and copy/paste attempts.
 */

export interface BrowserViolation {
  type: "TAB_SWITCH" | "FULLSCREEN_EXIT" | "COPY_PASTE";
  timestamp: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  detail: string;
}

function log(...args: unknown[]) {
  console.log("[BrowserGuard]", ...args);
}

interface BrowserGuardConfig {
  tabSwitchTolerance: number;
  onViolation: (violation: BrowserViolation) => void;
}

interface BrowserGuardState {
  tabSwitchCount: number;
  isFullscreen: boolean;
  isAttached: boolean;
}

let _config: BrowserGuardConfig | null = null;
let _state: BrowserGuardState = {
  tabSwitchCount: 0,
  isFullscreen: false,
  isAttached: false,
};

// Store bound handlers for proper cleanup
let _handleVisibility: (() => void) | null = null;
let _handleFullscreen: (() => void) | null = null;
let _handleCopyPaste: ((e: Event) => void) | null = null;

/**
 * Attach all browser event listeners.
 * Safe to call multiple times — detaches first if already attached.
 */
export function attach(config: BrowserGuardConfig): void {
  if (_state.isAttached) detach();

  _config = config;
  _state.isFullscreen = !!document.fullscreenElement;
  log(`Attached (tolerance: ${config.tabSwitchTolerance})`);

  _handleVisibility = () => {
    if (document.hidden) {
      _state.tabSwitchCount++;
      const count = _state.tabSwitchCount;
      log(`Violation: TAB_SWITCH #${count} (${count >= config.tabSwitchTolerance ? "HIGH" : "MEDIUM"})`);
      _config?.onViolation({
        type: "TAB_SWITCH",
        timestamp: new Date().toISOString(),
        severity: count >= config.tabSwitchTolerance ? "HIGH" : "MEDIUM",
        detail: `Tab switch #${count} (tolerance: ${config.tabSwitchTolerance})`,
      });
    }
  };

  _handleFullscreen = () => {
    const isFs = !!document.fullscreenElement;
    const wasFs = _state.isFullscreen;
    _state.isFullscreen = isFs;

    if (wasFs && !isFs) {
      log("Violation: FULLSCREEN_EXIT (MEDIUM)");
      _config?.onViolation({
        type: "FULLSCREEN_EXIT",
        timestamp: new Date().toISOString(),
        severity: "MEDIUM",
        detail: "Candidate exited fullscreen mode",
      });
    }
  };

  _handleCopyPaste = (e: Event) => {
    log(`Violation: COPY_PASTE — ${e.type} (LOW)`);
    _config?.onViolation({
      type: "COPY_PASTE",
      timestamp: new Date().toISOString(),
      severity: "LOW",
      detail: `${e.type} attempt detected`,
    });
  };

  document.addEventListener("visibilitychange", _handleVisibility);
  document.addEventListener("fullscreenchange", _handleFullscreen);
  document.addEventListener("copy", _handleCopyPaste);
  document.addEventListener("paste", _handleCopyPaste);

  _state.isAttached = true;
}

/** Remove all browser event listeners. */
export function detach(): void {
  if (_handleVisibility) document.removeEventListener("visibilitychange", _handleVisibility);
  if (_handleFullscreen) document.removeEventListener("fullscreenchange", _handleFullscreen);
  if (_handleCopyPaste) {
    document.removeEventListener("copy", _handleCopyPaste);
    document.removeEventListener("paste", _handleCopyPaste);
  }

  _handleVisibility = null;
  _handleFullscreen = null;
  _handleCopyPaste = null;
  _state.isAttached = false;
  log("Detached");
}

/** Get the current guard state. */
export function getState(): Readonly<BrowserGuardState> {
  return { ..._state };
}

/** Reset tab switch counter (e.g., on session start). */
export function resetCounters(): void {
  _state.tabSwitchCount = 0;
}

/** Request fullscreen on the document element. */
export function requestFullscreen(): void {
  document.documentElement.requestFullscreen?.().catch(() => {});
}
