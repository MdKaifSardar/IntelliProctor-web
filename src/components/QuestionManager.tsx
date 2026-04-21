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
  HiOutlineCollection,
  HiOutlineSparkles
} from "react-icons/hi";
import QuestionsSkeleton from "./ui/Skeleton/QuestionsSkeleton";
import {
  listQuestions,
  createQuestion,
  deleteQuestion,
  updateQuestion,
} from "@/lib/actions/question/actions";
import { createGroup, deleteGroup, updateGroup } from "@/lib/actions/questionGroup/actions";
import { Question, QuestionType, QuestionDifficulty } from "@/lib/models/question";
import { QuestionGroup } from "@/lib/models/group";
import {
  updateInterview,
  BlueprintRule,
} from "@/lib/actions/interview/actions";
import ConfirmModal from "@/components/ConfirmModal";
import CoPilotChat from "./ai-copilot/CoPilotChat";
import ReviewOverlay from "./ai-copilot/ReviewOverlay";
import { bulkCreateQuestionsAndGroups } from "@/lib/actions/question/actions";
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/cjs/styles/prism';

const EMPTY_QUESTIONS: Question[] = [];
const EMPTY_GROUPS: QuestionGroup[] = [];
const EMPTY_BLUEPRINT: BlueprintRule[] = [];

const difficultyRank: Record<QuestionDifficulty, number> = {
  easy: 1,
  medium: 2,
  hard: 3
};

const diffColors: Record<QuestionDifficulty, string> = {
  easy: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
  medium: "bg-amber-500/10 text-amber-600 border-amber-500/20",
  hard: "bg-red-500/10 text-red-600 border-red-500/20"
};

const SUPPORTED_LANGUAGES = [
  { id: "cpp", name: "C++" },
  { id: "python", name: "Python" },
  { id: "javascript", name: "JavaScript" },
  { id: "java", name: "Java" },
  { id: "go", name: "Go" },
];

