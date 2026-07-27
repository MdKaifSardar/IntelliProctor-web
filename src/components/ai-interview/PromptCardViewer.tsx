"use client";

import React from "react";
import { PromptCard } from "@/lib/models/ai-interview";
import { HiOutlineLightBulb, HiOutlineCode, HiOutlinePhotograph, HiOutlineCube } from "react-icons/hi";

interface PromptCardViewerProps {
  card?: PromptCard;
}

export const PromptCardViewer: React.FC<PromptCardViewerProps> = ({ card }) => {
  if (!card) return null;

  const renderIcon = () => {
    switch (card.card_type) {
      case "CODE_SNIPPET":
        return <HiOutlineCode className="w-4 h-4 text-amber-400" />;
      case "DIAGRAM":
        return <HiOutlinePhotograph className="w-4 h-4 text-cyan-400" />;
      case "ARCHITECTURE":
        return <HiOutlineCube className="w-4 h-4 text-purple-400" />;
      default:
        return <HiOutlineLightBulb className="w-4 h-4 text-indigo-400" />;
    }
  };

  return (
    <div className="flex flex-col bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl p-5 shadow-lg">
      {/* Card Header Badge */}
      <div className="flex items-center gap-2 mb-3 pb-3 border-b border-[var(--color-border)]">
        <div className="p-1.5 rounded-lg bg-[var(--color-bg-tertiary)] border border-[var(--color-border)]">
          {renderIcon()}
        </div>
        <div>
          <span className="text-[10px] uppercase font-bold tracking-widest text-[var(--color-text-secondary)]">
            Reference Card • {card.card_type}
          </span>
          <h4 className="text-sm font-bold text-[var(--color-text)]">{card.title}</h4>
        </div>
      </div>

      {/* Optional Diagram Image */}
      {card.image_url && (
        <div className="mb-4 rounded-xl overflow-hidden border border-[var(--color-border)] bg-black/40">
          <img
            src={card.image_url}
            alt={card.title}
            className="w-full max-h-48 object-contain"
          />
        </div>
      )}

      {/* Card Content Text / Code */}
      {card.card_type === "CODE_SNIPPET" ? (
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(card.content)}`}
          download="code_snippet.txt"
          className="text-blue-400 underline text-sm"
          target="_blank"
          rel="noopener noreferrer"
        >
          View Code Snippet
        </a>
      ) : (
        <div className="text-xs text-[var(--color-text)] leading-relaxed bg-[var(--color-bg-tertiary)] p-4 rounded-2xl border border-[var(--color-border)] font-mono whitespace-pre-wrap overflow-x-auto">
          {card.content}
        </div>
      )}
    </div>
  );
};
