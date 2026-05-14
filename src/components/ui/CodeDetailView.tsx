import React, { useState } from 'react';
import { HiOutlineCode, HiOutlineBeaker, HiOutlineClock, HiOutlineChip, HiOutlineCheckCircle, HiOutlineTerminal } from "react-icons/hi";
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';

interface TestCase {
  id?: string;
  input?: string;
  output?: string;
  expectedOutput?: string;
  inputs?: Record<string, string>;
  expectedMutation?: string;
}

interface CodeDetailViewProps {
  languages?: string[];
  starterCodes?: Record<string, string>;
  solutions?: Record<string, string>;
  publicTestCases?: TestCase[];
  hiddenTestCases?: TestCase[];
  signatures?: Record<string, any>;
  constraints?: {
    timeLimit?: number;
    memoryLimit?: number;
  };
}

export default function CodeDetailView({
  languages = [],
  starterCodes = {},
  solutions = {},
  publicTestCases = [],
  hiddenTestCases = [],
  constraints,
  signatures = {},
  size = 'base'
}: CodeDetailViewProps & { size?: 'xs' | 'sm' | 'base' }) {
  const [activeTab, setActiveTab] = useState<'code' | 'tests'>('code');
  const [selectedLang, setSelectedLang] = useState(languages[0] || '');

  const formatValue = (val: any): string => {
    if (val === undefined || val === 'undefined') return 'N/A';
    if (val === null || val === 'null') return 'null';
    if (val === "" || val === '""') return '""';
    return String(val);
  };

  // Define scales for robust reuse
  const scales = {
    xs: { label: 'text-[8px]', data: 'text-[10px]', tab: 'text-[9px]', code: '11px', padding: 'p-2' },
    sm: { label: 'text-[9px]', data: 'text-[11px]', tab: 'text-[10px]', code: '12px', padding: 'p-2.5' },
    base: { label: 'text-[10px]', data: 'text-xs', tab: 'text-xs', code: '13px', padding: 'p-3' }
  };

  const s = scales[size];

  if (languages.length === 0 && publicTestCases.length === 0 && hiddenTestCases.length === 0) {
    return null;
  }

  // Resolve current language signature
  const activeSig = signatures[selectedLang] || signatures['default'] || Object.values(signatures)[0];

  return (
    <div 
      className="mt-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)] overflow-hidden animate-in fade-in zoom-in-95 duration-300"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header Tabs */}
      <div className="flex items-center border-b border-[var(--color-border)] bg-[var(--color-bg-tertiary)]/50 overflow-x-auto scrollbar-hide">
        <button
          onClick={() => setActiveTab('code')}
          className={`px-4 py-2.5 ${s.tab} font-bold uppercase flex items-center gap-2 transition-all shrink-0 whitespace-nowrap ${
            activeTab === 'code' 
              ? "bg-[var(--color-bg-secondary)] text-[var(--color-primary)] border-b-2 border-[var(--color-primary)]" 
              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
          }`}
        >
          <HiOutlineCode className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Implementation</span>
          <span className="sm:hidden">Code</span>
        </button>
        <button
          onClick={() => setActiveTab('tests')}
          className={`px-4 py-2.5 ${s.tab} font-bold uppercase flex items-center gap-2 transition-all shrink-0 whitespace-nowrap ${
            activeTab === 'tests' 
              ? "bg-[var(--color-bg-secondary)] text-[var(--color-primary)] border-b-2 border-[var(--color-primary)]" 
              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
          }`}
        >
          <HiOutlineBeaker className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Test Cases ({publicTestCases.length + hiddenTestCases.length})</span>
          <span className="sm:hidden">Tests ({publicTestCases.length + hiddenTestCases.length})</span>
        </button>

        {/* Constraints (Desktop) */}
        <div className="ml-auto hidden sm:flex items-center gap-4 px-4 shrink-0">
          {constraints?.timeLimit && (
            <div className="flex items-center gap-1.5 text-[10px] text-[var(--color-text-secondary)] font-bold">
              <HiOutlineClock className="w-3 h-3 text-amber-500" />
              {constraints.timeLimit}s
            </div>
          )}
          {constraints?.memoryLimit && (
            <div className="flex items-center gap-1.5 text-[10px] text-[var(--color-text-secondary)] font-bold">
              <HiOutlineChip className="w-3 h-3 text-blue-500" />
              {constraints.memoryLimit}MB
            </div>
          )}
        </div>
      </div>

      <div className="p-3 sm:p-4">
        {activeTab === 'code' ? (
          <div className="space-y-4">
            {/* Language Selector */}
            {languages.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {languages.map((lang) => (
                  <button
                    key={lang}
                    onClick={() => setSelectedLang(lang)}
                    className={`px-3 py-1 rounded-full text-[9px] font-black uppercase border transition-all shrink-0 ${
                      selectedLang === lang
                        ? "bg-[var(--color-primary)] border-[var(--color-primary)] text-white shadow-sm"
                        : "bg-[var(--color-bg)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)]/50"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            )}

            {/* Technical Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeSig && (
                <div className={`sm:col-span-2 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl ${s.padding}`}>
                  <label className={`${s.label} font-bold text-[var(--color-text-secondary)] uppercase block mb-1`}>Function Signature ({selectedLang})</label>
                  <code className={`${s.data} font-bold text-indigo-500 font-mono break-all`}>
                    {activeSig.returnType} {activeSig.name || 'solution'}({activeSig.args?.map((a: any) => `${a.name}: ${a.type}`).join(', ')})
                  </code>
                </div>
              )}
              
              {activeSig?.targetMutationArg && (
                <div className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl ${s.padding}`}>
                  <label className={`${s.label} font-bold text-emerald-600 uppercase block mb-1`}>In-Place Mutation</label>
                  <code className={`${s.data} font-bold text-emerald-500 font-mono`}>
                    Mutates: {activeSig.targetMutationArg}
                  </code>
                </div>
              )}

              {languages.length > 0 && (
                <div className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl ${s.padding}`}>
                  <label className={`${s.label} font-bold text-[var(--color-text-secondary)] uppercase block mb-1`}>Supported Languages</label>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {languages.map(l => (
                      <span key={l} className={`px-1.5 py-0.5 rounded ${s.label} font-bold uppercase bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text-secondary)]`}>
                        {l}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Code Sections */}
            <div className={size === 'xs' ? 'space-y-4' : 'space-y-6'}>
              {starterCodes[selectedLang] && (
                <div>
                  <label className={`${s.label} font-bold text-[var(--color-text-secondary)] uppercase ${size === 'xs' ? 'mb-1.5' : 'mb-2'} block flex items-center gap-1.5`}>
                    <HiOutlineTerminal className="w-3.5 h-3.5" /> Starter Template ({selectedLang})
                  </label>
                  <div className="rounded-2xl overflow-hidden border border-[var(--color-border)] shadow-sm bg-[#1e1e1e]">
                    <SyntaxHighlighter
                      style={vscDarkPlus}
                      language={selectedLang.toLowerCase()}
                      PreTag="div"
                      customStyle={{ 
                        margin: 0, 
                        padding: size === 'xs' ? '0.75rem' : '1.25rem', 
                        background: 'transparent', 
                        fontSize: s.code, 
                        lineHeight: size === 'xs' ? '1.5' : '1.6' 
                      }}
                    >
                      {starterCodes[selectedLang]}
                    </SyntaxHighlighter>
                  </div>
                </div>
              )}

              {solutions[selectedLang] && (
                <div>
                  <label className={`${s.label} font-bold text-emerald-600 uppercase ${size === 'xs' ? 'mb-1.5' : 'mb-2'} block flex items-center gap-1.5`}>
                    <HiOutlineCheckCircle className="w-3.5 h-3.5" /> Reference Solution ({selectedLang})
                  </label>
                  <div className="rounded-2xl overflow-hidden border border-emerald-500/20 shadow-sm bg-[#1e1e1e]">
                    <SyntaxHighlighter
                      style={vscDarkPlus}
                      language={selectedLang.toLowerCase()}
                      PreTag="div"
                      customStyle={{ 
                        margin: 0, 
                        padding: size === 'xs' ? '0.75rem' : '1.25rem', 
                        background: 'transparent', 
                        fontSize: s.code, 
                        lineHeight: size === 'xs' ? '1.5' : '1.6' 
                      }}
                    >
                      {solutions[selectedLang]}
                    </SyntaxHighlighter>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Test Case Table */}
            <div className="rounded-xl border border-[var(--color-border)] overflow-x-auto custom-scrollbar bg-[var(--color-bg)]">
              <table className="w-full min-w-[400px] text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--color-bg-tertiary)] border-b border-[var(--color-border)]">
                    <th className="px-3 py-2 text-[9px] font-black uppercase text-[var(--color-text-secondary)] w-12 text-center whitespace-nowrap">Type</th>
                    {activeSig?.args ? (
                      activeSig.args.map((arg: any) => (
                        <th key={arg.name} className="px-3 py-2 text-[9px] font-black uppercase text-[var(--color-text-secondary)] whitespace-nowrap">
                          {arg.name} <span className="lowercase font-normal opacity-70">({arg.type})</span>
                        </th>
                      ))
                    ) : (
                      <th className="px-3 py-2 text-[9px] font-black uppercase text-[var(--color-text-secondary)] whitespace-nowrap">Input</th>
                    )}
                    <th className="px-3 py-2 text-[9px] font-black uppercase text-[var(--color-text-secondary)] whitespace-nowrap">
                      {activeSig?.returnType === 'void' ? `Mutates: ${activeSig.targetMutationArg || 'Target'}` : 'Expected Output'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {[...publicTestCases.map(t => ({ ...t, isPublic: true })), ...hiddenTestCases.map(t => ({ ...t, isPublic: false }))].map((test, i) => (
                    <tr key={i} className="hover:bg-[var(--color-bg-tertiary)]/30 transition-colors">
                      <td className="px-3 py-2 whitespace-nowrap text-center">
                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase border ${
                          test.isPublic 
                            ? "bg-blue-500/10 text-blue-500 border-blue-500/20" 
                            : "bg-indigo-500/10 text-indigo-500 border-indigo-500/20"
                        }`}>
                          {test.isPublic ? "PUB" : "HID"}
                        </span>
                      </td>
                      {activeSig?.args ? (
                        activeSig.args.map((arg: any) => {
                          const isSingleArg = activeSig.args.length === 1;
                          const inputVal = test.inputs?.[arg.name] ?? (isSingleArg ? test.input : undefined);
                          return (
                            <td key={arg.name} className="px-3 py-2">
                              <code className="text-[10px] font-mono text-[var(--color-text)] bg-[var(--color-bg-tertiary)] px-1.5 py-0.5 rounded border border-[var(--color-border)] break-all block max-h-24 overflow-y-auto">
                                {formatValue(inputVal)}
                              </code>
                            </td>
                          );
                        })
                      ) : (
                        <td className="px-3 py-2">
                          <code className="text-[10px] font-mono text-[var(--color-text)] bg-[var(--color-bg-tertiary)] px-1.5 py-0.5 rounded border border-[var(--color-border)] break-all block max-h-24 overflow-y-auto">
                            {formatValue(test.input)}
                          </code>
                        </td>
                      )}
                      <td className="px-3 py-2">
                        <code className="text-[10px] font-mono text-emerald-600 bg-emerald-500/5 px-1.5 py-0.5 rounded border border-emerald-500/10 break-all block max-h-24 overflow-y-auto">
                          {formatValue(activeSig?.returnType === 'void' ? test.expectedMutation : (test.output ?? test.expectedOutput))}
                        </code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Constraints (Mobile only) */}
            <div className="flex sm:hidden items-center gap-4 pt-2 border-t border-[var(--color-border)]/50">
              {constraints?.timeLimit && (
                <div className="flex items-center gap-1.5 text-[10px] text-[var(--color-text-secondary)] font-bold">
                  <HiOutlineClock className="w-3 h-3 text-amber-500" />
                  {constraints.timeLimit}s
                </div>
              )}
              {constraints?.memoryLimit && (
                <div className="flex items-center gap-1.5 text-[10px] text-[var(--color-text-secondary)] font-bold">
                  <HiOutlineChip className="w-3 h-3 text-blue-500" />
                  {constraints.memoryLimit}MB
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
