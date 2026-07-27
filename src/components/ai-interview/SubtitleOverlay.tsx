"use client";

import React, { useEffect, useRef } from "react";
import { AIInterviewTurn } from "@/lib/models/ai-interview";
import { HiOutlineUser, HiOutlineSparkles } from "react-icons/hi";

interface SubtitleOverlayProps {
  turns: AIInterviewTurn[];
  interimTranscript?: string;
}

/**
 * YouTube‑style subtitle overlay.
 * Displays the latest AI turn text or the interim transcript while the AI is speaking.
 * Hidden when there is no AI text (i.e., no active turn and no interim transcript).
 */
export const SubtitleOverlay: React.FC<SubtitleOverlayProps> = ({
  turns,
  interimTranscript,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  // Scroll to bottom when new subtitles appear (optional, keeps overlay visible)
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [turns, interimTranscript]);

  // Determine the text to display:
  //   1. If there is an interim transcript (AI is currently speaking) show it.
  //   2. Otherwise, show the most recent AI turn (speaker === "AI").
  //   3. If neither exists, render nothing.
  const latestAIturn = turns
    .filter((t) => t.speaker === "AI")
    .slice(-1)[0];

  const displayText = interimTranscript?.trim()
    ? interimTranscript.trim()
    : latestAIturn?.text?.trim() ?? "";

  if (!displayText) {
    return null; // No subtitle when AI is silent.
  }

  return (
    <div
      ref={containerRef}
      className="fixed inset-x-0 bottom-4 mx-auto max-w-3xl bg-black/60 text-white rounded-md px-3 py-2 text-sm shadow-lg backdrop-blur-sm"
    >
      <p className="whitespace-pre-wrap break-words" aria-live="polite">
        {displayText}
      </p>
    </div>
  );
};
