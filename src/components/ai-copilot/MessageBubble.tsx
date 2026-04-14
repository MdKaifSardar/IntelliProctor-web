"use client";

import { HiOutlineCheckCircle, HiOutlineDocumentText, HiOutlineCode, HiOutlineCheck } from "react-icons/hi";
import { QuestionType, QuestionDifficulty } from "@/lib/actions/question/actions";

interface MessageBubbleProps {
  role: "user" | "model";
  content: string;
  parsed?: {
    message: string;
    intent: "SYLLABUS" | "QUESTIONS" | "CHAT";
    syllabus?: { topic: string; description: string }[];
    questions?: any[];
  };
  onSelectQuestion?: (question: any, isSelected: boolean) => void;
  selectedQuestionTexts?: Set<string>;
}

export default function MessageBubble({ 
  role, 
  content, 
  parsed, 
  onSelectQuestion,
  selectedQuestionTexts 
}: MessageBubbleProps) {
  const isUser = role === "user";

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"} mb-4 animate-in fade-in slide-in-from-bottom-2 duration-300`}>
      <div className={`max-w-[85%] rounded-2xl p-4 ${
        isUser 
          ? "bg-[var(--color-primary)] text-white rounded-tr-none" 
          : "bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] rounded-tl-none shadow-sm"
      }`}>
        <p className="text-sm whitespace-pre-wrap">{parsed?.message || content}</p>

        {!isUser && parsed && (
          <div className="mt-4 space-y-3">
            {/* Syllabus Rendering */}
            {parsed.intent === "SYLLABUS" && parsed.syllabus && (
              <div className="flex flex-wrap gap-2">
                {parsed.syllabus.map((topic, i) => (
                  <div key={i} className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] p-2 rounded-lg text-xs">
                    <span className="font-bold block">{topic.topic}</span>
                    <span className="text-[var(--color-text-secondary)]">{topic.description}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Questions Rendering */}
            {parsed.intent === "QUESTIONS" && parsed.questions && (
              <div className="space-y-2">
                {parsed.questions.map((q, i) => {
                  const isSelected = selectedQuestionTexts?.has(q.text) ?? false;
                  return (
                    <div 
                      key={i} 
                      className={`group border rounded-xl p-3 transition cursor-pointer flex gap-3 ${
                        isSelected 
                          ? "bg-[var(--color-primary)]/5 border-[var(--color-primary)]/30" 
                          : "bg-[var(--color-bg-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]/50"
                      }`}
                      onClick={() => onSelectQuestion?.(q, !isSelected)}
                    >
                      <div className={`shrink-0 w-5 h-5 rounded border flex items-center justify-center transition ${
                        isSelected 
                          ? "bg-[var(--color-primary)] border-[var(--color-primary)] text-white" 
                          : "bg-[var(--color-bg)] border-[var(--color-border)] text-transparent group-hover:border-[var(--color-primary)]"
                      }`}>
                        <HiOutlineCheck className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="px-1.5 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[8px] font-black uppercase text-[var(--color-text-secondary)]">
                            {q.type}
                          </span>
                          <span className="text-[8px] text-[var(--color-text-secondary)] font-bold uppercase">
                            {q.groupName}
                          </span>
                        </div>
                        <p className="text-xs font-medium line-clamp-2">{q.text}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
