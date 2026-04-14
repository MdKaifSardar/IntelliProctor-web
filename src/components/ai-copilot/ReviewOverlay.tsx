"use client";

import { HiOutlineArrowRight, HiOutlinePlusCircle, HiOutlineExclamationCircle } from "react-icons/hi";
import { QuestionGroup } from "@/lib/actions/questionGroup/actions";
import { AIProposedQuestion } from "@/lib/actions/question/actions";

interface ReviewOverlayProps {
  proposedQuestions: AIProposedQuestion[];
  existingGroups: QuestionGroup[];
  onConfirm: () => void;
  onCancel: () => void;
  isUpdating: boolean;
}

export default function ReviewOverlay({ 
  proposedQuestions, 
  existingGroups, 
  onConfirm, 
  onCancel,
  isUpdating 
}: ReviewOverlayProps) {
  // Logic to determine which questions go into existing groups vs new ones
  const groupStatus = proposedQuestions.reduce((acc, q) => {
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-300">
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
              <h3 className="text-xs font-black uppercase text-amber-500 mb-4 flex items-center gap-2">
                <HiOutlinePlusCircle className="w-4 h-4" />
                New Groups to be Created
              </h3>
              <div className="space-y-4">
                {Object.entries(groupStatus.new).map(([groupName, qs]) => (
                  <div key={groupName} className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-4">
                    <span className="text-sm font-bold text-amber-600 block mb-2">{groupName}</span>
                    <div className="space-y-2">
                      {qs.map((q: AIProposedQuestion, i: number) => (
                        <div key={i} className="text-xs text-[var(--color-text)] flex items-start gap-2">
                          <span className="mt-1 opacity-50 shrink-0">•</span>
                          <span>{q.text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Existing Groups Section */}
          {Object.keys(groupStatus.existing).length > 0 && (
            <div className="mb-4">
              <h3 className="text-xs font-black uppercase text-indigo-500 mb-4 flex items-center gap-2">
                <HiOutlineArrowRight className="w-4 h-4" />
                Importing to Existing Groups
              </h3>
              <div className="space-y-4">
                {Object.entries(groupStatus.existing).map(([groupName, qs]) => (
                  <div key={groupName} className="bg-indigo-500/5 border border-indigo-500/20 rounded-2xl p-4">
                    <span className="text-sm font-bold text-indigo-600 block mb-2">{groupName}</span>
                    <div className="space-y-2">
                      {qs.map((q: AIProposedQuestion, i: number) => (
                        <div key={i} className="text-xs text-[var(--color-text)] flex items-start gap-2">
                          <span className="mt-1 opacity-50 shrink-0">•</span>
                          <span>{q.text}</span>
                        </div>
                      ))}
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
                onClick={onConfirm}
                disabled={isUpdating}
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
