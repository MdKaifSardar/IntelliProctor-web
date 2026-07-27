"use client";

import React from "react";

interface WaveformVisualizerProps {
  state: "IDLE" | "AI_SPEAKING" | "CANDIDATE_LISTENING" | "CANDIDATE_SPEAKING" | "PROCESSING";
}

export const WaveformVisualizer: React.FC<WaveformVisualizerProps> = ({ state }) => {
  const isAISpeaking = state === "AI_SPEAKING";
  const isCandidateSpeaking = state === "CANDIDATE_SPEAKING";
  const isProcessing = state === "PROCESSING";

  const getStatusText = () => {
    switch (state) {
      case "AI_SPEAKING":
        return "AI Recruiter is Speaking...";
      case "CANDIDATE_SPEAKING":
        return "Listening to your response...";
      case "CANDIDATE_LISTENING":
        return "Your turn — start speaking anytime";
      case "PROCESSING":
        return "AI is analyzing your answer...";
      default:
        return "Connecting...";
    }
  };

  const getThemeColor = () => {
    if (isAISpeaking) return "from-indigo-500 via-purple-500 to-pink-500 shadow-indigo-500/50";
    if (isCandidateSpeaking) return "from-emerald-400 via-teal-500 to-cyan-500 shadow-emerald-500/50";
    if (isProcessing) return "from-amber-400 via-orange-500 to-yellow-500 shadow-amber-500/50";
    return "from-slate-500 to-gray-600 shadow-slate-500/20";
  };

  return (
    <div className="flex flex-col items-center justify-center p-8 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl shadow-xl transition-all duration-300">
      {/* Glowing Orb / Animated Bars Container */}
      <div className="relative flex items-center justify-center w-36 h-36 mb-6">
        {/* Pulsing Backglow ring */}
        <div
          className={`absolute inset-0 rounded-full bg-gradient-to-r ${getThemeColor()} opacity-25 blur-2xl transition-all duration-700 ${
            isAISpeaking || isCandidateSpeaking ? "animate-ping opacity-40 scale-110" : ""
          }`}
        />

        {/* Outer Circular Ring */}
        <div
          className={`relative z-10 w-28 h-28 rounded-full bg-gradient-to-tr ${getThemeColor()} p-1 flex items-center justify-center shadow-lg transition-transform duration-500 ${
            isAISpeaking || isCandidateSpeaking ? "scale-105" : "scale-100"
          }`}
        >
          <div className="w-full h-full bg-[var(--color-bg-primary)] rounded-full flex items-center justify-center gap-1.5 p-3">
            {/* Audio Equalizer Bars */}
            {[40, 75, 55, 90, 60, 80, 45].map((height, idx) => (
              <span
                key={idx}
                className={`w-1.5 bg-gradient-to-t ${getThemeColor()} rounded-full transition-all duration-300 ${
                  isAISpeaking || isCandidateSpeaking
                    ? "animate-pulse"
                    : "h-3 opacity-40"
                }`}
                style={{
                  height: isAISpeaking || isCandidateSpeaking ? `${height}%` : "12px",
                  animationDelay: `${idx * 0.12}s`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Spoken Status Indicator Badge */}
      <div className="flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] shadow-sm">
        <span
          className={`w-2.5 h-2.5 rounded-full ${
            isAISpeaking
              ? "bg-indigo-500 animate-pulse"
              : isCandidateSpeaking
              ? "bg-emerald-500 animate-pulse"
              : isProcessing
              ? "bg-amber-500 animate-spin"
              : "bg-gray-400"
          }`}
        />
        <span className="text-xs font-semibold tracking-wide text-[var(--color-text-secondary)] uppercase">
          {getStatusText()}
        </span>
      </div>
    </div>
  );
};
