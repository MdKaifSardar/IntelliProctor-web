import React from 'react';
import { HiOutlineDatabase, HiOutlineCheck } from "react-icons/hi";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';

interface QuestionShellProps {
  question: any;
  index: number;
  isInBank?: boolean;
  isSelected?: boolean;
  onSelect?: (isSelected: boolean) => void;
  children: React.ReactNode;
}

export const QuestionShell: React.FC<QuestionShellProps> = ({ 
  question: q, 
  isInBank, 
  isSelected, 
  onSelect,
  children 
}) => {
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
        {/* Selection Checkbox */}
        <div className={`shrink-0 w-5 h-5 rounded border flex items-center justify-center transition ${
          isInBank
            ? "bg-emerald-500 border-emerald-500 text-white"
            : isSelected 
              ? "bg-[var(--color-primary)] border-[var(--color-primary)] text-white" 
              : "bg-[var(--color-bg)] border-[var(--color-border)] text-transparent group-hover:border-[var(--color-primary)]"
        }`}>
          {isInBank ? <HiOutlineDatabase className="w-3.5 h-3.5" /> : <HiOutlineCheck className="w-3.5 h-3.5" />}
        </div>

        {/* Header & Question Text */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="px-1.5 py-0.5 rounded-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[8px] font-bold uppercase text-[var(--color-text-secondary)]">
              {q.type}
            </span>
            <span className="text-[8px] text-[var(--color-text-secondary)] font-bold uppercase truncate max-w-[100px]">
              {q.groupName}
            </span>
            {isInBank && (
              <span className="text-[8px] font-bold uppercase text-emerald-600">In Bank</span>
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

      {/* Specialized Content Slot */}
      {children}
    </div>
  );
};

export default QuestionShell;
