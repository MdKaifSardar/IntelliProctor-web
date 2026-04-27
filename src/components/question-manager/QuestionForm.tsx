"use client";

import React, { useState, useEffect } from "react";
import { HiOutlineTrash, HiOutlinePlus, HiOutlineCheck, HiOutlineX } from "react-icons/hi";
import { toast } from "react-hot-toast";
import { Question, QuestionType, QuestionDifficulty } from "@/lib/models/question";

interface QuestionFormProps {
  groupId: string;
  initialData?: Question | null;
  onSave: (payload: Omit<Question, "id">) => Promise<void>;
  onCancel: () => void;
  isUpdating: boolean;
  order: number;
}

const SUPPORTED_LANGUAGES = [
  { id: "c", name: "C" },
  { id: "cpp", name: "C++" },
  { id: "python", name: "Python" },
  { id: "javascript", name: "JavaScript" },
  { id: "java", name: "Java" },
  { id: "go", name: "Go" },
];

export default function QuestionForm({
  groupId,
  initialData,
  onSave,
  onCancel,
  isUpdating,
  order
}: QuestionFormProps) {
  // 1. Internal Form State (Isolated from parent)
  const [type, setType] = useState<QuestionType>(initialData?.type || "TEXT");
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>(initialData?.difficulty || "medium");
  const [text, setText] = useState(initialData?.text || "");
  const [options, setOptions] = useState<string[]>(initialData?.options || ["", ""]);
  const [correctAnswers, setCorrectAnswers] = useState<string[]>(initialData?.correctAnswers || []);
  const [languages, setLanguages] = useState<string[]>(initialData?.languages || ["cpp"]);
  const [starterCodes, setStarterCodes] = useState<Record<string, string>>(initialData?.starterCodes || {});
  const [solutions, setSolutions] = useState<Record<string, string>>(initialData?.solutions || {});
  const [selectedEditingLang, setSelectedEditingLang] = useState(initialData?.languages?.[0] || "cpp");
  const [publicTestCases, setPublicTestCases] = useState<{input: string, output: string}[]>(initialData?.publicTestCases || []);
  const [hiddenTestCases, setHiddenTestCases] = useState<{input: string, output: string}[]>(initialData?.hiddenTestCases || []);
  const [entryPoints, setEntryPoints] = useState<Record<string, string>>(initialData?.entryPoints || {});
  const [returnTypes, setReturnTypes] = useState<Record<string, string>>(initialData?.returnTypes || {});
  const [points, setPoints] = useState<number>(initialData?.points || 10);

  const handleToggleCorrect = (opt: string) => {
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

  const handlePreSaveValidation = () => {
    if (!text.trim()) {
      toast.error("Question text is required");
      return false;
    }
    if (type === "MCQ" || type === "MULTI_SELECT") {
      const validOptions = options.filter((o) => o.trim() !== "");
      if (validOptions.length < 2) {
        toast.error("At least two valid options are required");
        return false;
      }
      if (correctAnswers.length === 0) {
        toast.error("At least one correct answer must be selected");
        return false;
      }
    }
    if (type === "CODE") {
      if (languages.length === 0) {
        toast.error("At least one coding language must be selected");
        return false;
      }
      for (const lang of languages) {
        if (!starterCodes[lang]?.trim()) {
          toast.error(`Please provide starter code for ${lang}`);
          setSelectedEditingLang(lang);
          return false;
        }
      }
    }
    return true;
  };

  const handleInternalSave = async () => {
    if (!handlePreSaveValidation()) return;

    const payload: Omit<Question, "id"> = {
      type,
      difficulty,
      text: text.trim(),
      points,
      order: initialData?.order ?? order,
      groupId,
      ...(type === "MCQ" || type === "MULTI_SELECT" ? {
        options: options.filter(o => o.trim() !== ""),
        correctAnswers
      } : {}),
      ...(type === "CODE" ? {
        languages,
        starterCodes: Object.fromEntries(Object.entries(starterCodes).filter(([l]) => languages.includes(l))),
        solutions: Object.fromEntries(Object.entries(solutions).filter(([l]) => languages.includes(l))),
        entryPoints: Object.fromEntries(Object.entries(entryPoints).filter(([l]) => languages.includes(l))),
        returnTypes: Object.fromEntries(Object.entries(returnTypes).filter(([l]) => languages.includes(l))),
        publicTestCases,
        hiddenTestCases
      } : {})
    };

    await onSave(payload);
  };

  return (
    <div className={`bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-5 shadow-sm animate-in fade-in zoom-in-95 duration-200 ${initialData ? "my-2 mx-2" : "mt-4 mx-4 mb-2"}`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        {/* TEXT */}
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
            Question Text
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            disabled={isUpdating}
            placeholder="Enter the question text (Markdown supported)..."
            className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
          />
        </div>

        {/* TYPE */}
        <div>
          <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
            Question Type
          </label>
          <select
            value={type}
            onChange={(e) => setType(e.target.value as any)}
            disabled={isUpdating}
            className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
          >
            <option value="MCQ">Multiple Choice (Single)</option>
            <option value="MULTI_SELECT">Multiple Choice (Multiple)</option>
            <option value="TEXT">Short/Long Text</option>
            <option value="CODE">Code Implementation</option>
          </select>
        </div>

        {/* DIFFICULTY */}
        <div>
          <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
            Difficulty
          </label>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as any)}
            disabled={isUpdating}
            className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>

        {/* POINTS */}
        <div>
          <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
            Points
          </label>
          <input
            type="number"
            value={points}
            onChange={(e) => setPoints(parseInt(e.target.value) || 0)}
            disabled={isUpdating}
            className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
          />
        </div>

        {/* MCQ / MULTI_SELECT OPTIONS */}
        {(type === "MCQ" || type === "MULTI_SELECT") && (
          <div className="sm:col-span-2 space-y-3 pt-2">
            <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">
              Options & Correct Answer
            </label>
            <div className="space-y-2">
              {options.map((opt, i) => (
                <div key={i} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleCorrect(opt)}
                    disabled={isUpdating}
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
                    disabled={isUpdating}
                    className="flex-1 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                  />
                  <button
                    type="button"
                    disabled={isUpdating}
                    onClick={() => {
                      const newOpts = options.filter((_, idx) => idx !== i);
                      setOptions(newOpts);
                      setCorrectAnswers(prev => prev.filter(c => c !== opt));
                    }}
                    className="p-1.5 text-[var(--color-text-secondary)] hover:text-red-500 transition"
                  >
                    <HiOutlineX className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={() => setOptions([...options, ""])}
              disabled={isUpdating}
              className="text-xs font-medium text-[var(--color-primary)] hover:underline"
            >
              + Add Option
            </button>
          </div>
        )}

        {/* CODE SPECIFIC */}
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
                      disabled={isUpdating}
                      onClick={() => {
                        if (isSelected && languages.length === 1) {
                          toast.error("At least one language must be enabled");
                          return;
                        }
                        const next = isSelected 
                          ? languages.filter(l => l !== lang.id)
                          : [...languages, lang.id];
                        setLanguages(next);
                        if (isSelected && selectedEditingLang === lang.id) {
                          setSelectedEditingLang(next[0] || "cpp");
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
              <div className="space-y-4">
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                      Entry Point ({SUPPORTED_LANGUAGES.find(l => l.id === selectedEditingLang)?.name})
                    </label>
                    <input
                      type="text"
                      value={entryPoints[selectedEditingLang] || ""}
                      onChange={(e) => setEntryPoints(prev => ({ ...prev, [selectedEditingLang]: e.target.value }))}
                      disabled={isUpdating}
                      placeholder="e.g. isPalindrome"
                      className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                      Return Type ({SUPPORTED_LANGUAGES.find(l => l.id === selectedEditingLang)?.name})
                    </label>
                    <input
                      type="text"
                      value={returnTypes[selectedEditingLang] || ""}
                      onChange={(e) => setReturnTypes(prev => ({ ...prev, [selectedEditingLang]: e.target.value }))}
                      disabled={isUpdating}
                      placeholder="e.g. int, bool, char*"
                      className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                    />
                  </div>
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
                      disabled={isUpdating}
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
                      disabled={isUpdating}
                      className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Test Cases */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* Public */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Public Test Cases</label>
                  <button type="button" onClick={() => setPublicTestCases([...publicTestCases, {input: "", output: ""}])} className="text-xs text-[var(--color-primary)]">+ Case</button>
                </div>
                {publicTestCases.map((tc, i) => (
                  <div key={i} className="flex gap-2 items-start bg-[var(--color-bg-secondary)] p-2 rounded-lg border border-[var(--color-border)]">
                    <textarea value={tc.input} onChange={e => {
                      const next = [...publicTestCases];
                      next[i].input = e.target.value;
                      setPublicTestCases(next);
                    }} placeholder="In" className="flex-1 text-[10px] bg-transparent outline-none h-10 font-mono" />
                    <textarea value={tc.output} onChange={e => {
                      const next = [...publicTestCases];
                      next[i].output = e.target.value;
                      setPublicTestCases(next);
                    }} placeholder="Out" className="flex-1 text-[10px] bg-transparent outline-none h-10 font-mono" />
                    <button type="button" onClick={() => setPublicTestCases(publicTestCases.filter((_, idx) => idx !== i))} className="text-red-500 p-1"><HiOutlineTrash size={14}/></button>
                  </div>
                ))}
              </div>
              {/* Hidden */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Hidden Test Cases</label>
                  <button type="button" onClick={() => setHiddenTestCases([...hiddenTestCases, {input: "", output: ""}])} className="text-xs text-[var(--color-primary)]">+ Case</button>
                </div>
                {hiddenTestCases.map((tc, i) => (
                  <div key={i} className="flex gap-2 items-start bg-[var(--color-bg-secondary)] p-2 rounded-lg border border-[var(--color-border)]">
                    <textarea value={tc.input} onChange={e => {
                      const next = [...hiddenTestCases];
                      next[i].input = e.target.value;
                      setHiddenTestCases(next);
                    }} placeholder="In" className="flex-1 text-[10px] bg-transparent outline-none h-10 font-mono" />
                    <textarea value={tc.output} onChange={e => {
                      const next = [...hiddenTestCases];
                      next[i].output = e.target.value;
                      setHiddenTestCases(next);
                    }} placeholder="Out" className="flex-1 text-[10px] bg-transparent outline-none h-10 font-mono" />
                    <button type="button" onClick={() => setHiddenTestCases(hiddenTestCases.filter((_, idx) => idx !== i))} className="text-red-500 p-1"><HiOutlineTrash size={14}/></button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 mt-4 pt-3 border-t border-[var(--color-border)]">
        <button
          onClick={onCancel}
          disabled={isUpdating}
          className="px-4 py-2 rounded-xl text-sm font-medium text-[var(--color-text-secondary)] border border-[var(--color-border)] hover:bg-[var(--color-bg-tertiary)] transition"
        >
          Cancel
        </button>
        <button
          onClick={handleInternalSave}
          disabled={isUpdating}
          className="px-4 py-2 rounded-xl bg-[var(--color-primary)] text-white font-semibold text-sm hover:opacity-90 disabled:opacity-50 transition shadow-sm"
        >
          {isUpdating ? "Saving..." : initialData ? "Save Changes" : "Save Question"}
        </button>
      </div>
    </div>
  );
}
