import {
  HiOutlineExclamationCircle,
  HiOutlineEye,
  HiOutlineVolumeUp,
  HiOutlineDeviceMobile,
  HiOutlineDesktopComputer,
  HiOutlineVideoCamera,
} from "react-icons/hi";

interface RiskEvent {
  type: string;
  timestamp: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  detail: string;
  confidence?: number;
}

interface RiskTimelineProps {
  events: RiskEvent[];
}

const typeIcons: Record<string, typeof HiOutlineExclamationCircle> = {
  FORBIDDEN_OBJECT: HiOutlineDeviceMobile,
  MULTIPLE_FACES: HiOutlineEye,
  FACE_ABSENT: HiOutlineVideoCamera,
  TAB_SWITCH: HiOutlineDesktopComputer,
  NOISE_DETECTED: HiOutlineVolumeUp,
};

const severityColors: Record<
  string,
  { dot: string; bg: string; text: string }
> = {
  LOW: { dot: "bg-green-500", bg: "bg-green-500/10", text: "text-green-500" },
  MEDIUM: {
    dot: "bg-yellow-500",
    bg: "bg-yellow-500/10",
    text: "text-yellow-500",
  },
  HIGH: {
    dot: "bg-orange-500",
    bg: "bg-orange-500/10",
    text: "text-orange-500",
  },
  CRITICAL: { dot: "bg-red-500", bg: "bg-red-500/10", text: "text-red-500" },
};

export function RiskTimeline({ events }: RiskTimelineProps) {
  if (events.length === 0) {
    return (
      <div className="text-center py-10">
        <HiOutlineExclamationCircle className="w-10 h-10 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-40" />
        <p className="text-[var(--color-text-secondary)]">
          No risk events recorded
        </p>
      </div>
    );
  }

  return (
    <div className="relative">
      {/* Vertical line */}
      <div className="absolute left-5 top-0 bottom-0 w-px bg-[var(--color-border)]" />

      <div className="space-y-4">
        {events.map((event, idx) => {
          const Icon = typeIcons[event.type] ?? HiOutlineExclamationCircle;
          const sev = severityColors[event.severity] ?? severityColors.LOW;

          return (
            <div key={idx} className="relative pl-12">
              {/* Dot on line */}
              <div
                className={`absolute left-[14px] top-3 w-3 h-3 rounded-full ${sev.dot} ring-2 ring-[var(--color-bg)]`}
              />

              <div
                className={`${sev.bg} rounded-xl p-4 border border-[var(--color-border)]`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Icon className={`w-4 h-4 ${sev.text}`} />
                    <span className={`text-sm font-semibold ${sev.text}`}>
                      {event.type.replace(/_/g, " ")}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${sev.bg} ${sev.text}`}
                    >
                      {event.severity}
                    </span>
                  </div>
                  {event.timestamp && (
                    <span className="text-xs text-[var(--color-text-secondary)]">
                      {new Date(event.timestamp).toLocaleTimeString()}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[var(--color-text)]">
                  {event.detail}
                </p>
                {event.confidence !== undefined && (
                  <p className="text-xs text-[var(--color-text-secondary)] mt-1">
                    Confidence: {(event.confidence * 100).toFixed(0)}%
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
