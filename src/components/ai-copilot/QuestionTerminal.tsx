"use client";

import { useState, useEffect } from "react";
import { 
  HiOutlineTag, 
  HiOutlineViewGrid, 
  HiOutlineCode, 
  HiOutlineDocumentText, 
  HiOutlineChevronRight, 
  HiOutlineChevronDown, 
  HiOutlineCheckCircle,
  HiOutlineLightningBolt,
  HiOutlineBadgeCheck
} from "react-icons/hi";
import { listGroups } from "@/lib/actions/questionGroup/actions";
import { QuestionGroup } from "@/lib/models/group";
import { listQuestions } from "@/lib/actions/question/actions";
import { Question } from "@/lib/models/question";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import CodeDetailView from "../ui/CodeDetailView";

interface QuestionTerminalProps {
  orgId: string;
  jobId: string;
  interviewId: string;
  onTagGroup: (groupId: string) => void;
  onTagQuestion: (questionId: string) => void;
  taggedGroupIds: Set<string>;
  taggedQuestionIds: Set<string>;
  refreshSignal: number;
}

const diffColors = {
  easy: "bg-green-500/10 text-green-500 border-green-500/20",
  medium: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  hard: "bg-red-500/10 text-red-500 border-red-500/20",
};

export default function QuestionTerminal({
  orgId,
  jobId,
  interviewId,
  onTagGroup,
  onTagQuestion,
  taggedGroupIds,
  taggedQuestionIds,
  refreshSignal,
}: QuestionTerminalProps) {
  const [groups, setGroups] = useState<QuestionGroup[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [expandedQuestions, setExpandedQuestions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      const [gRes, qRes] = await Promise.all([
        listGroups(orgId, jobId, interviewId),
        listQuestions(orgId, jobId, interviewId),
      ]);

      if (gRes.success && gRes.data) setGroups(gRes.data);
      if (qRes.success && qRes.data) setQuestions(qRes.data);
      setLoading(false);
    }
    loadData();
  }, [orgId, jobId, interviewId, refreshSignal]);

  const toggleGroup = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleQuestion = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setExpandedQuestions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const getQuestionsForGroup = (groupId: string) => {
    return questions.filter((q) => q.groupId === groupId);
  };

  if (loading && groups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-8 text-[var(--color-text-secondary)] opacity-40">
        <div className="w-8 h-8 rounded-full border-2 border-current border-t-transparent animate-spin mb-4" />
        <p className="text-xs font-medium uppercase tracking-widest">Warming Bank...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[var(--color-bg)]">
      <div className="p-4 border-b border-[var(--color-border)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                <HiOutlineViewGrid className="w-4 h-4 text-indigo-500" />
            </div>
            <div>
                <h4 className="text-xs font-bold uppercase tracking-tight text-[var(--color-text)]">Question Bank</h4>
                <p className="text-[9px] text-[var(--color-text-secondary)] font-medium">Tag to guide the AI</p>
            </div>
        </div>
        <div className="text-[10px] bg-[var(--color-bg-secondary)] px-2 py-0.5 rounded-full border border-[var(--color-border)] text-[var(--color-text-secondary)] font-bold">
            {questions.length} Total
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {groups.map((group) => {
          const groupQuestions = getQuestionsForGroup(group.id);
          const isExpanded = expandedGroups.has(group.id);
          const isGroupTagged = taggedGroupIds.has(group.id);

          return (
            <div key={group.id} className="mb-4">
              {/* Group Row */}
              <div
                onClick={() => toggleGroup(group.id)}
                className={`flex items-center gap-3 p-3 rounded-2xl transition-all cursor-pointer group/group-row ${
                  isGroupTagged
                    ? "bg-indigo-500/10 ring-1 ring-indigo-500/30"
                    : "bg-[var(--color-bg-secondary)]/50 hover:bg-[var(--color-bg-secondary)] border border-transparent hover:border-[var(--color-border)]"
                }`}
              >
                <div className="w-5 h-5 rounded-md bg-[var(--color-bg-secondary)] border border-[var(--color-border)] flex items-center justify-center shrink-0">
                  {isExpanded ? (
                    <HiOutlineChevronDown className="w-3 h-3" />
                  ) : (
                    <HiOutlineChevronRight className="w-3 h-3" />
                  )}
                </div>

                <div className="flex-1 min-width-0">
                  <p className="text-[11px] font-bold truncate leading-tight text-[var(--color-text)]">{group.name}</p>
                  <p className="text-[9px] text-[var(--color-text-secondary)] font-medium mt-0.5">{groupQuestions.length} Questions</p>
                </div>

                <button
                  onClick={(e) => { e.stopPropagation(); onTagGroup(group.id); }}
                  className={`p-2 rounded-xl transition-all cursor-pointer ${
                    isGroupTagged
                      ? "bg-indigo-500 text-white shadow-lg shadow-indigo-500/20"
                      : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:bg-indigo-500/10 hover:text-indigo-500"
                  }`}
                  title={isGroupTagged ? "Untag Group" : "Tag Group"}
                >
                  <HiOutlineTag className="w-4 h-4" />
                </button>
              </div>

              {/* Questions List */}
              {isExpanded && (
                <div className="mt-2 space-y-2">
                  {groupQuestions.map((q) => {
                    const isQTagged = taggedQuestionIds.has(q.id) || isGroupTagged;
                    const isQExpanded = expandedQuestions.has(q.id);

                    return (
                      <div key={q.id} className="ml-3">
                         <div
                            onClick={() => toggleQuestion(q.id)}
                            className={`flex flex-col gap-2 p-3 rounded-xl transition-all border group/q-row cursor-pointer ${
                              isQTagged 
                                ? "bg-indigo-500/[0.03] border-indigo-500/20" 
                                : "bg-[var(--color-bg)] border-[var(--color-border)] hover:border-[var(--color-primary)]/30 hover:bg-[var(--color-bg-secondary)]/30"
                            }`}
                         >
                            <div className="flex items-start gap-2.5">
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${isQTagged ? 'bg-indigo-500 border-indigo-400' : 'bg-[var(--color-bg-secondary)] border-[var(--color-border)]'}`}>
                                    {q.type === "CODE" ? (
                                    <HiOutlineCode className={`w-4 h-4 ${isQTagged ? 'text-white' : 'text-[var(--color-text-secondary)]'}`} />
                                    ) : (
                                    <HiOutlineDocumentText className={`w-4 h-4 ${isQTagged ? 'text-white' : 'text-[var(--color-text-secondary)]'}`} />
                                    )}
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className={`text-[8px] uppercase font-bold px-2 py-0.5 rounded-full border ${diffColors[q.difficulty]}`}>
                                            {q.difficulty}
                                        </span>
                                        {isQTagged && (
                                            <span className="flex items-center gap-1 text-[8px] font-bold text-indigo-500 uppercase tracking-wider">
                                                <HiOutlineBadgeCheck className="w-3 h-3" /> Tagged
                                            </span>
                                        )}
                                    </div>
                                    <div className={`text-[11px] leading-relaxed transition-all ${isQExpanded ? '' : 'line-clamp-2'}`}>
                                        <ReactMarkdown 
                                            remarkPlugins={[remarkGfm]}
                                            components={{
                                                code({node, inline, className, children, ref, ...props}: any) {
                                                    const match = /language-(\w+)/.exec(className || '');
                                                    return !inline && match ? (
                                                        <SyntaxHighlighter
                                                            style={vscDarkPlus as any}
                                                            language={match[1]}
                                                            PreTag="div"
                                                            className="rounded-lg shadow-sm my-2"
                                                            customStyle={{ fontSize: '10px', maxWidth: '100%', overflowX: 'auto' }}
                                                            {...props}
                                                        >
                                                            {String(children).replace(/\n$/, '')}
                                                        </SyntaxHighlighter>
                                                    ) : (
                                                        <code className="bg-indigo-500/10 px-1 py-0.5 rounded text-indigo-500 font-mono text-[10px]" {...props}>
                                                            {children}
                                                        </code>
                                                    )
                                                }
                                            }}
                                        >
                                            {q.text}
                                        </ReactMarkdown>
                                    </div>
                                </div>
                                <button
                                    onClick={(e) => { e.stopPropagation(); onTagQuestion(q.id); }}
                                    className={`w-7 h-7 flex items-center justify-center rounded-lg transition-all shrink-0 ${
                                        isQTagged ? 'text-indigo-500 bg-indigo-500/10' : 'text-[var(--color-text-secondary)] hover:text-indigo-500 hover:bg-indigo-500/10 opacity-0 group-hover/q-row:opacity-100'
                                    }`}
                                >
                                    <HiOutlineCheckCircle className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Question Details Accordion */}
                            {isQExpanded && (
                                <div className="mt-3 animate-in fade-in slide-in-from-top-1 duration-200">
                                    {(q.type === "MCQ" || q.type === "MULTI_SELECT") && q.options && (
                                        <div className="space-y-1.5">
                                            <p className="text-[9px] font-bold text-[var(--color-text-secondary)] uppercase underline underline-offset-4 decoration-indigo-500/50 mb-2">Options</p>
                                            {q.options.map((opt, idx) => {
                                                const isCorrect = q.correctAnswers?.includes(opt);
                                                return (
                                                    <div 
                                                        key={idx} 
                                                        className={`text-[10px] px-2.5 py-1.5 rounded-lg border transition ${
                                                            isCorrect 
                                                            ? "bg-green-500/10 border-green-500/30 text-green-600 font-bold" 
                                                            : "bg-[var(--color-bg-secondary)] border-[var(--color-border)] text-[var(--color-text-secondary)]"
                                                        }`}
                                                    >
                                                    <div className="text-[10px] prose dark:prose-invert max-w-none min-w-0 [&_p]:text-[10px] [&_p]:m-0">
                                                        <ReactMarkdown 
                                                            remarkPlugins={[remarkGfm]}
                                                            components={{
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
                                                                        <code className="bg-indigo-500/10 px-1 py-0.5 rounded text-indigo-500 font-mono text-[9px]" {...props}>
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
                                    {q.type === "CODE" && (
                                        <div className="mt-2">
                                            <CodeDetailView 
                                                languages={q.languages}
                                                starterCodes={q.starterCodes}
                                                solutions={q.solutions}
                                                publicTestCases={q.publicTestCases}
                                                hiddenTestCases={q.hiddenTestCases}
                                                entryPoints={q.entryPoints}
                                                returnTypes={q.returnTypes}
                                                constraints={q.constraints}
                                                signature={q.signature}
                                                size="xs"
                                            />
                                        </div>
                                    )}
                                    <div className="mt-3 flex items-center justify-between">
                                        <p className="text-[9px] font-bold text-[var(--color-text-secondary)] uppercase">Ref ID: {q.id.substring(0,6)}</p>
                                        <p className="text-[9px] font-bold text-indigo-500">{q.points} Points</p>
                                    </div>
                                </div>
                            )}
                         </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {groups.length === 0 && !loading && (
           <div className="text-center py-12 px-6">
                <div className="w-12 h-12 rounded-2xl bg-[var(--color-bg-secondary)] flex items-center justify-center mx-auto mb-4 border border-dashed border-[var(--color-border)]">
                    <HiOutlineTag className="w-6 h-6 opacity-20" />
                </div>
                <p className="text-xs font-bold">No questions found</p>
                <p className="text-[10px] text-[var(--color-text-secondary)] mt-1 max-w-[200px] mx-auto leading-relaxed">Questions you add to the bank will appear here for AI training.</p>
           </div>
        )}
      </div>
    </div>
  );
}
