"use client";

import { useState, useEffect } from "react";
import { HiOutlineTag, HiOutlinePlus, HiOutlineViewGrid, HiOutlineCode, HiOutlineDocumentText, HiOutlineChevronRight, HiOutlineChevronDown, HiOutlineCheckCircle } from "react-icons/hi";
import { listGroups, QuestionGroup } from "@/lib/actions/questionGroup/actions";
import { listQuestions, Question } from "@/lib/actions/question/actions";

interface QuestionTerminalProps {
  orgId: string;
  jobId: string;
  interviewId: string;
  onTagGroup: (groupId: string) => void;
  onTagQuestion: (questionId: string) => void;
  taggedGroupIds: Set<string>;
  taggedQuestionIds: Set<string>;
}

export default function QuestionTerminal({
  orgId,
  jobId,
  interviewId,
  onTagGroup,
  onTagQuestion,
  taggedGroupIds,
  taggedQuestionIds,
}: QuestionTerminalProps) {
  const [groups, setGroups] = useState<QuestionGroup[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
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
  }, [orgId, jobId, interviewId]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const getQuestionsForGroup = (groupId: string) => {
    return questions.filter((q) => q.groupId === groupId);
  };

  if (loading) {
    return (
      <div className="p-4 space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="animate-pulse flex flex-col gap-2">
            <div className="h-10 bg-[var(--color-bg-secondary)] rounded-xl" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-[var(--color-bg)]">
      <div className="p-4 border-b border-[var(--color-border)]">
        <h3 className="text-sm font-bold flex items-center gap-2">
          <HiOutlineViewGrid className="w-4 h-4 text-indigo-500" />
          Question Terminal
        </h3>
        <p className="text-[10px] text-[var(--color-text-secondary)] uppercase font-black tracking-widest mt-1">
          Context Ref Bank
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 custom-scrollbar">
          {groups.map((group) => {
          const groupQuestions = getQuestionsForGroup(group.id);
          const isExpanded = expandedGroups.has(group.id);
          const isGroupTagged = taggedGroupIds.has(group.id);

          return (
            <div key={group.id} className="mb-2">
              {/* Group Row */}
              <div
                className={`flex items-center gap-2 p-2 rounded-xl transition cursor-pointer ${
                  isGroupTagged
                    ? "bg-indigo-500/10 ring-1 ring-indigo-500/30"
                    : "hover:bg-[var(--color-bg-secondary)]"
                }`}
              >
                <button
                  onClick={() => toggleGroup(group.id)}
                  className="p-1 hover:bg-[var(--color-bg-tertiary)] rounded cursor-pointer"
                >
                  {isExpanded ? (
                    <HiOutlineChevronDown className="w-3 h-3" />
                  ) : (
                    <HiOutlineChevronRight className="w-3 h-3" />
                  )}
                </button>

                <div className="flex-1 min-width-0 cursor-pointer" onClick={() => toggleGroup(group.id)}>
                  <p className="text-xs font-bold truncate">{group.name}</p>
                  <p className="text-[9px] opacity-50">{groupQuestions.length} questions</p>
                </div>

                <button
                  onClick={() => onTagGroup(group.id)}
                  className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                    isGroupTagged
                      ? "bg-indigo-500 text-white shadow-lg shadow-indigo-500/20"
                      : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:bg-indigo-500/10 hover:text-indigo-500"
                  }`}
                  title={isGroupTagged ? "Untag Group as Context" : "Tag Entire Group as Context"}
                >
                  <HiOutlineTag className="w-4 h-4" />
                </button>
              </div>

              {/* Questions List */}
              {isExpanded && (
                <div className="ml-6 mt-1 space-y-1 border-l-2 border-[var(--color-border)] pl-1">
                  {groupQuestions.map((q) => {
                    const isQTagged = taggedQuestionIds.has(q.id) || isGroupTagged;
                    return (
                      <div
                        key={q.id}
                        onClick={() => onTagQuestion(q.id)}
                        className={`flex items-center gap-2 p-2 rounded-lg transition-all group cursor-pointer ${
                          isQTagged ? "bg-indigo-500/5 text-indigo-500" : "hover:bg-[var(--color-bg-secondary)]/50"
                        }`}
                      >
                        {q.type === "CODE" ? (
                          <HiOutlineCode className="w-3 h-3 opacity-50 shrink-0" />
                        ) : (
                          <HiOutlineDocumentText className="w-3 h-3 opacity-50 shrink-0" />
                        )}
                        <span className="text-[11px] truncate flex-1">{q.text}</span>
                        <div
                          className={`transition-opacity ${
                            isQTagged ? "opacity-100 text-indigo-500" : "opacity-0 group-hover:opacity-100 text-[var(--color-text-secondary)]"
                          }`}
                        >
                          <HiOutlineCheckCircle className="w-4 h-4" />
                        </div>
                      </div>
                    );
                  })}
                  {groupQuestions.length === 0 && (
                    <p className="text-[10px] p-2 italic opacity-40">No questions in group</p>
                  )}
                </div>
              )}
            </div>
          );
        })}

      </div>
    </div>
  );
}
