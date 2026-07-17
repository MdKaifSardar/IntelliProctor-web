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
let _handleContextMenu: ((e: Event) => void) | null = null;

const fullscreenEvents = [
  "fullscreenchange",
  "webkitfullscreenchange",
  "mozfullscreenchange",
  "MSFullscreenChange",
];

function getFullscreenElement(): Element | null {
  const doc = document as any;
  return (
    doc.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement ||
    null
  );
}

const isTargetingEditor = (target: HTMLElement | null): boolean => {
  if (!target) return false;
  if (target.id === "workspace-code-textarea") return true;
  let current: HTMLElement | null = target;
  while (current) {
    if (current.id === "workspace-code-textarea") {
      return true;
    }
    current = current.parentElement;
  }
  return false;
};

/**
 * Attach all browser event listeners.
 * Safe to call multiple times — detaches first if already attached.
 */
export function attach(config: BrowserGuardConfig): void {
  if (_state.isAttached) detach();

  _config = config;
  _state.isFullscreen = !!getFullscreenElement();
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
    const isFs = !!getFullscreenElement();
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
    const target = e.target as HTMLElement;
    if (isTargetingEditor(target)) return;
    
    // Silently block copying, pasting, and cutting outside the code editor
    e.preventDefault();
  };

  _handleContextMenu = (e: Event) => {
    // Silently block right-clicks (context menu) globally
    e.preventDefault();
  };

  document.addEventListener("visibilitychange", _handleVisibility);
  fullscreenEvents.forEach((ev) => {
    document.addEventListener(ev, _handleFullscreen!);
  });
  document.addEventListener("copy", _handleCopyPaste);
  document.addEventListener("paste", _handleCopyPaste);
  document.addEventListener("cut", _handleCopyPaste);
  document.addEventListener("contextmenu", _handleContextMenu);

  _state.isAttached = true;

  // Trigger violation if proctoring starts outside of fullscreen mode
  if (!_state.isFullscreen) {
    log("Violation: INITIAL_FULLSCREEN_EXIT (MEDIUM)");
    _config?.onViolation({
      type: "FULLSCREEN_EXIT",
      timestamp: new Date().toISOString(),
      severity: "MEDIUM",
      detail: "Candidate was not in fullscreen mode when proctoring started",
    });
  }
}

/** Remove all browser event listeners. */
export function detach(): void {
  if (_handleVisibility) document.removeEventListener("visibilitychange", _handleVisibility);
  if (_handleFullscreen) {
    fullscreenEvents.forEach((ev) => {
      document.removeEventListener(ev, _handleFullscreen!);
    });
  }
  if (_handleCopyPaste) {
    document.removeEventListener("copy", _handleCopyPaste);
    document.removeEventListener("paste", _handleCopyPaste);
    document.removeEventListener("cut", _handleCopyPaste);
  }
  if (_handleContextMenu) {
    document.removeEventListener("contextmenu", _handleContextMenu);
  }

  _handleVisibility = null;
  _handleFullscreen = null;
  _handleCopyPaste = null;
  _handleContextMenu = null;
  _state.isAttached = false;
  log("Detached");
}

/** Get the current guard state. */
export function getState(): Readonly<BrowserGuardState> {
  return { ..._state, isFullscreen: !!getFullscreenElement() };
}

/** Reset tab switch counter (e.g., on session start). */
export function resetCounters(): void {
  _state.tabSwitchCount = 0;
}

/** Request fullscreen on the document element. */
export function requestFullscreen(): void {
  const el = document.documentElement as any;
  const requestMethod =
    el.requestFullscreen ||
    el.webkitRequestFullscreen ||
    el.mozRequestFullScreen ||
    el.msRequestFullscreen;

  if (requestMethod) {
    requestMethod.call(el).catch(() => {});
  }
}