export default function QuestionManager({
  orgId,
  jobId,
  interviewId,
  isLocked,
  initialQuestions = EMPTY_QUESTIONS,
  initialGroups = EMPTY_GROUPS,
  initialLoading,
  initialBlueprint = EMPTY_BLUEPRINT,
  initialShuffleOptions = false,
}: {
  orgId: string;
  jobId: string;
  interviewId: string;
  isLocked: boolean;
  initialQuestions?: Question[];
  initialGroups?: QuestionGroup[];
  initialLoading?: boolean;
  initialBlueprint?: BlueprintRule[];
  initialShuffleOptions?: boolean;
}) {
  const [questions, setQuestions] = useState<Question[]>(initialQuestions ?? []);
  const [groups, setGroups] = useState<QuestionGroup[]>(initialGroups ?? []);
  const [isLoading, setIsLoading] = useState(initialLoading ?? (!initialQuestions || !initialGroups));
  const [isUpdating, setIsUpdating] = useState(false);

  // Group Form State
  const [isAddingGroup, setIsAddingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");

  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editGroupName, setEditGroupName] = useState("");

  // Question Form State
  const [isAddingToGroup, setIsAddingToGroup] = useState<string | null>(null); // groupId
  const [editingId, setEditingId] = useState<string | null>(null);

  const [type, setType] = useState<QuestionType>("TEXT");
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>("medium");
  const [text, setText] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [correctAnswers, setCorrectAnswers] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>(["cpp"]);
  const [starterCodes, setStarterCodes] = useState<Record<string, string>>({});
  const [solutions, setSolutions] = useState<Record<string, string>>({});
  const [selectedEditingLang, setSelectedEditingLang] = useState("cpp");
  const [publicTestCases, setPublicTestCases] = useState<{input: string, output: string}[]>([]);
  const [hiddenTestCases, setHiddenTestCases] = useState<{input: string, output: string}[]>([]);
  const [points, setPoints] = useState<number>(10);

  // Randomization & Blueprint State
  const [activeTab, setActiveTab] = useState<"questions" | "randomization">("questions");
  const [blueprint, setBlueprint] = useState<BlueprintRule[]>([]);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [isSavingBlueprint, setIsSavingBlueprint] = useState(false);
  
  // AI Co-Pilot State
  const [proposedAIQuestions, setProposedAIQuestions] = useState<any[]>([]);
  const [showReviewOverlay, setShowReviewOverlay] = useState(false);
  const [selectedAIQuestions, setSelectedAIQuestions] = useState<any[]>([]);
  const [selectedSTexts, setSelectedSTexts] = useState<Set<string>>(new Set());

  const [confirmDeleteQId, setConfirmDeleteQId] = useState<string | null>(null);
  const [confirmDeleteGId, setConfirmDeleteGId] = useState<string | null>(null);

  // Sync Signal for independent components (like the sidebar)
  const [refreshSignal, setRefreshSignal] = useState(0);

  const loadData = async () => {
    setIsLoading(true);
    const [qRes, gRes] = await Promise.all([
        listQuestions(orgId, jobId, interviewId),
        import("@/lib/actions/questionGroup/actions").then(m => m.listGroups(orgId, jobId, interviewId))
    ]);

    if (qRes.success && qRes.data) setQuestions(qRes.data);
    else toast.error(qRes.error ?? "Failed to load questions");

    if (gRes.success && gRes.data) setGroups(gRes.data);
    else toast.error(gRes.error ?? "Failed to load groups");

    setRefreshSignal(prev => prev + 1);
    setIsLoading(false);
  };

  useEffect(() => {
    if (initialQuestions !== undefined) setQuestions(initialQuestions);
    if (initialGroups !== undefined) setGroups(initialGroups);
    if (initialLoading !== undefined) setIsLoading(initialLoading);
  }, [initialQuestions, initialGroups, initialLoading]);

  useEffect(() => {
    setBlueprint(initialBlueprint);
    setShuffleOptions(initialShuffleOptions);
  }, [initialBlueprint, initialShuffleOptions]);

  const handleSaveBlueprint = async () => {
    setIsSavingBlueprint(true);
    const sanitized = blueprint.filter(rule => {
      const avail = questions.filter(q => q.groupId === rule.groupId).length;
      return rule.count > 0 && avail >= rule.count;
    });

    const res = await updateInterview(orgId, jobId, interviewId, {
      config: {
        blueprint: sanitized,
        shuffle_options: shuffleOptions,
      },
    });
    if (res.success) {
      toast.success("Randomization settings saved");
      setBlueprint(sanitized);
    } else {
      toast.error(res.error ?? "Failed to save randomization settings");
    }
    setIsSavingBlueprint(false);
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) {
      toast.error("Group name is required");
      return;
    }
    setIsUpdating(true);
    const res = await createGroup(orgId, jobId, interviewId, newGroupName, groups.length);
    if (res.success && res.data) {
      toast.success("Group created");
      const newGroup: QuestionGroup = {
        id: res.data.id,
        name: newGroupName.trim(),
        order: groups.length
      };
      setGroups(prev => [...prev, newGroup]);
      setNewGroupName("");
      setIsAddingGroup(false);
    } else {
      toast.error(res.error ?? "Failed to create group");
    }
    setIsUpdating(false);
  };

  const handleEditGroupClick = (group: QuestionGroup) => {
    setEditingGroupId(group.id);
    setEditGroupName(group.name);
  };

  const handleSaveGroupName = async (groupId: string) => {
    const trimmed = editGroupName.trim();
    if (!trimmed) {
      toast.error("Group name cannot be empty");
      return;
    }
    const targetGroup = groups.find(g => g.id === groupId);
    if (trimmed === targetGroup?.name) {
      setEditingGroupId(null);
      return;
    }

    setIsUpdating(true);
    const res = await updateGroup(orgId, jobId, interviewId, groupId, { name: trimmed });
    if (res.success) {
      toast.success("Group renamed");
      setGroups(prev => prev.map(g => g.id === groupId ? { ...g, name: trimmed } : g));
      setEditingGroupId(null);
    } else {
      toast.error(res.error ?? "Failed to rename group");
    }
    setIsUpdating(false);
  };

  const executeDeleteGroup = async () => {
      if (!confirmDeleteGId) return;
      setIsUpdating(true);
      const res = await deleteGroup(orgId, jobId, interviewId, confirmDeleteGId);
      if (res.success) {
          toast.success("Group deleted");
          setGroups(prev => prev.filter(g => g.id !== confirmDeleteGId));
          setQuestions(prev => prev.filter(q => q.groupId !== confirmDeleteGId));
          setBlueprint(prev => prev.filter(b => b.groupId !== confirmDeleteGId));
      } else {
          toast.error(res.error ?? "Failed to delete group");
      }
      setIsUpdating(false);
      setConfirmDeleteGId(null);
  }

  const resetForm = () => {
    setType("TEXT");
    setDifficulty("medium");
    setText("");
    setOptions(["", ""]);
    setCorrectAnswers([]);
    setLanguages(["cpp"]);
    setStarterCodes({});
    setSolutions({});
    setSelectedEditingLang("cpp");
    setPublicTestCases([]);
    setHiddenTestCases([]);
    setPoints(10);
    setIsAddingToGroup(null);
    setEditingId(null);
  };

  const handleEdit = (q: Question) => {
    setType(q.type);
    setDifficulty(q.difficulty ?? "medium");
    setText(q.text);
    setOptions(q.options ?? ["", ""]);
    setCorrectAnswers(q.correctAnswers ?? []);
    setLanguages(q.languages ?? ["cpp"]);
    setStarterCodes(q.starterCodes ?? {});
    setSolutions(q.solutions ?? {});
    setSelectedEditingLang(q.languages?.[0] ?? "cpp");
    setPublicTestCases(q.publicTestCases ?? []);
    setHiddenTestCases(q.hiddenTestCases ?? []);
    setPoints(q.points ?? 10);
    setEditingId(q.id);
    setIsAddingToGroup(q.groupId);
  };

  const handleSaveQuestion = async () => {
    if (!text.trim()) {
      toast.error("Question text is required");
      return;
    }

    if (!isAddingToGroup) {
      toast.error("Group ID is required");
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

    if (type === "CODE") {
      if (!languages || languages.length === 0) {
        toast.error("At least one coding language must be selected");
        return;
      }
      for (const lang of languages) {
        if (!starterCodes[lang]?.trim()) {
           toast.error(`Please provide starter code for ${lang}`);
           setSelectedEditingLang(lang);
           return;
        }
      }
    }

    const payload: Omit<Question, "id"> = {
      type,
      difficulty,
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
      ...(type === "CODE" 
        ? { 
            languages,
            starterCodes: Object.fromEntries(
              Object.entries(starterCodes).filter(([lang]) => languages.includes(lang))
            ),
            solutions: Object.fromEntries(
              Object.entries(solutions).filter(([lang]) => languages.includes(lang))
            ),
            publicTestCases,
            hiddenTestCases,
          } 
        : {}),
      groupId: isAddingToGroup,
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
        setQuestions(prev => prev.map(q => q.id === editingId ? { ...q, ...payload } as Question : q));
        resetForm();
      } else {
        toast.error(res.error ?? "Failed to update");
      }
    } else {
      const res = await createQuestion(orgId, jobId, interviewId, payload);
      if (res.success && res.data) {
        toast.success("Question added");
        const newQuestion: Question = { id: res.data.id, ...payload } as Question;
        setQuestions(prev => [...prev, newQuestion]);
        resetForm();
      } else {
        toast.error(res.error ?? "Failed to add");
      }
    }
    setIsUpdating(false);
  };

  const executeDeleteQuestion = async () => {
    if (!confirmDeleteQId) return;
    setIsUpdating(true);
    const res = await deleteQuestion(
      orgId,
      jobId,
      interviewId,
      confirmDeleteQId,
    );
    if (res.success) {
      toast.success("Question deleted");
      setQuestions(prev => prev.filter(q => q.id !== confirmDeleteQId));
    } else {
      toast.error(res.error ?? "Failed to delete");
    }
    setIsUpdating(false);
    setConfirmDeleteQId(null);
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

  // AI Commit Handlers
  const handleAICommit = async (proposed: any[]) => {
    setProposedAIQuestions(proposed);
    setShowReviewOverlay(true);
  };

  const handleToggleSelection = (q: any, isSelected: boolean) => {
    if (isSelected) {
      setSelectedAIQuestions(prev => [...prev, q]);
      setSelectedSTexts(prev => new Set(prev).add(q.text));
    } else {
      setSelectedAIQuestions(prev => prev.filter(item => item.text !== q.text));
      setSelectedSTexts(prev => {
        const next = new Set(prev);
        next.delete(q.text);
        return next;
      });
    }
  };

  const handleRemoveFromReview = (questionText: string) => {
    // 1. Remove from Review Modal list
    setProposedAIQuestions(prev => prev.filter(q => q.text !== questionText));
    // 2. Deselect in the Chat
    setSelectedAIQuestions(prev => prev.filter(item => item.text !== questionText));
    setSelectedSTexts(prev => {
       const next = new Set(prev);
       next.delete(questionText);
       return next;
    });
  };

  const handleConfirmSync = async (questionsToSync: any[]) => {
    setIsUpdating(true);
    const res = await bulkCreateQuestionsAndGroups(orgId, jobId, interviewId, questionsToSync);
    
    if (res.success) {
        toast.success(`Successfully imported ${res.data?.createdQuestions} questions!`);
        setShowReviewOverlay(false);
        setProposedAIQuestions([]);
        
        // Clear successfully synced items from selection
        const syncedTexts = new Set(questionsToSync.map(q => q.text));
        setSelectedAIQuestions(prev => prev.filter(q => !syncedTexts.has(q.text)));
        setSelectedSTexts(prev => {
            const next = new Set(prev);
            syncedTexts.forEach(t => next.delete(t));
            return next;
        });

        setRefreshSignal(prev => prev + 1);
        // Reload questions to reflect changes in the UI
        loadData();
    } else {
        toast.error(res.error ?? "Failed to sync questions");
    }
    setIsUpdating(false);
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

  const renderQuestionForm = (groupId: string, targetQuestionId: string | null = null) => {
    // Only render if we are interacting with THIS specific slot
    if (isAddingToGroup !== groupId) return null;
    if (editingId !== targetQuestionId) return null;

    return (
      <div className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-5 shadow-sm animate-in fade-in zoom-in-95 duration-200 ${targetQuestionId ? "my-2 mx-2" : "mt-4 mx-4 mb-2"}`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
          <div className="sm:col-span-2">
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
              className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
            >
              <option value="MCQ">Multiple Choice (Single)</option>
              <option value="MULTI_SELECT">Multiple Choice (Multiple)</option>
              <option value="TEXT">Short/Long Text</option>
              <option value="CODE">Code Implementation</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
              Difficulty
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as any)}
              className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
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
              className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
            />
          </div>

          {(type === "MCQ" || type === "MULTI_SELECT") && (
            <div className="sm:col-span-2 space-y-3 pt-2">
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
                          : "bg-[var(--color-bg-tertiary)] border-[var(--color-border)] text-transparent hover:border-gray-400"
                      }`}
                    >
                      <HiOutlineCheck className="w-4 h-4" />
                    </button>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => updateOption(i, e.target.value)}
                      className="flex-1 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                    />
                    <button
                      onClick={() => removeOption(i)}
                      className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-500 transition"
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
            <div className="sm:col-span-2 space-y-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-2 uppercase tracking-wide">
                  Enabled Languages
                </label>
                <div className="flex flex-wrap gap-2">
                  {SUPPORTED_LANGUAGES.map((lang) => {
                    const isSelected = languages.includes(lang.id);
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => {
                          setLanguages(prev => 
                            isSelected 
                              ? prev.filter(l => l !== lang.id)
                              : [...prev, lang.id]
                          );
                          // Auto-select the first available if current is removed
                          if (isSelected && selectedEditingLang === lang.id) {
                            setSelectedEditingLang(languages.find(l => l !== lang.id) || "cpp");
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${
                          isSelected
                            ? "bg-[var(--color-primary)] border-[var(--color-primary)] text-white shadow-sm"
                            : "bg-[var(--color-bg-secondary)] border-[var(--color-border)] text-[var(--color-text-secondary)] hover:border-gray-400"
                        }`}
                      >
                        {lang.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {languages.length > 0 && (
                <div className="space-y-4 animate-in slide-in-from-top-2 duration-200">
                  <div className="flex border-b border-[var(--color-border)]">
                    {SUPPORTED_LANGUAGES.filter(l => languages.includes(l.id)).map((lang) => (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => setSelectedEditingLang(lang.id)}
                        className={`px-4 py-2 text-xs font-semibold transition-colors relative ${
                          selectedEditingLang === lang.id
                            ? "text-[var(--color-text)]"
                            : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
                        }`}
                      >
                        {lang.name}
                        {selectedEditingLang === lang.id && (
                          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-primary)]" />
                        )}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                        Starter Code ({SUPPORTED_LANGUAGES.find(l => l.id === selectedEditingLang)?.name})
                      </label>
                      <textarea
                        value={starterCodes[selectedEditingLang] || ""}
                        onChange={(e) => setStarterCodes(prev => ({ ...prev, [selectedEditingLang]: e.target.value }))}
                        rows={6}
                        placeholder={selectedEditingLang === "python" ? "def solution():\n  pass" : "void solution() {\n\n}"}
                        className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                        Reference Solution ({SUPPORTED_LANGUAGES.find(l => l.id === selectedEditingLang)?.name})
                      </label>
                      <textarea
                        value={solutions[selectedEditingLang] || ""}
                        onChange={(e) => setSolutions(prev => ({ ...prev, [selectedEditingLang]: e.target.value }))}
                        rows={6}
                        placeholder="Complete working code..."
                        className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Public Test Cases */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">
                    Public Test Cases (Sample Tests)
                  </label>
                  <button
                    onClick={() => setPublicTestCases([...publicTestCases, { input: "", output: "" }])}
                    className="text-[var(--color-primary)] hover:underline text-xs flex items-center gap-1"
                  >
                    <HiOutlinePlus className="w-3 h-3" /> Add Case
                  </button>
                </div>
                <div className="space-y-2">
                  {publicTestCases.map((tc, i) => (
                    <div key={i} className="flex gap-2 items-start">
                      <textarea
                        placeholder="Input"
                        value={tc.input}
                        onChange={(e) => {
                          const next = [...publicTestCases];
                          next[i].input = e.target.value;
                          setPublicTestCases(next);
                        }}
                        className="flex-1 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-2 py-1.5 text-xs font-mono resize-none h-16"
                      />
                      <textarea
                        placeholder="Expected Output"
                        value={tc.output}
                        onChange={(e) => {
                          const next = [...publicTestCases];
                          next[i].output = e.target.value;
                          setPublicTestCases(next);
                        }}
                        className="flex-1 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-2 py-1.5 text-xs font-mono resize-none h-16"
                      />
                      <button 
                        onClick={() => setPublicTestCases(publicTestCases.filter((_, idx) => idx !== i))}
                        className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-500"
                      >
                        <HiOutlineTrash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hidden Test Cases */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">
                    Hidden Test Cases (Grading Engine Only)
                  </label>
                  <button
                    onClick={() => setHiddenTestCases([...hiddenTestCases, { input: "", output: "" }])}
                    className="text-[var(--color-primary)] hover:underline text-xs flex items-center gap-1"
                  >
                    <HiOutlinePlus className="w-3 h-3" /> Add Case
                  </button>
                </div>
                <div className="space-y-2">
                  {hiddenTestCases.map((tc, i) => (
                    <div key={i} className="flex gap-2 items-start">
                      <textarea
                        placeholder="Input"
                        value={tc.input}
                        onChange={(e) => {
                          const next = [...hiddenTestCases];
                          next[i].input = e.target.value;
                          setHiddenTestCases(next);
                        }}
                        className="flex-1 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-2 py-1.5 text-xs font-mono resize-none h-16"
                      />
                      <textarea
                        placeholder="Expected Output"
                        value={tc.output}
                        onChange={(e) => {
                          const next = [...hiddenTestCases];
                          next[i].output = e.target.value;
                          setHiddenTestCases(next);
                        }}
                        className="flex-1 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-2 py-1.5 text-xs font-mono resize-none h-16"
                      />
                      <button 
                        onClick={() => setHiddenTestCases(hiddenTestCases.filter((_, idx) => idx !== i))}
                        className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-500"
                      >
                        <HiOutlineTrash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>


            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-[var(--color-border)]">
          <button
            onClick={resetForm}
            className="px-4 py-2 rounded-xl text-sm font-medium text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:bg-[var(--color-bg-tertiary)] transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSaveQuestion}
            className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold text-sm hover:opacity-90 transition shadow-sm"
          >
            {editingId ? "Save Changes" : "Save Question"}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-6 relative overflow-hidden min-h-[400px]">
      {/* Interactive Overlay */}
      {(isUpdating || isSavingBlueprint) && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[var(--color-bg-secondary)]/60 backdrop-blur-sm transition-all duration-300">
          <div className="flex flex-col items-center gap-2">
            <svg
              className="animate-spin h-8 w-8 text-[var(--color-primary)]"
              viewBox="0 0 24 24"
              fill="none"
            >
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span className="text-xs font-medium text-[var(--color-text-secondary)]">
              {isSavingBlueprint ? "Saving settings..." : "Updating..."}
            </span>
          </div>
        </div>
      )}

      {/* Tab Switcher */}
      <div className="flex border-b border-[var(--color-border)] mb-6 overflow-x-auto">
        <button
          onClick={() => setActiveTab("questions")}
          className={`flex-shrink-0 px-4 py-2 text-sm font-medium transition-colors relative ${
            activeTab === "questions"
              ? "text-[var(--color-primary)]"
              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
          }`}
        >
          Interview Sections
          {activeTab === "questions" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-primary)]" />
          )}
        </button>
        <button
          onClick={() => setActiveTab("randomization")}
          className={`flex-shrink-0 px-4 py-2 text-sm font-medium transition-colors relative ${
            activeTab === "randomization"
              ? "text-[var(--color-primary)]"
              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
          }`}
        >
          Randomization Blueprint
          {activeTab === "randomization" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-primary)]" />
          )}
        </button>
        <button
          onClick={() => setActiveTab("ai-copilot" as any)}
          className={`flex-shrink-0 px-4 py-2 text-sm font-medium transition-colors relative ${
            (activeTab as any) === "ai-copilot"
              ? "text-[var(--color-primary)]"
              : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
          }`}
        >
          <div className="flex items-center gap-1.5">
            <HiOutlineSparkles className="w-4 h-4" />
            AI Co-Pilot
          </div>
          {(activeTab as any) === "ai-copilot" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-primary)]" />
          )}
        </button>
      </div>

      {showReviewOverlay && (
        <ReviewOverlay 
            proposedQuestions={proposedAIQuestions}
            existingGroups={groups}
            onConfirm={handleConfirmSync} // now receives final list
            onRemove={handleRemoveFromReview}
            onCancel={() => setShowReviewOverlay(false)}
            isUpdating={isUpdating}
        />
      )}

      {activeTab === "questions" ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-text)] flex items-center gap-2">
                <HiOutlineCollection className="w-5 h-5 text-[var(--color-primary)]" />
                Question Groups
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] mt-1">Organize your interview questions into structured pools.</p>
            </div>
            {!isLocked && (
              <button
                onClick={() => setIsAddingGroup(true)}
                disabled={isAddingGroup || isLoading}
                className="inline-flex justify-center items-center gap-2 px-4 py-2 rounded-xl bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] text-sm font-medium hover:bg-[var(--color-bg-tertiary)] disabled:opacity-40 transition shadow-sm w-full sm:w-auto"
              >
                <HiOutlinePlus className="w-4 h-4" />
                Add Section Map
              </button>
            )}
          </div>

          {isAddingGroup && (
            <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 mb-6 shadow-sm flex flex-col sm:flex-row sm:items-center gap-3 animate-in fade-in slide-in-from-top-2">
              <input 
                type="text"
                autoFocus
                value={newGroupName}
                onChange={e => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleCreateGroup();
                  if (e.key === "Escape") setIsAddingGroup(false);
                }}
                placeholder="Name of the new group (e.g., Code Algorithms)"
                className="flex-1 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] text-sm rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
              />
              <div className="flex gap-2 w-full sm:w-auto">
                <button onClick={handleCreateGroup} className="flex-1 sm:flex-none bg-[var(--color-primary)] text-white px-4 py-2 rounded-lg text-sm font-medium shadow-sm hover:opacity-90 transition">
                  Create
                </button>
                <button onClick={() => setIsAddingGroup(false)} className="flex-1 sm:flex-none px-3 py-2 text-[var(--color-text-secondary)] border border-[var(--color-border)] bg-[var(--color-bg)] hover:bg-[var(--color-bg-secondary)] rounded-lg text-sm transition">
                  Cancel
                </button>
              </div>
            </div>
          )}

          {isLoading ? (
            <QuestionsSkeleton />
          ) : (
            <div className="space-y-6">
              {groups.length === 0 && !isAddingGroup && (
                <div className="text-center py-12 bg-[var(--color-bg)] rounded-xl border border-dashed border-[var(--color-border)] mx-auto max-w-lg">
                  <HiOutlineCollection className="w-12 h-12 text-[var(--color-text-secondary)] mx-auto mb-3 opacity-30" />
                  <p className="text-sm font-medium text-[var(--color-text)] mb-1">No groups found.</p>
                  <p className="text-xs text-[var(--color-text-secondary)]">Start by creating a group pool first to add questions.</p>
                </div>
              )}

              {groups.map((group) => {
                const groupQuestions = questions
                  .filter(q => q.groupId === group.id)
                  .sort((a, b) => difficultyRank[a.difficulty] - difficultyRank[b.difficulty] || a.order - b.order);

                return (
                  <div key={group.id} className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl overflow-hidden shadow-sm">
                    {/* Header */}
                    <div className="bg-[var(--color-bg-tertiary)] px-4 py-3 sm:px-5 border-b border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        {editingGroupId === group.id ? (
                          <div className="flex items-center gap-2 flex-1 animate-in fade-in zoom-in-95">
                            <input 
                              type="text"
                              autoFocus
                              value={editGroupName}
                              onChange={e => setEditGroupName(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === "Enter") handleSaveGroupName(group.id);
                                if (e.key === "Escape") setEditingGroupId(null);
                              }}
                              className="w-full sm:max-w-[250px] bg-[var(--color-bg)] border border-[var(--color-primary)] text-[var(--color-text)] font-semibold text-sm rounded-lg px-2 py-1 outline-none ring-2 ring-[var(--color-primary)]/20"
                            />
                            <button onClick={() => handleSaveGroupName(group.id)} className="p-1 rounded bg-[var(--color-primary)]/10 text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 transition">
                              <HiOutlineCheck className="w-4 h-4" />
                            </button>
                            <button onClick={() => setEditingGroupId(null)} className="p-1 rounded bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)] hover:text-red-500 transition">
                              <HiOutlineX className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <h3 className="font-semibold text-[var(--color-text)] truncate" title={group.name}>{group.name}</h3>
                            <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[var(--color-bg-secondary)] text-[var(--color-text-secondary)] border border-[var(--color-border)] transition-colors">
                              {groupQuestions.length} Questions
                            </span>
                          </>
                        )}
                      </div>
                      
                      {!isLocked && editingGroupId !== group.id && (
                         <div className="flex items-center gap-1 sm:gap-2 self-start sm:self-auto shrink-0">
                             <button
                               onClick={() => { resetForm(); setIsAddingToGroup(group.id); }}
                               className="text-xs font-medium text-[var(--color-primary)] bg-[var(--color-primary)]/10 hover:bg-[var(--color-primary)]/20 px-3 py-1.5 rounded-lg transition"
                             >
                               + Add Question
                             </button>
                             <button onClick={() => handleEditGroupClick(group)} className="text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 p-1.5 rounded-lg transition" title="Rename Group">
                                <HiOutlinePencil className="w-4 h-4" />
                             </button>
                             <button onClick={() => setConfirmDeleteGId(group.id)} className="text-[var(--color-text-secondary)] hover:text-red-500 hover:bg-red-500/10 p-1.5 rounded-lg transition" title="Delete Group">
                                <HiOutlineTrash className="w-4 h-4" />
                             </button>
                         </div>
                      )}
                    </div>

                    {/* Form for ADDING a new question to this group */}
                    {renderQuestionForm(group.id, null)}

                    {/* Question List */}
                    {groupQuestions.length === 0 ? (
                       isAddingToGroup !== group.id && (
                        <div className="p-6 text-center text-[var(--color-text-secondary)] text-sm italic opacity-70">
                          Empty Group. Add a question above.
                        </div>
                       )
                    ) : (
                      <div className="divide-y divide-[var(--color-border)]">
                        {groupQuestions.map((q) => {
                          // Inline editing replacement rendering
                          if (editingId === q.id) {
                            return <div key={q.id}>{renderQuestionForm(group.id, q.id)}</div>;
                          }

                          return (
                            <div key={q.id} className="p-4 flex flex-col sm:flex-row gap-4 hover:bg-[var(--color-bg-secondary)] transition group/q">
                              <div className="flex-1 min-w-0">
                                  <div className="flex flex-wrap items-center gap-2 mb-2">
                                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-500 flex items-center gap-1 border border-indigo-500/20">
                                          {getTypeIcon(q.type)} {q.type}
                                      </span>
                                      <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${diffColors[q.difficulty]}`}>
                                          {q.difficulty}
                                      </span>
                                      {q.type === "CODE" && (
                                      <span className="text-[10px] text-[var(--color-text-secondary)] border border-[var(--color-border)] rounded-full px-2 py-0.5 font-medium">L: {q.languages?.join(", ")}</span>
                                      )}
                                      <span className="text-[10px] bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-full px-2 py-0.5 text-[var(--color-text-secondary)] ml-auto sm:ml-0 font-bold">{q.points} pt</span>
                                  </div>
                                  <div className="text-sm font-medium text-[var(--color-text)] prose [&_p]:text-sm dark:prose-invert max-w-none min-w-0">
                                      <ReactMarkdown 
                                        remarkPlugins={[remarkGfm]}
                                        components={{
                                          code({node, inline, className, children, ref, ...props}: any) {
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
                                        {q.text}
                                      </ReactMarkdown>
                                   </div>
                                  
                                  {(q.type === "MCQ" || q.type === "MULTI_SELECT") && q.options && (
                                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                          {q.options.map((opt, idx) => {
                                          const isCorrect = q.correctAnswers?.includes(opt);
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
                                                  <ReactMarkdown 
                                                    remarkPlugins={[remarkGfm]}
                                                    components={{
                                                      code({node, inline, className, children, ref, ...props}: any) {
                                                        const match = /language-(\w+)/.exec(className || "");
                                                        return !inline && match ? (
                                                          <SyntaxHighlighter
                                                            style={vscDarkPlus as any}
                                                            language={match[1]}
                                                            PreTag="div"
                                                            className="rounded-md shadow-sm my-1"
                                                            customStyle={{ maxWidth: '100%', overflowX: 'auto' }}
                                                            {...props}
                                                          >
                                                            {String(children).replace(/\n$/, "")}
                                                          </SyntaxHighlighter>
                                                        ) : (
                                                          <code className="bg-indigo-500/10 px-1 py-0.5 rounded text-indigo-500 font-mono text-[10px]" {...props}>
                                                            {children}
                                                          </code>
                                                        );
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
                              </div>

                              {!isLocked && (
                                <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover/q:opacity-100 transition self-start sm:self-auto shrink-0 border border-[var(--color-border)] sm:border-transparent rounded-lg p-0.5 bg-[var(--color-bg)] sm:bg-transparent shadow-sm sm:shadow-none">
                                  <button
                                    onClick={() => handleEdit(q)}
                                    className="p-1.5 text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--color-primary)]/10 rounded-md transition"
                                    title="Edit Question"
                                  >
                                    <HiOutlinePencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteQId(q.id)}
                                    className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-500 hover:bg-red-500/10 rounded-md transition"
                                    title="Delete Question"
                                  >
                                    <HiOutlineTrash className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      ) : (activeTab as any) === "ai-copilot" ? (
          <CoPilotChat 
              orgId={orgId} 
              jobId={jobId} 
              interviewId={interviewId} 
              existingQuestions={questions}
              onCommit={handleAICommit}
              isLocked={isLoading || isUpdating}
              selectedAIQuestions={selectedAIQuestions}
              selectedSTexts={selectedSTexts}
              existingGroups={groups}
              onToggleSelection={handleToggleSelection}
              refreshSignal={refreshSignal}
          />
      ) : (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-text)]">
                Randomization Settings
              </h2>
              <p className="text-sm text-[var(--color-text-secondary)]">
                Define the sampling blueprint from your created groups.
              </p>
            </div>
            {!isLocked && (
              <button
                onClick={handleSaveBlueprint}
                disabled={isSavingBlueprint}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary)]/90 transition shadow-sm"
              >
                Save Settings
              </button>
            )}
          </div>

          <div className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="pr-4">
                <p className="font-medium text-[var(--color-text)] text-sm sm:text-base">Shuffle Options</p>
                <p className="text-xs text-[var(--color-text-secondary)] hidden sm:block mt-0.5">
                  Randomize the order of answers in multiple-choice questions.
                </p>
              </div>
              <button
                disabled={isLocked}
                onClick={() => setShuffleOptions(!shuffleOptions)}
                className={`w-11 h-6 shrink-0 rounded-full transition-colors relative ${
                  shuffleOptions ? "bg-[var(--color-primary)]" : "bg-gray-300 dark:bg-gray-600"
                }`}
              >
                <div
                  className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform shadow-sm ${
                    shuffleOptions ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-[var(--color-text)] uppercase tracking-wider">
              Sampling Blueprint
            </h3>

            <div className="space-y-3">
              {groups.length === 0 && (
                <div className="text-center py-8 bg-[var(--color-bg)] rounded-xl border border-dashed border-[var(--color-border)]">
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    No groups available to build a blueprint. Add a group first.
                  </p>
                </div>
              )}

              {groups.map((group) => {
                const available = questions.filter(q => q.groupId === group.id).length;
                const existingRule = blueprint.find(b => b.groupId === group.id);
                const currentCount = existingRule ? Math.min(existingRule.count, available) : 0;

                return (
                  <div key={group.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 shadow-sm hover:border-[var(--color-primary)]/50 transition duration-300">
                      <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-sm text-[var(--color-text)] truncate">{group.name}</h4>
                          <p className="text-[10px] text-[var(--color-text-secondary)] font-medium mt-0.5 uppercase tracking-wide">
                              Available in pool: {available}
                          </p>
                      </div>

                      <div className="flex items-center gap-3 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg p-2 sm:bg-transparent sm:border-transparent sm:p-0">
                          <label className="text-xs font-semibold text-[var(--color-text-secondary)]">Sample Count:</label>
                          <select 
                            disabled={isLocked || available === 0}
                            value={currentCount}
                            onChange={(e) => {
                                const val = parseInt(e.target.value);
                                setBlueprint(prev => {
                                    const next = prev.filter(p => p.groupId !== group.id);
                                    if (val > 0) next.push({ groupId: group.id, count: val });
                                    return next;
                                });
                            }}
                            className="bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-2 sm:px-3 py-1.5 text-sm font-medium outline-none min-w-[80px] focus:ring-2 focus:ring-[var(--color-primary)] transition"
                          >
                              <option value={0}>0 (Skip)</option>
                              {Array.from({ length: available }, (_, i) => i + 1).map(num => (
                                  <option key={num} value={num}>{num}</option>
                              ))}
                          </select>
                      </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modals */}
      <ConfirmModal
        isOpen={confirmDeleteQId !== null}
        title="Delete Question?"
        message="Are you sure you want to delete this question? This action cannot be undone."
        confirmLabel="Delete Question"
        variant="danger"
        isLoading={isUpdating}
        onConfirm={executeDeleteQuestion}
        onCancel={() => !isUpdating && setConfirmDeleteQId(null)}
      />

      <ConfirmModal
        isOpen={confirmDeleteGId !== null}
        title="Delete Group?"
        message="Are you sure you want to delete this Question Group? WARNING: This will permanently eradicate all questions inside this group and their answers."
        confirmLabel="Delete Everything"
        variant="danger"
        isLoading={isUpdating}
        onConfirm={executeDeleteGroup}
        onCancel={() => !isUpdating && setConfirmDeleteGId(null)}
      />
    </div>
  );
}


