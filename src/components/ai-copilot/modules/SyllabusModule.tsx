import React from 'react';

interface SyllabusTopic {
  topic: string;
  description: string;
}

interface SyllabusModuleProps {
  data: SyllabusTopic[];
}

export const SyllabusModule: React.FC<SyllabusModuleProps> = ({ data }) => {
  if (!data || data.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2 mt-4">
      {data.map((topic, i) => (
        <div 
          key={i} 
          className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] p-3 rounded-xl text-xs shadow-sm flex-1 min-w-[200px] animate-in fade-in slide-in-from-left-1 duration-300"
          style={{ animationDelay: `${i * 50}ms` }}
        >
          <span className="font-bold block text-indigo-400 mb-1">{topic.topic}</span>
          <span className="text-[var(--color-text-secondary)] leading-relaxed">{topic.description}</span>
        </div>
      ))}
    </div>
  );
};

export default SyllabusModule;
