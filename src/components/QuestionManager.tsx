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
  HiOutlineExclamationCircle,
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
import {
  updateInterview,
  BlueprintRule,
} from "@/lib/actions/interview/actions";
import ConfirmModal from "@/components/ConfirmModal";

const EMPTY_QUESTIONS: Question[] = [];
const EMPTY_BLUEPRINT: BlueprintRule[] = [];

export default function QuestionManager({
  orgId,
  jobId,
  interviewId,
  isLocked,
  initialQuestions = EMPTY_QUESTIONS,
  initialLoading,
  initialBlueprint = EMPTY_BLUEPRINT,
  initialShuffleOptions = false,
}: {
  orgId: string;
  jobId: string;
  interviewId: string;
  isLocked: boolean;
  initialQuestions?: Question[];
  initialLoading?: boolean;
  initialBlueprint?: BlueprintRule[];
  initialShuffleOptions?: boolean;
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
  const [groupId, setGroupId] = useState("");

  // Randomization & Blueprint State
  const [activeTab, setActiveTab] = useState<"questions" | "randomization">("questions");
  const [blueprint, setBlueprint] = useState<BlueprintRule[]>([]);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [isSavingBlueprint, setIsSavingBlueprint] = useState(false);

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

  useEffect(() => {
    setBlueprint(initialBlueprint);
    setShuffleOptions(initialShuffleOptions);
  }, [initialBlueprint, initialShuffleOptions]);

  const handleSaveBlueprint = async () => {
    setIsSavingBlueprint(true);
    const res = await updateInterview(orgId, jobId, interviewId, {
      config: {
        blueprint,
        shuffle_options: shuffleOptions,
      },
    });
    if (res.success) {
      toast.success("Randomization settings saved");
    } else {
      toast.error(res.error ?? "Failed to save randomization settings");
    }
    setIsSavingBlueprint(false);
  };

  const resetForm = () => {
    setType("TEXT");
    setText("");
    setOptions(["", ""]);
    setCorrectAnswers([]);
    setCodeLanguage("python");
    setPoints(10);
    setGroupId("");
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
    setGroupId(q.groupId ?? "");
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
      groupId: groupId.trim(),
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

  // Pre-calculate group counts for blueprint validation
  const groupCounts = questions.reduce((acc, q) => {
    const gid = q.groupId || "untagged";
    acc[gid] = (acc[gid] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const availableGroups = Object.keys(groupCounts).sort();

  return (
    <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 relative overflow-hidden min-h-[400px]">
      {/* Interactive Overlay */}
      {(isUpdating || isSavingBlueprint) && (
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
              {isSavingBlueprint ? "Saving settings..." : "Updating questions..."}
            </span>
          </div>
        </div>
      )}

      {/* Tab Switcher */}
      <div className="flex border-b border-[var(--color-border)] mb-6">
        <button
          onClick={() => setActiveTab("questions")}
          className={`px-4 py-2 text-sm font-medium transition-colors relative ${
            activeTab === "questions"
              ? "text-[var(--color-primary)]"
              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
          }`}
        >
          Questions
          {activeTab === "questions" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-primary)]" />
          )}
        </button>
        <button
          onClick={() => setActiveTab("randomization")}
          className={`px-4 py-2 text-sm font-medium transition-colors relative ${
            activeTab === "randomization"
              ? "text-[var(--color-primary)]"
              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
          }`}
        >
          Randomization
          {activeTab === "randomization" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-primary)]" />
          )}
        </button>
      </div>

      {activeTab === "questions" ? (
        <>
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
                    Group
                  </label>
                  <input
                    type="text"
                    value={groupId}
                    onChange={(e) => setGroupId(e.target.value)}
                    placeholder="e.g., react-basics"
                    className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                  />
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
                        {q.groupId && (
                          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center gap-1">
                            Group: {q.groupId}
                          </span>
                        )}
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
        </>
      ) : (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-text)]">
                Randomization Settings
              </h2>
              <p className="text-sm text-[var(--color-text-secondary)]">
                Define rules to sample questions for each candidate.
              </p>
            </div>
            {!isLocked && (
              <button
                onClick={handleSaveBlueprint}
                disabled={isSavingBlueprint}
                className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary)]/90 transition"
              >
                Save Settings
              </button>
            )}
          </div>

          {/* Shuffling */}
          <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-[var(--color-text)]">Shuffle Options</p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Randomize the order of answers in multiple-choice questions.
                </p>
              </div>
              <button
                disabled={isLocked}
                onClick={() => setShuffleOptions(!shuffleOptions)}
                className={`w-10 h-6 rounded-full transition relative ${
                  shuffleOptions ? "bg-[var(--color-primary)]" : "bg-gray-300"
                }`}
              >
                <div
                  className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition ${
                    shuffleOptions ? "translate-x-4" : ""
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Blueprint Rules */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--color-text)] uppercase tracking-wider">
                Sampling Blueprint
              </h3>
              {!isLocked && (
                <button
                  onClick={() =>
                    setBlueprint((prev) => [...prev, { groupId: "", count: 1 }])
                  }
                  className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                >
                  + Add Rule
                </button>
              )}
            </div>

            <div className="space-y-3">
              {blueprint.length === 0 && (
                <div className="text-center py-8 bg-[var(--color-bg)] rounded-xl border border-dashed border-[var(--color-border)]">
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    No sampling rules defined. All questions will be used.
                  </p>
                </div>
              )}

              {blueprint.map((rule, idx) => {
                const available = groupCounts[rule.groupId] || 0;
                const isInvalid = rule.groupId !== "" && rule.count > available;

                return (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row items-center gap-3 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4"
                  >
                    <div className="flex-1 w-full">
                      <label className="block text-[10px] font-bold text-[var(--color-text-secondary)] uppercase mb-1">
                        From Pool (Group ID)
                      </label>
                      <select
                        disabled={isLocked}
                        value={rule.groupId}
                        onChange={(e) => {
                          const newB = [...blueprint];
                          newB[idx].groupId = e.target.value;
                          setBlueprint(newB);
                        }}
                        className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm rounded-lg px-2 py-1.5 focus:outline-none"
                      >
                        <option value="">Select a group...</option>
                        {availableGroups.map((g) => (
                          <option key={g} value={g}>
                            {g === "untagged" ? "Untagged Questions" : g} ({groupCounts[g]})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-full sm:w-32">
                      <label className="block text-[10px] font-bold text-[var(--color-text-secondary)] uppercase mb-1">
                        Sample Count
                      </label>
                      <input
                        disabled={isLocked}
                        type="number"
                        min={1}
                        value={rule.count}
                        onChange={(e) => {
                          const newB = [...blueprint];
                          newB[idx].count = parseInt(e.target.value) || 0;
                          setBlueprint(newB);
                        }}
                        className={`w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-sm rounded-lg px-2 py-1.5 focus:outline-none ${
                          isInvalid ? "border-red-500 ring-1 ring-red-500" : ""
                        }`}
                      />
                    </div>

                    {!isLocked && (
                      <button
                        onClick={() =>
                          setBlueprint((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="p-2 text-gray-400 hover:text-red-500 transition self-end sm:self-center"
                      >
                        <HiOutlineTrash className="w-5 h-5" />
                      </button>
                    )}

                    {isInvalid && (
                      <div className="w-full text-[10px] text-red-500 font-medium flex items-center gap-1">
                        <HiOutlineExclamationCircle className="w-3 h-3" />
                        Insufficient questions in pool (Available: {available})
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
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
