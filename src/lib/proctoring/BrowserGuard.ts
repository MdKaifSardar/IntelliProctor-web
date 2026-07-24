/**
 * BrowserGuard — Browser Event Monitor
 *
 * Pure TypeScript module with zero React dependency.
 * Monitors tab switches, fullscreen state, and copy/paste attempts.
 */

export interface BrowserViolation {
  type: "TAB_SWITCH" | "FULLSCREEN_EXIT" | "COPY_PASTE" | "MOUSE_LEAVE";
  timestamp: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  detail: string;
}

function log(...args: unknown[]) {
  console.log("[BrowserGuard]", ...args);
}

export interface BrowserGuardConfig {
  tabSwitchTolerance: number;
  enableFullscreenGuard?: boolean;
  enableTabSwitchGuard?: boolean;
  enableCopyPasteGuard?: boolean;
  enableMouseLeaveGuard?: boolean;
  enableContextMenuGuard?: boolean;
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
let _handleBlur: (() => void) | null = null;
let _handleMouseLeave: (() => void) | null = null;
let _handleMouseEnter: (() => void) | null = null;
let _handleFullscreen: (() => void) | null = null;
let _handleCopyPaste: ((e: Event) => void) | null = null;
let _handleContextMenu: ((e: Event) => void) | null = null;
let _lastSwitchTime = 0;
let _isCursorOutside = false;
let _startupFocusTimeout: ReturnType<typeof setTimeout> | null = null;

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
 * Attach browser event listeners conditionally based on configuration flags.
 * Safe to call multiple times — detaches first if already attached.
 */
export function attach(config: BrowserGuardConfig): void {
  if (_state.isAttached) detach();

  _config = config;
  _state.isFullscreen = !!getFullscreenElement();
  log(`Attached (tolerance: ${config.tabSwitchTolerance})`);

  const triggerTabSwitch = (detail: string) => {
    const now = Date.now();
    if (now - _lastSwitchTime < 1000) return; // Debounce rapid focus events
    _lastSwitchTime = now;

    _state.tabSwitchCount++;
    log(`Violation: TAB_SWITCH count=${_state.tabSwitchCount}`, detail);

    _config?.onViolation({
      type: "TAB_SWITCH",
      timestamp: new Date().toISOString(),
      severity: _state.tabSwitchCount >= config.tabSwitchTolerance ? "HIGH" : "MEDIUM",
      detail,
    });
  };

  const isTabSwitchEnabled = config.enableTabSwitchGuard !== false;
  const isFullscreenEnabled = config.enableFullscreenGuard !== false;
  const isCopyPasteEnabled = config.enableCopyPasteGuard !== false;
  const isMouseLeaveEnabled = config.enableMouseLeaveGuard !== false;
  const isContextMenuEnabled = config.enableContextMenuGuard !== false;

  if (isTabSwitchEnabled) {
    _handleVisibility = () => {
      if (document.hidden) {
        log("visibilitychange: document is hidden");
        triggerTabSwitch(`Tab switch detected (page hidden, tolerance: ${config.tabSwitchTolerance})`);
      }
    };

    _handleBlur = () => {
      log("window blur event fired");
      if (!_isCursorOutside) {
        triggerTabSwitch(`Window focus lost (possible click on another monitor or application, tolerance: ${config.tabSwitchTolerance})`);
      } else {
        log("window blur event ignored because cursor is already outside page boundaries");
      }
    };

    document.addEventListener("visibilitychange", _handleVisibility);
    window.addEventListener("blur", _handleBlur);
  }

  if (isMouseLeaveEnabled) {
    _handleMouseLeave = () => {
      log("mouseleave event fired");
      _isCursorOutside = true;
      if (isTabSwitchEnabled) {
        triggerTabSwitch("Mouse cursor left the exam window boundaries (possible second monitor interaction)");
      }
      _config?.onViolation({
        type: "MOUSE_LEAVE",
        timestamp: new Date().toISOString(),
        severity: "LOW",
        detail: "Mouse cursor left the exam window boundaries",
      });
    };

    _handleMouseEnter = () => {
      log("mouseenter event fired");
      _isCursorOutside = false;
    };

    document.addEventListener("mouseleave", _handleMouseLeave);
    document.addEventListener("mouseenter", _handleMouseEnter);
  }

  if (isFullscreenEnabled) {
    _handleFullscreen = () => {
      const isFs = !!getFullscreenElement();
      const wasFs = _state.isFullscreen;
      _state.isFullscreen = isFs;

      if (wasFs && !isFs) {
        log("Violation: FULLSCREEN_EXIT");
        _config?.onViolation({
          type: "FULLSCREEN_EXIT",
          timestamp: new Date().toISOString(),
          severity: "HIGH",
          detail: "Candidate exited fullscreen mode during examination",
        });
      }
    };

    fullscreenEvents.forEach((ev) => {
      document.addEventListener(ev, _handleFullscreen!);
    });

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

  if (isCopyPasteEnabled) {
    _handleCopyPaste = (e: Event) => {
      const target = e.target as HTMLElement;
      if (isTargetingEditor(target)) return;
      
      // Silently block copying, pasting, and cutting outside the code editor
      e.preventDefault();
    };

    document.addEventListener("copy", _handleCopyPaste);
    document.addEventListener("paste", _handleCopyPaste);
    document.addEventListener("cut", _handleCopyPaste);
  }

  if (isContextMenuEnabled) {
    _handleContextMenu = (e: Event) => {
      // Silently block right-clicks (context menu) globally
      e.preventDefault();
    };

    document.addEventListener("contextmenu", _handleContextMenu);
  }

  _state.isAttached = true;
  _isCursorOutside = false;

  if (isTabSwitchEnabled) {
    _startupFocusTimeout = setTimeout(() => {
      if (document.hidden || !document.hasFocus()) {
        triggerTabSwitch("Candidate window was out of focus when proctoring started");
      }
    }, 1000);
  }
}

/** Remove all browser event listeners. */
export function detach(): void {
  if (_startupFocusTimeout) {
    clearTimeout(_startupFocusTimeout);
    _startupFocusTimeout = null;
  }
  if (_handleVisibility) document.removeEventListener("visibilitychange", _handleVisibility);
  if (_handleBlur) window.removeEventListener("blur", _handleBlur);
  if (_handleMouseLeave) document.removeEventListener("mouseleave", _handleMouseLeave);
  if (_handleMouseEnter) document.removeEventListener("mouseenter", _handleMouseEnter);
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
  _handleBlur = null;
  _handleMouseLeave = null;
  _handleMouseEnter = null;
  _handleFullscreen = null;
  _handleCopyPaste = null;
  _handleContextMenu = null;
  _state.isAttached = false;
  _isCursorOutside = false;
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
