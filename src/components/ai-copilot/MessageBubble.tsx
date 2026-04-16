import { HiOutlineCheckCircle, HiOutlineDocumentText, HiOutlineCode, HiOutlineCheck, HiOutlineDatabase } from "react-icons/hi";
import { QuestionType, QuestionDifficulty } from "@/lib/actions/question/actions";
import { getQuestionSignature } from "@/lib/ai/utils/normalization";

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
  existingSignatures?: Set<string>;
}

export default function MessageBubble({ 
  role, 
  content, 
  parsed, 
  onSelectQuestion,
  selectedQuestionTexts,
  existingSignatures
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
                  const signature = getQuestionSignature(q.text);
                  const isInBank = existingSignatures?.has(signature);
                  const isSelected = selectedQuestionTexts?.has(q.text) ?? false;

                  return (
                    <div 
                      key={i} 
                      className={`group border rounded-xl p-3 transition flex flex-col gap-2 ${
                        isInBank 
                          ? "bg-emerald-500/5 border-emerald-500/20 opacity-90 grayscale-[0.3]"
                          : isSelected 
                            ? "bg-[var(--color-primary)]/5 border-[var(--color-primary)]/30 cursor-pointer" 
                            : "bg-[var(--color-bg-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]/50 cursor-pointer"
                      }`}
                      onClick={() => !isInBank && onSelectQuestion?.(q, !isSelected)}
                    >
                      <div className="flex gap-3">
                        <div className={`shrink-0 w-5 h-5 rounded border flex items-center justify-center transition ${
                          isInBank
                            ? "bg-emerald-500 border-emerald-500 text-white"
                            : isSelected 
                              ? "bg-[var(--color-primary)] border-[var(--color-primary)] text-white" 
                              : "bg-[var(--color-bg)] border-[var(--color-border)] text-transparent group-hover:border-[var(--color-primary)]"
                        }`}>
                          {isInBank ? <HiOutlineDatabase className="w-3.5 h-3.5" /> : <HiOutlineCheck className="w-3.5 h-3.5" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="px-1.5 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[8px] font-black uppercase text-[var(--color-text-secondary)]">
                              {q.type}
                            </span>
                            <span className="text-[8px] text-[var(--color-text-secondary)] font-bold uppercase truncate max-w-[100px]">
                              {q.groupName}
                            </span>
                            {isInBank && (
                                <span className="text-[8px] font-black uppercase text-emerald-600 animate-in fade-in zoom-in-95">In Bank</span>
                            )}
                          </div>
                          <p className="text-xs font-semibold">{q.text}</p>
                        </div>
                      </div>

                      {/* Options Rendering for Review */}
                      {(q.type === "MCQ" || q.type === "MULTI_SELECT") && q.options && (
                        <div className="ml-8 mt-1 space-y-1">
                            {q.options.map((opt: string, idx: number) => {
                                const isCorrect = q.correctAnswers?.includes(opt);
                                return (
                                    <div key={idx} className="flex items-center gap-2">
                                        <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ${isCorrect ? 'bg-emerald-500 text-white' : 'border border-[var(--color-border)]'}`}>
                                            {isCorrect && <HiOutlineCheck className="w-2 h-2 stroke-[3]" />}
                                        </div>
                                        <span className={`text-[10px] ${isCorrect ? 'text-emerald-600 font-bold' : 'text-[var(--color-text-secondary)]'}`}>{opt}</span>
                                    </div>
                                );
                            })}
                        </div>
                      )}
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
