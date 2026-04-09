"use client";

import { useState, useEffect } from "react";
import { toast } from "react-hot-toast";
import {
  HiOutlineTrash,
  HiOutlinePlus,
  HiOutlinePencil,
  HiOutlineDocumentText,
  HiOutlineCheckCircle,
  HiOutlineCode,
  HiOutlineCheck,
  HiOutlineX,
} from "react-icons/hi";
import QuestionsSkeleton from "./ui/Skeleton/QuestionsSkeleton";
import {
  Question,
  QuestionType,
  listQuestions,
  createQuestion,
  deleteQuestion,
  updateQuestion,
} from "@/lib/actions/question/actions";
import ConfirmModal from "@/components/ConfirmModal";

export default function QuestionManager({
  orgId,
  jobId,
  interviewId,
  isLocked,
  initialQuestions,
  initialLoading,
}: {
  orgId: string;
  jobId: string;
  interviewId: string;
  isLocked: boolean;
  initialQuestions?: Question[];
  initialLoading?: boolean;
}) {
  const [questions, setQuestions] = useState<Question[]>(initialQuestions ?? []);
  const [isLoading, setIsLoading] = useState(initialLoading ?? !initialQuestions);
  const [isUpdating, setIsUpdating] = useState(false);

  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form State
  const [type, setType] = useState<QuestionType>("TEXT");
  const [text, setText] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [correctAnswers, setCorrectAnswers] = useState<string[]>([]);
  const [codeLanguage, setCodeLanguage] = useState("python");
  const [points, setPoints] = useState<number>(10);

  // Confirmation state for deleting questions
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    const res = await listQuestions(orgId, jobId, interviewId);
    if (res.success && res.data) {
      setQuestions(res.data);
    } else {
      toast.error(res.error ?? "Failed to load questions");
    }
    setIsLoading(false);
  };

  useEffect(() => {
    if (initialQuestions !== undefined) {
      setQuestions(initialQuestions);
    }
  }, [initialQuestions]);

  useEffect(() => {
    if (initialLoading !== undefined) {
      setIsLoading(initialLoading);
    }
  }, [initialLoading]);

  useEffect(() => {
    if (initialQuestions === undefined) {
      loadData();
    }
  }, [orgId, jobId, interviewId, initialQuestions]);

  const resetForm = () => {
    setType("TEXT");
    setText("");
    setOptions(["", ""]);
    setCorrectAnswers([]);
    setCodeLanguage("python");
    setPoints(10);
    setIsAdding(false);
    setEditingId(null);
  };

  const handleEdit = (q: Question) => {
    setType(q.type);
    setText(q.text);
    setOptions(q.options ?? ["", ""]);
    setCorrectAnswers(q.correctAnswers ?? []);
    setCodeLanguage(q.codeLanguage ?? "python");
    setPoints(q.points ?? 10);
    setEditingId(q.id);
    setIsAdding(true);
  };

  const handleSave = async () => {
    if (!text.trim()) {
      toast.error("Question text is required");
      return;
    }

    if (type === "MCQ" || type === "MULTI_SELECT") {
      const validOptions = options.filter((o) => o.trim() !== "");
      if (validOptions.length < 2) {
        toast.error("At least two valid options are required");
        return;
      }
      if (correctAnswers.length === 0) {
        toast.error("At least one correct answer must be selected");
        return;
      }
    }

    const payload: Omit<Question, "id"> = {
      type,
      text: text.trim(),
      points: points,
      order: editingId
        ? (questions.find((q) => q.id === editingId)?.order ?? 0)
        : questions.length,
      ...(type === "MCQ" || type === "MULTI_SELECT"
        ? {
            options: options.filter((o) => o.trim() !== ""),
            correctAnswers: correctAnswers,
          }
        : {}),
      ...(type === "CODE" ? { codeLanguage } : {}),
    };

    setIsUpdating(true);
    if (editingId) {
      const res = await updateQuestion(
        orgId,
        jobId,
        interviewId,
        editingId,
        payload,
      );
      if (res.success) {
        toast.success("Question updated");
        resetForm();
        await loadData();
      } else {
        toast.error(res.error ?? "Failed to update");
      }
    } else {
      const res = await createQuestion(orgId, jobId, interviewId, payload);
      if (res.success) {
        toast.success("Question added");
        resetForm();
        await loadData();
      } else {
        toast.error(res.error ?? "Failed to add");
      }
    }
    setIsUpdating(false);
  };

  const requestDelete = (questionId: string) => {
    setConfirmDeleteId(questionId);
  };

  const executeDelete = async () => {
    if (!confirmDeleteId) return;
    setIsUpdating(true);
    const res = await deleteQuestion(
      orgId,
      jobId,
      interviewId,
      confirmDeleteId,
    );
    if (res.success) {
      toast.success("Question deleted");
      await loadData();
    } else {
      toast.error(res.error ?? "Failed to delete");
    }
    setIsUpdating(false);
    setConfirmDeleteId(null);
  };

  const toggleCorrect = (opt: string) => {
    if (type === "MCQ") {
      setCorrectAnswers([opt]);
    } else {
      setCorrectAnswers((prev) =>
        prev.includes(opt) ? prev.filter((a) => a !== opt) : [...prev, opt],
      );
    }
  };

  const updateOption = (idx: number, val: string) => {
    const newOpts = [...options];
    const oldVal = newOpts[idx];
    newOpts[idx] = val;
    setOptions(newOpts);

    if (correctAnswers.includes(oldVal)) {
      setCorrectAnswers((prev) => prev.map((a) => (a === oldVal ? val : a)));
    }
  };

  const removeOption = (idx: number) => {
    const val = options[idx];
    const newOpts = options.filter((_, i) => i !== idx);
    setOptions(newOpts);
    setCorrectAnswers((prev) => prev.filter((a) => a !== val));
  };

  const addOption = () => {
    setOptions((prev) => [...prev, ""]);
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

  return (
    <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 relative overflow-hidden">
      {/* Interactive Overlay */}
      {isUpdating && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--color-bg-secondary)]/60 backdrop-blur-sm transition-all duration-300">
          <div className="flex flex-col items-center gap-2">
            <svg
              className="animate-spin h-8 w-8 text-[var(--color-primary)]"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            <span className="text-xs font-medium text-[var(--color-text-secondary)]">
              Updating questions...
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
        <h2 className="text-lg font-semibold text-[var(--color-text)] flex items-center gap-2">
          <HiOutlineDocumentText className="w-5 h-5 text-[var(--color-primary)]" />
          Interview Questions ({questions.length})
        </h2>
        {!isLocked && (
          <button
            onClick={() => {
              resetForm();
              setIsAdding(true);
            }}
            disabled={isAdding || isLoading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-sm font-medium hover:bg-[var(--color-primary)]/20 disabled:opacity-40 transition"
          >
            <HiOutlinePlus className="w-4 h-4" />
            Add Question
          </button>
        )}
      </div>

      {isAdding && (
        <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-5 mb-6 animate-in fade-in slide-in-from-top-2 duration-300">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                Question Text
              </label>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={3}
                placeholder="Enter the question text..."
                className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                Question Type
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as any)}
                className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none"
              >
                <option value="MCQ">Multiple Choice (Single)</option>
                <option value="MULTI_SELECT">Multiple Choice (Multiple)</option>
                <option value="TEXT">Short/Long Text</option>
                <option value="CODE">Code Implementation</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                Points
              </label>
              <input
                type="number"
                value={points}
                onChange={(e) => setPoints(parseInt(e.target.value))}
                className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none"
              />
            </div>

            {(type === "MCQ" || type === "MULTI_SELECT") && (
              <div className="md:col-span-2 space-y-3">
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">
                  Options & Correct Answer
                </label>
                <div className="space-y-2">
                  {options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <button
                        onClick={() => toggleCorrect(opt)}
                        className={`shrink-0 w-6 h-6 rounded flex items-center justify-center transition border ${
                          correctAnswers.includes(opt)
                            ? "bg-green-500 border-green-600 text-white"
                            : "bg-[var(--color-bg-tertiary)] border-[var(--color-border)] text-transparent"
                        }`}
                      >
                        <HiOutlineCheck className="w-4 h-4" />
                      </button>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => updateOption(i, e.target.value)}
                        className="flex-1 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-1.5 text-sm focus:outline-none"
                      />
                      <button
                        onClick={() => removeOption(i)}
                        className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-500"
                      >
                        <HiOutlineX className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  onClick={addOption}
                  className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                >
                  + Add Option
                </button>
              </div>
            )}

            {type === "CODE" && (
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                  Code Language (e.g., python, javascript, any)
                </label>
                <input
                  type="text"
                  value={codeLanguage}
                  onChange={(e) => setCodeLanguage(e.target.value)}
                  placeholder="python"
                  className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 mt-4">
            <button
              onClick={resetForm}
              className="px-4 py-2 rounded-xl text-sm font-medium text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:bg-[var(--color-bg-tertiary)] transition"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 text-white font-semibold text-sm hover:from-indigo-600 hover:to-violet-700 transition"
            >
              {editingId ? "Save Changes" : "Add Question"}
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <QuestionsSkeleton />
      ) : (
        <>
          {!isAdding && questions.length === 0 && (
            <div className="text-center py-10 bg-[var(--color-bg)] rounded-xl border border-dashed border-[var(--color-border)]">
              <HiOutlineDocumentText className="w-10 h-10 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-30" />
              <p className="text-sm text-[var(--color-text-secondary)] font-medium">
                No questions added yet.
              </p>
            </div>
          )}

          <div className="space-y-3">
            {questions.map((q, i) => (
              <div
                key={q.id}
                className="flex flex-col sm:flex-row sm:items-start sm:justify-between bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 gap-3 hover:shadow-sm transition"
              >
                <div className="w-10 h-10 rounded-lg bg-[var(--color-bg-tertiary)] flex flex-col items-center justify-center shrink-0 text-xs font-semibold text-[var(--color-text-secondary)]">
                  Q{i + 1}
                  <span className="text-[10px] font-normal opacity-70">
                    {q.points ?? 10}pt
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] flex items-center gap-1">
                      {getTypeIcon(q.type)} {q.type}
                    </span>
                    {q.type === "CODE" && (
                      <span className="text-xs text-[var(--color-text-secondary)]">
                        Language: {q.codeLanguage}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium text-[var(--color-text)] whitespace-pre-wrap">
                    {q.text}
                  </p>

                  {(q.type === "MCQ" || q.type === "MULTI_SELECT") &&
                    q.options && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, idx) => {
                          const isCorrect = q.correctAnswers?.includes(opt);
                          return (
                            <div
                              key={idx}
                              className={`text-xs px-3 py-1.5 rounded-lg border transition ${
                                isCorrect
                                  ? "bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400 font-medium"
                                  : "bg-[var(--color-bg-secondary)] border-[var(--color-border)] text-[var(--color-text-secondary)]"
                              }`}
                            >
                              {opt}
                            </div>
                          );
                        })}
                      </div>
                    )}
                </div>

                {!isLocked && (
                  <div className="flex items-center gap-1 self-start sm:self-auto shrink-0">
                    <button
                      onClick={() => handleEdit(q)}
                      className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 rounded-lg transition"
                    >
                      <HiOutlinePencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => requestDelete(q.id)}
                      className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-500 hover:bg-red-500/10 rounded-lg transition"
                    >
                      <HiOutlineTrash className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={confirmDeleteId !== null}
        title="Delete Question?"
        message="Are you sure you want to delete this question? This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        isLoading={isUpdating}
        onConfirm={executeDelete}
        onCancel={() => !isUpdating && setConfirmDeleteId(null)}
      />
    </div>
  );
}
