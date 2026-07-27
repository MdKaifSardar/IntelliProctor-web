"use client";

import React, { useEffect, useRef } from "react";
import { AIInterviewTurn } from "@/lib/models/ai-interview";
import { HiOutlineUser, HiOutlineSparkles } from "react-icons/hi";

interface SubtitleReelProps {
  turns: AIInterviewTurn[];
  interimTranscript?: string;
}

export const SubtitleReel: React.FC<SubtitleReelProps> = ({
  turns,
  interimTranscript,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [turns, interimTranscript]);

  return (
    <div
      ref={containerRef}
      className="flex flex-col gap-4 p-5 h-72 overflow-y-auto bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl shadow-inner scrollbar-thin scrollbar-thumb-gray-700"
    >
      {turns.length === 0 && !interimTranscript && (
        <div className="flex flex-col items-center justify-center h-full text-center text-xs opacity-50 text-[var(--color-text-secondary)]">
          <HiOutlineSparkles className="w-6 h-6 mb-2 text-indigo-400 animate-bounce" />
          <span>Interview conversation log will stream here in real time...</span>
        </div>
      )}

      {turns.map((turn) => {
        const isAI = turn.speaker === "AI";
        return (
          <div
            key={turn.id}
            className={`flex items-start gap-3 ${
              isAI ? "justify-start" : "justify-end flex-row-reverse"
            }`}
          >
            {/* Avatar Icon */}
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 shadow-sm ${
                isAI
                  ? "bg-gradient-to-tr from-indigo-600 to-purple-600 text-white"
                  : "bg-gradient-to-tr from-emerald-500 to-teal-600 text-white"
              }`}
            >
              {isAI ? <HiOutlineSparkles className="w-3.5 h-3.5" /> : <HiOutlineUser className="w-3.5 h-3.5" />}
            </div>

            {/* Speech Bubble */}
            <div
              className={`max-w-[80%] px-4 py-2.5 rounded-2xl text-xs font-medium leading-relaxed shadow-sm ${
                isAI
                  ? "bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-tl-none"
                  : "bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 rounded-tr-none"
              }`}
            >
              <div className="flex items-center justify-between gap-4 mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider opacity-60">
                  {isAI ? "AI Interviewer" : "Candidate"}
                </span>
                {turn.interrupted && (
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400">
                    Interrupted
                  </span>
                )}
              </div>
              <p>{turn.text}</p>
            </div>
          </div>
        );
      })}

      {/* Live Interim Transcript Bubble */}
      {interimTranscript && (
        <div className="flex items-start gap-3 justify-end flex-row-reverse animate-pulse">
          <div className="w-7 h-7 rounded-full bg-emerald-500/30 text-emerald-400 flex items-center justify-center text-xs shrink-0">
            <HiOutlineUser className="w-3.5 h-3.5" />
          </div>
          <div className="max-w-[80%] px-4 py-2.5 rounded-2xl rounded-tr-none bg-emerald-500/5 border border-emerald-500/30 text-emerald-200 text-xs italic">
            <span className="text-[10px] font-bold uppercase tracking-wider block opacity-50 mb-0.5">
              Speaking live...
            </span>
            <p>{interimTranscript}</p>
          </div>
        </div>
      )}
    </div>
  );
};
