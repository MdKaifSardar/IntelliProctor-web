import React, { useState } from 'react';
import { HiOutlineDatabase, HiOutlineCheck, HiOutlineBeaker, HiChevronDown, HiChevronUp } from "react-icons/hi";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import CodeDetailView from '../../ui/CodeDetailView';

interface QuestionCardProps {
  question: any;
  index: number;
  isInBank?: boolean;
  isSelected?: boolean;
  onSelect?: (isSelected: boolean) => void;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({ 
  question: q, 
  index: i, 
  isInBank, 
  isSelected, 
  onSelect 
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const toggleCodeExpansion = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExpanded(!isExpanded);
  };

  return (
    <div 
      className={`group border rounded-xl p-3 transition flex flex-col gap-2 ${
        isInBank 
          ? "bg-emerald-500/5 border-emerald-500/20 opacity-90 grayscale-[0.3]"
          : isSelected 
            ? "bg-[var(--color-primary)]/5 border-[var(--color-primary)]/30 cursor-pointer" 
            : "bg-[var(--color-bg-secondary)] border-[var(--color-border)] hover:border-[var(--color-primary)]/50 cursor-pointer"
      }`}
      onClick={() => !isInBank && onSelect?.(!isSelected)}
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
                p: ({ node, ...props }) => <div className="mb-0" {...props} />,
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
            onClick={toggleCodeExpansion}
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
};

export default QuestionCard;
