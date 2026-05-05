import React from 'react';

interface TextContentProps {
  data: any;
}

export const TextContent: React.FC<TextContentProps> = () => {
  // Text questions only need the question body provided by the Shell
  return <div className="ml-8 border-l-2 border-indigo-500/20 pl-3 italic text-[10px] text-[var(--color-text-secondary)]">Open-ended text response required.</div>;
};

export default TextContent;
