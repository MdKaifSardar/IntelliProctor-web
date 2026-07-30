"use client";

import React, { memo, useState } from "react";
import { HiOutlinePencil, HiOutlineTrash, HiOutlineCheckCircle, HiOutlineCode, HiOutlineDocumentText, HiChevronDown, HiChevronUp, HiOutlineBeaker } from "react-icons/hi";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';
import { Question, QuestionType, QuestionDifficulty } from "@/lib/models/question";
import CodeDetailView from "../ui/CodeDetailView";

interface QuestionItemProps {
  question: Question;
  isLocked: boolean;
  onEdit: (q: Question) => void;
  onDelete: (id: string) => void;
}

const diffColors: Record<QuestionDifficulty, string> = {
  easy: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  medium: "bg-amber-500/10 text-amber-600 border-amber-500/20",
  hard: "bg-red-500/10 text-red-600 border-red-500/20"
};

const getTypeIcon = (t: QuestionType) => {
  switch (t) {
    case "MCQ":
    case "MULTI_SELECT":
      return <HiOutlineCheckCircle className="w-5 h-5" />;
    case "CODE":
      return <HiOutlineCode className="w-5 h-5" />;
    case "TEXT":
    default:
      return <HiOutlineDocumentText className="w-5 h-5" />;
  }
};

const MarkdownRenderer = ({ children }: { children: string }) => (
  <ReactMarkdown 
    remarkPlugins={[remarkGfm]}
    components={{
      p: ({ node, ...props }) => <div className="mb-2 last:mb-0" {...props} />,
      code({node, inline, className, children, ...props}: any) {
        const match = /language-(\w+)/.exec(className || "");
        return !inline && match ? (
          <SyntaxHighlighter
            style={vscDarkPlus as any}
            language={match[1]}
            PreTag="div"
            className="rounded-lg shadow-sm my-2"
            customStyle={{ maxWidth: '100%', overflowX: 'auto' }}
            {...props}
          >
            {String(children).replace(/\n$/, "")}
          </SyntaxHighlighter>
        ) : (
          <code className="bg-[var(--color-bg-tertiary)] px-1.5 py-0.5 rounded text-indigo-500 font-mono text-xs" {...props}>
            {children}
          </code>
        );
      }
    }}
  >
    {children}
  </ReactMarkdown>
);

