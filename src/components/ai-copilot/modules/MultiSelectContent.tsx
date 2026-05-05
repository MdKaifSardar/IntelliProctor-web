import React from 'react';
import { HiOutlineCheck } from "react-icons/hi";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MultiSelectContentProps {
  data: {
    options?: string[];
    correctAnswers?: string[];
  };
}

export const MultiSelectContent: React.FC<MultiSelectContentProps> = ({ data }) => {
  if (!data.options || data.options.length === 0) {
    return <div className="ml-8 text-[10px] text-amber-500 italic">No options provided by AI</div>;
  }

  return (
    <div className="ml-8 mt-1 space-y-1">
      {data.options.map((opt, idx) => {
        const isCorrect = data.correctAnswers?.includes(opt);
        return (
          <div key={idx} className="flex items-center gap-2">
            <div className={`w-3.5 h-3.5 rounded flex items-center justify-center shrink-0 ${isCorrect ? 'bg-indigo-500 text-white border-indigo-500' : 'border border-[var(--color-border)]'}`}>
              {isCorrect && <HiOutlineCheck className="w-2 h-2 stroke-[3]" />}
            </div>
            <div className={`text-[10px] flex-1 min-w-0 -mt-0.5 ${isCorrect ? 'text-indigo-600 font-bold' : 'text-[var(--color-text-secondary)]'}`}>
              <ReactMarkdown 
                remarkPlugins={[remarkGfm]}
                components={{ p: ({ node, ...props }) => <div className="mb-0 inline" {...props} /> }}
              >
                {opt}
              </ReactMarkdown>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default MultiSelectContent;
