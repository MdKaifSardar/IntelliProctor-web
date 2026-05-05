import React, { useState } from 'react';
import { HiOutlineBeaker, HiChevronDown, HiChevronUp } from "react-icons/hi";
import CodeDetailView from '../../ui/CodeDetailView';

interface CodeContentProps {
  data: any;
}

export const CodeContent: React.FC<CodeContentProps> = ({ data: q }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const toggleCodeExpansion = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent shell selection
    setIsExpanded(!isExpanded);
  };

  return (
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
        <div onClick={(e) => e.stopPropagation()} className="mt-2 animate-in zoom-in-95 duration-200">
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
  );
};

export default CodeContent;