const QuestionItem = memo(({ question, isLocked, onEdit, onDelete }: QuestionItemProps) => {
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <div className="p-4 flex flex-col sm:flex-row gap-4 hover:bg-[var(--color-bg-secondary)] transition group/q">
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center gap-1.5 border border-indigo-500/20 uppercase tracking-tight">
            {getTypeIcon(question.type)} {question.type}
          </span>
          <span className={`text-xs uppercase font-bold px-2.5 py-0.5 rounded-full border ${diffColors[question.difficulty]}`}>
            {question.difficulty}
          </span>
          <span className="text-xs bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-full px-2.5 py-0.5 text-[var(--color-text-secondary)] ml-auto sm:ml-0 font-bold">
            {question.points} pt
          </span>
          
          {question.type === "CODE" && (
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="text-xs font-bold uppercase text-indigo-500 hover:bg-indigo-500/5 px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 border border-indigo-500/10"
            >
              <HiOutlineBeaker className="w-4 h-4" />
              {isExpanded ? "Hide Specs" : "View Specs"}
              {isExpanded ? <HiChevronUp /> : <HiChevronDown />}
            </button>
          )}

          {!isLocked && (
            <div className="ml-auto flex items-center gap-1 opacity-100 sm:opacity-0 group-hover/q:opacity-100 transition shrink-0">
              <button
                onClick={() => onEdit(question)}
                className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 rounded-md transition"
                title="Edit Question"
              >
                <HiOutlinePencil className="w-4 h-4" />
              </button>
              <button
                onClick={() => onDelete(question.id)}
                className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-500 hover:bg-red-500/10 rounded-md transition"
                title="Delete Question"
              >
                <HiOutlineTrash className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="text-sm font-medium text-[var(--color-text)] prose [&_p]:text-sm dark:prose-invert max-w-none min-w-0">
          <MarkdownRenderer>{question.text}</MarkdownRenderer>
        </div>

        {/* MCQ Options Rendering */}
        {(question.type === "MCQ" || question.type === "MULTI_SELECT") && question.options && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
            {question.options.map((opt, idx) => {
              const isCorrect = question.correctAnswers?.includes(opt);
              return (
                <div
                  key={idx}
                  className={`text-xs px-3 py-1.5 rounded-lg border transition break-words ${
                    isCorrect
                      ? "bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400 font-medium"
                      : "bg-[var(--color-bg-secondary)] border-[var(--color-border)] text-[var(--color-text-secondary)]"
                  }`}
                >
                  <div className="text-sm prose dark:prose-invert max-w-none min-w-0 [&_p]:text-sm [&_p]:m-0">
                    <MarkdownRenderer>{opt}</MarkdownRenderer>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* AI Voice Interview Rubric & Prompt Card Display */}
        {(question.rubric?.key_concepts?.length ?? 0) > 0 && (
          <div className="mt-3 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-secondary)] uppercase tracking-wide">
                <HiOutlineDocumentText className="w-4 h-4 text-[var(--color-primary)]" />
                Key Concept Rubric ({question.rubric?.key_concepts?.length} Concepts)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {question.rubric?.key_concepts?.map((concept, idx) => (
                <div
                  key={idx}
                  className="bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-lg p-2.5 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold text-[var(--color-text)]">
                    <span>{concept.name}</span>
                    <span className="text-[10px] bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-1.5 py-0.5 text-[var(--color-primary)] font-mono">
                      {concept.weight}%
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--color-text-secondary)] leading-relaxed">
                    {concept.criteria}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AI Voice Visual Code Card Preview */}
        {(question.prompt_card?.content || (question as any).promptCard?.content) && (
          <div className="mt-3 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl p-3 space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-secondary)] uppercase tracking-wide">
              <HiOutlineCode className="w-4 h-4 text-[var(--color-primary)]" />
              Visual Code Reference Card (Candidate Screen)
            </span>
            <SyntaxHighlighter
              style={vscDarkPlus as any}
              language="python"
              PreTag="div"
              className="rounded-lg shadow-sm font-mono text-xs my-0"
              customStyle={{ maxWidth: "100%", overflowX: "auto", margin: 0 }}
            >
              {question.prompt_card?.content || (question as any).promptCard?.content || ""}
            </SyntaxHighlighter>
          </div>
        )}

        {/* Coding Specs Rendering for Standard Web Assessments */}
        {question.type === "CODE" && !question.rubric && isExpanded && (
          <div className="mt-4">
            <CodeDetailView 
              languages={question.languages}
              starterCodes={question.starterCodes}
              solutions={question.solutions}
              publicTestCases={question.publicTestCases}
              hiddenTestCases={question.hiddenTestCases}
              signatures={question.signatures}
              constraints={question.constraints}
              size="base"
            />
          </div>
        )}
      </div>
    </div>
  );
}, (prev, next) => {
  return prev.question.id === next.question.id && 
         prev.question.text === next.question.text &&
         prev.question.difficulty === next.question.difficulty &&
         prev.question.type === next.question.type &&
         prev.isLocked === next.isLocked &&
         prev.question.points === next.question.points &&
         JSON.stringify(prev.question.rubric) === JSON.stringify(next.question.rubric) &&
         JSON.stringify(prev.question.prompt_card) === JSON.stringify(next.question.prompt_card) &&
         JSON.stringify(prev.question.languages) === JSON.stringify(next.question.languages) &&
         JSON.stringify(prev.question.signatures) === JSON.stringify(next.question.signatures) &&
         JSON.stringify(prev.question.publicTestCases) === JSON.stringify(next.question.publicTestCases) &&
         JSON.stringify(prev.question.hiddenTestCases) === JSON.stringify(next.question.hiddenTestCases) &&
         JSON.stringify(prev.question.solutions) === JSON.stringify(next.question.solutions);
});

QuestionItem.displayName = "QuestionItem";

export default QuestionItem;
