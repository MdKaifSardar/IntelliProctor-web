import { useState, useMemo } from "react";
import { HiOutlineArrowRight, HiOutlinePlusCircle, HiOutlineExclamationCircle, HiOutlineTrash, HiOutlineCheck, HiChevronDown, HiChevronUp } from "react-icons/hi";
import { QuestionGroup } from "@/lib/models/group";
import { AIProposedQuestion } from "@/lib/models/question";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import CodeDetailView from "../ui/CodeDetailView";

interface ReviewOverlayProps {
  proposedQuestions: AIProposedQuestion[];
  existingGroups: QuestionGroup[];
  onConfirm: (finalQuestions: AIProposedQuestion[]) => void;
  onRemove: (questionText: string) => void;
  onCancel: () => void;
  isUpdating: boolean;
}

export default function ReviewOverlay({ 
  proposedQuestions, 
  existingGroups, 
  onConfirm, 
  onRemove,
  onCancel,
  isUpdating 
}: ReviewOverlayProps) {
  const [questions, setQuestions] = useState<AIProposedQuestion[]>(proposedQuestions);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  // Logic to determine which questions go into existing groups vs new ones
  const groupStatus = useMemo(() => {
    return questions.reduce((acc, q) => {
      const existing = existingGroups.find(g => g.name.toLowerCase() === q.groupName.trim().toLowerCase());
      if (existing) {
          if (!acc.existing[existing.name]) acc.existing[existing.name] = [];
          acc.existing[existing.name].push(q);
      } else {
          if (!acc.new[q.groupName]) acc.new[q.groupName] = [];
          acc.new[q.groupName].push(q);
      }
      return acc;
    }, { existing: {} as Record<string, AIProposedQuestion[]>, new: {} as Record<string, AIProposedQuestion[]> });
  }, [questions, existingGroups]);

  const handleRemoveQuestion = (questionText: string) => {
    setQuestions(prev => prev.filter(q => q.text !== questionText));
    onRemove(questionText);
  };

  const toggleExpansion = (id: string) => {
    const newIds = new Set(expandedIds);
    if (newIds.has(id)) newIds.delete(id);
    else newIds.add(id);
    setExpandedIds(newIds);
  };

  const renderQuestion = (q: AIProposedQuestion, i: number, groupName: string) => {
    const qId = `${groupName}-${i}`;
    const isExpanded = expandedIds.has(qId);

    return (
      <div key={i} className="group/item border border-[var(--color-border)] bg-[var(--color-bg)] rounded-xl p-3 shadow-sm hover:border-indigo-500/50 transition">
        <div className="flex items-start gap-3">
           {/* Remove Button */}
           <button
             onClick={() => handleRemoveQuestion(q.text)}
             className="mt-0.5 p-1 rounded-md text-[var(--color-text-secondary)] hover:text-red-500 hover:bg-red-500/10 transition shrink-0"
             title="Remove from sync"
           >
              <HiOutlineTrash className="w-3.5 h-3.5" />
           </button>

           <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="px-1.5 py-0.5 rounded-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[8px] font-bold uppercase text-[var(--color-text-secondary)]">
                  {q.type}
                </span>
                {q.type === "CODE" && (
                   <button 
                    onClick={() => toggleExpansion(qId)}
                    className="ml-auto text-[9px] font-bold uppercase text-indigo-500 hover:underline flex items-center gap-1"
                   >
                     {isExpanded ? "Hide Specs" : "Review Specs"}
                     {isExpanded ? <HiChevronUp /> : <HiChevronDown />}
                   </button>
                )}
              </div>

              {/* Markdown Question Text */}
              <div className="text-xs font-semibold leading-relaxed text-[var(--color-text)]">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm]}
                  components={{
                    p: ({ node, ...props }) => <div className="mb-2 last:mb-0" {...props} />,
                    code({ node, inline, className, children, ref, ...props }: any) {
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

              {/* Answers/Options Display for MCQ */}
              {(q.type === "MCQ" || q.type === "MULTI_SELECT") && q.options && (
                <div className="mt-2 pl-2 space-y-1.5 border-l-2 border-[var(--color-border)]">
                  {q.options.map((opt: string, idx: number) => {
                    const isCorrect = q.correctAnswers?.includes(opt);
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0 ${isCorrect ? 'bg-emerald-500 text-white shadow-sm' : 'border border-[var(--color-border)] bg-[var(--color-bg-secondary)]'}`}>
                          {isCorrect && <HiOutlineCheck className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                        <div className={`prose prose-invert max-w-none flex-1 min-w-0 -mt-0.5 text-[10px] ${isCorrect ? 'text-emerald-600 font-bold' : 'text-[var(--color-text-secondary)] font-medium'} [&_p]:text-[10px] [&_p]:m-0`}>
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

              {/* AI Voice Key Concept Rubric Display */}
              {((q as any).rubric?.key_concepts?.length ?? 0) > 0 && (
                <div className="mt-2.5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg p-2.5 space-y-1.5">
                  <div className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wide">
                    Key Concept Rubric ({(q as any).rubric?.key_concepts?.length} Concepts)
                  </div>
                  <div className="space-y-1">
                    {(q as any).rubric?.key_concepts?.map((c: any, cIdx: number) => (
                      <div key={cIdx} className="flex items-center justify-between text-[11px] bg-[var(--color-bg-tertiary)] px-2 py-1 rounded border border-[var(--color-border)]">
                        <span className="font-semibold text-[var(--color-text)] truncate">{c.name}</span>
                        <span className="text-[9px] font-mono text-[var(--color-primary)] ml-2">{c.weight}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Voice Visual Code Card Display */}
              {((q as any).prompt_card?.content || (q as any).promptCard?.content) && (
                <div className="mt-2.5 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg p-2.5 space-y-1">
                  <div className="text-[10px] font-bold text-[var(--color-text-secondary)] uppercase tracking-wide">
                    Visual Code Reference Card
                  </div>
                  <SyntaxHighlighter
                    style={vscDarkPlus as any}
                    language="python"
                    PreTag="div"
                    customStyle={{ margin: 0, padding: '0.5rem', background: 'var(--color-bg-tertiary)', fontSize: '10px', maxWidth: '100%', overflowX: 'auto' }}
                  >
                    {(q as any).prompt_card?.content || (q as any).promptCard?.content || ""}
                  </SyntaxHighlighter>
                </div>
              )}

              {/* Coding Specs for Standard Web Assessments */}
              {q.type === "CODE" && !(q as any).rubric && isExpanded && (
                <CodeDetailView 
                  languages={q.languages}
                  starterCodes={q.starterCodes}
                  solutions={q.solutions}
                  publicTestCases={q.publicTestCases}
                  hiddenTestCases={q.hiddenTestCases}
                  constraints={q.constraints}
                  signatures={q.signatures} 
                  size="sm"
                />
              )}
           </div>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-300">
      <div className="bg-[var(--color-bg)] w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden border border-[var(--color-border)] flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-6 border-b border-[var(--color-border)]">
          <h2 className="text-xl font-bold text-[var(--color-text)] flex items-center gap-2">
            Review & Sync Content
          </h2>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Review the {proposedQuestions.length} questions the AI prepared before adding them to your interview bank.
          </p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 scrollbar-hide">
          {/* New Groups Section */}
          {Object.keys(groupStatus.new).length > 0 && (
            <div className="mb-8">
              <h3 className="text-xs font-bold uppercase text-amber-500 mb-4 flex items-center gap-2">
                <HiOutlinePlusCircle className="w-4 h-4" />
                New Groups to be Created
              </h3>
              <div className="space-y-4">
                {Object.entries(groupStatus.new).map(([groupName, qs]) => (
                  <div key={groupName} className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-4">
                    <span className="text-sm font-bold text-amber-600 block mb-2">{groupName}</span>
                    <div className="space-y-2">
                      {qs.map((q, i) => renderQuestion(q, i, groupName))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Existing Groups Section */}
          {Object.keys(groupStatus.existing).length > 0 && (
            <div className="mb-4">
              <h3 className="text-xs font-bold uppercase text-indigo-500 mb-4 flex items-center gap-2">
                <HiOutlineArrowRight className="w-4 h-4" />
                Importing to Existing Groups
              </h3>
              <div className="space-y-4">
                {Object.entries(groupStatus.existing).map(([groupName, qs]) => (
                  <div key={groupName} className="bg-indigo-500/5 border border-indigo-500/20 rounded-2xl p-4">
                    <span className="text-sm font-bold text-indigo-600 block mb-2">{groupName}</span>
                    <div className="space-y-2">
                      {qs.map((q, i) => renderQuestion(q, i, groupName))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[var(--color-bg-secondary)] border-t border-[var(--color-border)] flex items-center justify-between">
           <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
              <HiOutlineExclamationCircle className="w-4 h-4" />
              This action will update your interview bank and blueprint.
           </div>
           <div className="flex gap-2">
              <button 
                onClick={onCancel}
                disabled={isUpdating}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition"
              >
                Cancel
              </button>
              <button 
                onClick={() => onConfirm(questions)}
                disabled={isUpdating || questions.length === 0}
                className="bg-[var(--color-primary)] text-white px-6 py-2 rounded-xl text-sm font-bold shadow-lg hover:opacity-90 disabled:opacity-40 transition flex items-center gap-2"
              >
                {isUpdating ? "Syncing..." : "Sync to Bank"}
              </button>
           </div>
        </div>
      </div>
    </div>
  );
}
