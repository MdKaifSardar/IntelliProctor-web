import React, { memo } from 'react';
import { HiOutlineCode, HiOutlineDatabase, HiOutlineTag, HiOutlineChatAlt } from "react-icons/hi";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import SyllabusModule from './modules/SyllabusModule';
import QuestionListModule from './modules/QuestionListModule';

interface MessageBubbleProps {
  messageId: string;
  role: "user" | "model";
  content: string;
  references?: { type: "GROUP" | "QUESTION" | "MESSAGE"; id: string; label: string }[];
  parsed?: {
    message: string;
    intent: string[];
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

  return (
    <div 
      data-message-id={messageId}
      className={`flex flex-col group/msg-bubble ${isUser ? "items-end" : "items-start"} mb-6 animate-in fade-in slide-in-from-bottom-2 duration-300 relative`}
    >
      <div className={`max-w-full sm:max-w-[85%] rounded-2xl p-4 transition-all duration-300 ${
        isUser 
          ? "bg-[var(--color-primary)] text-white rounded-tr-none" 
          : "bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] rounded-tl-none shadow-sm"
      } ${isTagged ? "ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-gray-900 shadow-lg" : ""}`}>

          {isUser && references && references.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-3 border-b border-white/10 pb-3">
               {references.map((r, i) => (
                 <div key={i} className="px-2 py-0.5 rounded-md bg-white/20 flex items-center gap-1.5 text-[10px] font-bold text-white/90 shadow-sm border border-white/5">
                   {r.type === "GROUP" ? <HiOutlineDatabase className="w-3 h-3 opacity-80" /> : r.type === "QUESTION" ? <HiOutlineCode className="w-3 h-3 opacity-80" /> : <HiOutlineChatAlt className="w-3 h-3 opacity-80" />}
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
                  <div className="inline-block align-middle rounded-xl overflow-hidden my-0.5 mx-1 border border-[var(--color-border)] shadow-sm max-w-full w-fit">
                    <SyntaxHighlighter
                      style={vscDarkPlus}
                      language={match ? match[1] : 'text'}
                      PreTag="div"
                      customStyle={{ margin: 0, padding: '0.4rem 0.8rem', background: 'var(--color-bg-secondary)', fontSize: '12px' }}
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


        {!isUser && parsed && (
          <div className="mt-2 space-y-3">
            {/* DATA-FIRST RENDERING: Use presence of data instead of strict intent strings */}
            {parsed.syllabus && parsed.syllabus.length > 0 && (
              <SyllabusModule data={parsed.syllabus} />
            )}

            {parsed.questions && parsed.questions.length > 0 && (
              <QuestionListModule 
                questions={parsed.questions}
                onSelectQuestion={onSelectQuestion}
                selectedQuestionTexts={selectedQuestionTexts}
                existingSignatures={existingSignatures}
              />
            )}
          </div>
        )}
      </div>

      {/* Action Row - Gemini/ChatGPT style below the bubble */}
      {messageId && !messageId.startsWith('opt-') && (
        <div className={`flex items-center gap-2 px-2 mt-1.5 transition-opacity duration-300 opacity-100 md:opacity-0 md:group-hover/msg-bubble:opacity-100 ${isTagged ? "md:opacity-100" : ""}`}>
           <button 
            onClick={() => onToggleTag?.(messageId)}
            className={`p-1.5 rounded-lg transition-all duration-300 hover:bg-[var(--color-bg-tertiary)] flex items-center gap-1.5 text-[10px] font-bold ${
              isTagged ? "text-indigo-500 bg-indigo-500/5 ring-1 ring-indigo-500/20" : "text-[var(--color-text-secondary)] hover:text-indigo-400"
            }`}
            title={isTagged ? "Unreference this message" : "Reference this message in next prompt"}
          >
            <HiOutlineTag className={`w-3.5 h-3.5 ${isTagged ? "fill-current" : ""}`} />
            {isTagged ? "Referenced" : "Reference"}
          </button>
        </div>
      )}
    </div>
  );
});

export default MessageBubble;
