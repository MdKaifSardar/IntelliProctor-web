import React, { memo, useState } from 'react';
import { HiOutlineCheckCircle, HiOutlineDocumentText, HiOutlineCode, HiOutlineCheck, HiOutlineDatabase, HiChevronDown, HiChevronUp, HiOutlineBeaker, HiOutlineTag } from "react-icons/hi";
import { QuestionType, QuestionDifficulty } from "@/lib/models/question";
import { getQuestionSignature } from "@/lib/ai/utils/normalization";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import CodeDetailView from '../ui/CodeDetailView';

interface MessageBubbleProps {
  messageId: string;
  role: "user" | "model";
  content: string;
  references?: { type: "GROUP" | "QUESTION"; id: string; label: string }[];
  parsed?: {
    message: string;
    intent: "SYLLABUS" | "QUESTIONS" | "CHAT";
    syllabus?: { topic: string; description: string }[];
    questions?: any[];
  };
  onSelectQuestion?: (question: any, isSelected: boolean) => void;
  selectedQuestionTexts?: Set<string>;
  existingSignatures?: Set<string>;
  isTagged?: boolean;
  onToggleTag?: (id: string) => void;
}

const MessageBubble = memo(function MessageBubble({ 
  messageId,
  role, 
  content, 
  parsed, 
  onSelectQuestion,
  selectedQuestionTexts,
  existingSignatures,
  references,
  isTagged,
  onToggleTag
}: MessageBubbleProps) {
  const isUser = role === "user";
  const [expandedCodeId, setExpandedCodeId] = useState<string | null>(null);

  const toggleCodeExpansion = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setExpandedCodeId(expandedCodeId === id ? null : id);
  };

  return (
    <div className={`flex group/msg-bubble ${isUser ? "justify-end" : "justify-start"} mb-4 animate-in fade-in slide-in-from-bottom-2 duration-300 relative`}>
      <div className={`max-w-full sm:max-w-[85%] rounded-2xl p-4 transition-all duration-300 ${
        isUser 
          ? "bg-[var(--color-primary)] text-white rounded-tr-none" 
          : "bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] rounded-tl-none shadow-sm"
      } ${isTagged ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-gray-900 shadow-lg" : ""}`}>
        
        {/* Tagging Action */}
        <button 
          onClick={() => onToggleTag?.(messageId)}
          className={`absolute top-2 ${isUser ? "-left-8" : "-right-8"} p-1.5 rounded-full transition-all duration-300 opacity-0 group-hover/msg-bubble:opacity-100 cursor-pointer ${
            isTagged ? "opacity-100 bg-indigo-500 text-white scale-110 shadow-md" : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-indigo-500"
          }`}
          title={isTagged ? "Unreference this message" : "Reference this message in next prompt"}
        >
          <HiOutlineTag className={`w-4 h-4 ${isTagged ? "fill-current" : ""}`} />
        </button>

        <div className="text-sm text-[var(--color-text)]">
          {isUser && references && references.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-3 border-b border-white/10 pb-3">
               {references.map((r, i) => (
                 <div key={i} className="px-2 py-0.5 rounded-md bg-white/20 flex items-center gap-1.5 text-[10px] font-bold text-white/90 shadow-sm border border-white/5">
                   {r.type === "GROUP" ? <HiOutlineDatabase className="w-3 h-3 opacity-80" /> : <HiOutlineCode className="w-3 h-3 opacity-80" />}
                   {r.label}
                 </div>
               ))}
            </div>
          )}
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              p: ({ node, ...props }) => <div className="mb-3 last:mb-0 leading-relaxed" {...props} />,
              strong: ({ node, ...props }) => <strong className="font-bold text-indigo-400" {...props} />,
              ul: ({ node, ...props }) => <ul className="list-disc pl-5 mb-3 space-y-1" {...props} />,
              ol: ({ node, ...props }) => <ol className="list-decimal pl-5 mb-3 space-y-1" {...props} />,
              li: ({ node, ...props }) => <li className="pl-1" {...props} />,
              h1: ({ node, ...props }) => <h1 className="text-lg font-bold mt-4 mb-2" {...props} />,
              h2: ({ node, ...props }) => <h2 className="text-md font-bold mt-3 mb-2 text-indigo-300" {...props} />,
              h3: ({ node, ...props }) => <h3 className="text-sm font-bold mt-2 mb-1" {...props} />,
              a: ({ node, ...props }) => <a className="text-indigo-400 underline hover:text-indigo-300 transition-colors" target="_blank" rel="noopener noreferrer" {...props} />,
              code({ node, inline, className, children, ...props }: any) {
                const match = /language-(\w+)/.exec(className || '');
                return !inline ? (
                  <div className="rounded-xl overflow-hidden my-3 border border-[var(--color-border)] shadow-sm">
                    <SyntaxHighlighter
                      style={vscDarkPlus}
                      language={match ? match[1] : 'text'}
                      PreTag="div"
                      customStyle={{ margin: 0, padding: '1rem', background: 'var(--color-bg-secondary)', fontSize: '12px' }}
                      {...props}
                    >
                      {String(children).replace(/\n$/, '')}
                    </SyntaxHighlighter>
                  </div>
                ) : (
                  <code className="bg-[var(--color-bg-tertiary)] text-[var(--color-text)] px-1.5 py-0.5 rounded-md text-xs font-mono border border-[var(--color-border)] shadow-sm" {...props}>
                    {children}
                  </code>
                );
              }
            }}
          >
            {parsed?.message || content || ''}
          </ReactMarkdown>
        </div>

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
                  const isExpanded = expandedCodeId === `q-${i}`;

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
                              <span className="px-1.5 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[8px] font-bold uppercase text-[var(--color-text-secondary)]">
                                {q.type}
                              </span>
                              <span className="text-[8px] text-[var(--color-text-secondary)] font-bold uppercase truncate max-w-[100px]">
                                {q.groupName}
                              </span>
                              {isInBank && (
                                  <span className="text-[8px] font-bold uppercase text-emerald-600 animate-in fade-in zoom-in-95">In Bank</span>
                              )}
                            </div>
                          <div className="text-xs font-semibold leading-relaxed pointer-events-none">
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={{
                                p: ({ node, ...props }) => <p className="mb-0" {...props} />,
                                code({ node, inline, className, children, ...props }: any) {
                                  const match = /language-(\w+)/.exec(className || '');
                                  return !inline ? (
                                    <div className="rounded-lg overflow-hidden my-2 border border-[var(--color-border)] shadow-sm">
                                      <SyntaxHighlighter
                                        style={vscDarkPlus}
                                        language={match ? match[1] : 'text'}
                                        PreTag="div"
                                        customStyle={{ margin: 0, padding: '0.75rem', background: 'var(--color-bg-secondary)', fontSize: '10px', maxWidth: '100%', overflowX: 'auto' }}
                                        {...props}
                                      >
                                        {String(children).replace(/\n$/, '')}
                                      </SyntaxHighlighter>
                                    </div>
                                  ) : (
                                    <code className="bg-[var(--color-bg-tertiary)] text-[var(--color-text)] px-1 py-0.5 rounded text-[10px] font-mono border border-[var(--color-border)]" {...props}>
                                      {children}
                                    </code>
                                  );
                                }
                              }}
                            >
                              {q.text}
                            </ReactMarkdown>
                          </div>
                        </div>
                      </div>

                      {/* Options Rendering for MCQ/Multi */}
                      {(q.type === "MCQ" || q.type === "MULTI_SELECT") && q.options && (
                        <div className="ml-8 mt-1 space-y-1">
                            {q.options.map((opt: string, idx: number) => {
                                const isCorrect = q.correctAnswers?.includes(opt);
                                return (
                                    <div key={idx} className="flex items-center gap-2">
                                        <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ${isCorrect ? 'bg-emerald-500 text-white' : 'border border-[var(--color-border)]'}`}>
                                            {isCorrect && <HiOutlineCheck className="w-2 h-2 stroke-[3]" />}
                                        </div>
                                        <div className={`text-[10px] prose prose-invert max-w-none flex-1 min-w-0 -mt-0.5 ${isCorrect ? 'text-emerald-600 font-bold' : 'text-[var(--color-text-secondary)]'} [&_p]:text-[10px] [&_p]:m-0`}>
                                            <ReactMarkdown 
                                                remarkPlugins={[remarkGfm]}
                                                components={{
                                                    p: ({ node, ...props }) => <div className="mb-0" {...props} />,
                                                    code({node, inline, className, children, ref, ...props}: any) {
                                                        const match = /language-(\w+)/.exec(className || '');
                                                        return !inline && match ? (
                                                            <SyntaxHighlighter
                                                                style={vscDarkPlus as any}
                                                                language={match[1]}
                                                                PreTag="div"
                                                                className="rounded-lg shadow-sm my-1"
                                                                customStyle={{ fontSize: '10px', maxWidth: '100%', overflowX: 'auto' }}
                                                                {...props}
                                                              >
                                                                {String(children).replace(/\n$/, '')}
                                                              </SyntaxHighlighter>
                                                        ) : (
                                                            <code className="bg-emerald-500/10 px-1 py-0.5 rounded text-emerald-600 font-mono text-[9px]" {...props}>
                                                                {children}
                                                            </code>
                                                        )
                                                    }
                                                }}
                                            >
                                                {opt}
                                            </ReactMarkdown>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                      )}



                      {/* Coding Details Accordion */}
                      {q.type === "CODE" && (
                        <div className="ml-8 mt-1">
                          <button
                            onClick={(e) => toggleCodeExpansion(e, `q-${i}`)}
                            className="flex items-center gap-2 px-2 py-1 rounded-md bg-[var(--color-bg)] border border-[var(--color-border)] text-[9px] font-bold uppercase text-[var(--color-primary)] hover:bg-[var(--color-bg-tertiary)] transition-all"
                          >
                            <HiOutlineBeaker className="w-3 h-3" />
                            {isExpanded ? "Hide Technical Specs" : "Show Technical Specs"}
                            {isExpanded ? <HiChevronUp className="w-3 h-3" /> : <HiChevronDown className="w-3 h-3" />}
                          </button>
                          
                          {isExpanded && (
                            <div onClick={(e) => e.stopPropagation()}>
                              <CodeDetailView 
                                languages={q.languages}
                                starterCodes={q.starterCodes}
                                solutions={q.solutions}
                                publicTestCases={q.publicTestCases}
                                hiddenTestCases={q.hiddenTestCases}
                                signatures={q.signatures}
                                constraints={q.constraints}
                                size="sm"
                              />
                            </div>
                          )}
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
});

export default MessageBubble;
