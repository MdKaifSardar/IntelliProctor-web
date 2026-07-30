"use client";

import React, { useState, useEffect } from "react";
import { HiOutlineTrash, HiOutlinePlus, HiOutlineCheck, HiOutlineX, HiOutlineCode, HiOutlineDocumentText } from "react-icons/hi";
import { toast } from "react-hot-toast";
import { Question, QuestionType, QuestionDifficulty } from "@/lib/models/question";
import { SignatureValidator } from "@/lib/ai/utils/signature-validator";

interface QuestionFormProps {
  groupId: string;
  initialData?: Question | null;
  onSave: (payload: Omit<Question, "id">) => Promise<void>;
  onCancel: () => void;
  isUpdating: boolean;
  order: number;
  deliveryMethod?: string;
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
  order,
  deliveryMethod
}: QuestionFormProps) {
  const isAIInterview = deliveryMethod === "AI_INTERVIEW_WEB";

  // 1. Internal Form State
  const [type, setType] = useState<QuestionType>(initialData?.type || "TEXT");
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>(initialData?.difficulty || "medium");
  const [text, setText] = useState(initialData?.text || "");
  const [options, setOptions] = useState<string[]>(initialData?.options || ["", ""]);
  const [correctAnswers, setCorrectAnswers] = useState<string[]>(initialData?.correctAnswers || []);
  const [languages, setLanguages] = useState<string[]>(initialData?.languages || ["cpp"]);
  const [starterCodes, setStarterCodes] = useState<Record<string, string>>(initialData?.starterCodes || {});
  const [solutions, setSolutions] = useState<Record<string, string>>(initialData?.solutions || {});
  const [selectedEditingLang, setSelectedEditingLang] = useState(initialData?.languages?.[0] || "cpp");
  const [publicTestCases, setPublicTestCases] = useState<any[]>(initialData?.publicTestCases || []);
  const [hiddenTestCases, setHiddenTestCases] = useState<any[]>(initialData?.hiddenTestCases || []);
  const [points, setPoints] = useState<number>(initialData?.points || 10);
  
  // AI Voice Interview Rubric & Prompt Card State
  const [rubricConcepts, setRubricConcepts] = useState<Array<{ id: string; name: string; criteria: string; weight: number }>>(
    (initialData as any)?.rubric?.key_concepts || [
      { id: "c_1", name: "", criteria: "", weight: 50 }
    ]
  );
  const [promptCardContent, setPromptCardContent] = useState<string>(
    (initialData as any)?.prompt_card?.content || (initialData as any)?.promptCard?.content || ""
  );

  // NEW: Multi-signature state
  const [signatures, setSignatures] = useState<Record<string, any>>(initialData?.signatures || {});

  const currentSig = signatures[selectedEditingLang];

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
    if ((type === "MCQ" || type === "MULTI_SELECT") && !isAIInterview) {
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
    if (type === "CODE" && !isAIInterview) {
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
        if (!signatures[lang]) {
          toast.error(`Signature is mandatory for ${lang}. Please define it.`);
          setSelectedEditingLang(lang);
          return false;
        }
      }

      // Semantic Signature Validation
      const validation = SignatureValidator.validate({
        type,
        signatures,
        starterCodes,
        solutions,
        publicTestCases,
        hiddenTestCases,
      } as any);

      if (!validation.isValid) {
        toast.error(`Signature Mismatch: ${validation.error}`);
        return false;
      }

      if (validation.patchedQuestion) {
        setSignatures(validation.patchedQuestion.signatures || {});
        toast.success("Signatures automatically patched for C array length compatibility.");
      }
    }
    return true;
  };

  const handleInternalSave = async () => {
    if (!handlePreSaveValidation()) return;

    const filteredRubricConcepts = rubricConcepts.filter((c) => c.name.trim() !== "");

    const payload: Omit<Question, "id"> = {
      type: isAIInterview && (type === "MCQ" || type === "MULTI_SELECT") ? "TEXT" : type,
      difficulty,
      text: text.trim(),
      points,
      order: initialData?.order ?? order,
      groupId,
      ...((type === "MCQ" || type === "MULTI_SELECT") && !isAIInterview ? {
        options: options.filter(o => o.trim() !== ""),
        correctAnswers
      } : {}),
      ...(type === "CODE" && !isAIInterview ? {
        languages,
        starterCodes: Object.fromEntries(Object.entries(starterCodes).filter(([l]) => languages.includes(l))),
        solutions: Object.fromEntries(Object.entries(solutions).filter(([l]) => languages.includes(l))),
        publicTestCases,
        hiddenTestCases,
        signatures: Object.fromEntries(Object.entries(signatures).filter(([l]) => languages.includes(l))),
      } : {}),
      ...(isAIInterview || filteredRubricConcepts.length > 0 ? {
        rubric: {
          key_concepts: filteredRubricConcepts.map((c, i) => ({
            id: c.id || `concept_${i + 1}`,
            name: c.name.trim(),
            criteria: c.criteria.trim() || `Demonstrates understanding of ${c.name}`,
            weight: Number(c.weight) || 20,
          })),
        },
        ...(promptCardContent.trim() ? {
          prompt_card: {
            title: text.substring(0, 30),
            card_type: type === "CODE" ? "CODE_SNIPPET" : "TEXT",
            content: promptCardContent.trim(),
          },
        } : {}),
      } : {})
    };

    await onSave(payload);
  };

  const updateCurrentSig = (update: any) => {
    setSignatures(prev => ({
      ...prev,
      [selectedEditingLang]: { ...(prev[selectedEditingLang] || {}), ...update }
    }));
  };

  const copyToAllLanguages = () => {
    if (!currentSig) return;
    const nextSigs: Record<string, any> = {};
    languages.forEach(l => {
      nextSigs[l] = { ...currentSig };
    });
    setSignatures(nextSigs);
    toast.success("Signature copied to all enabled languages");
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
            {isAIInterview ? (
              <>
                <option value="TEXT">Voice Topic (Spoken Discussion)</option>
                <option value="CODE">Code Discussion Topic (Visual Reference Card)</option>
              </>
            ) : (
              <>
                <option value="MCQ">Multiple Choice (Single)</option>
                <option value="MULTI_SELECT">Multiple Choice (Multiple)</option>
                <option value="TEXT">Short Answer / Essay</option>
                <option value="CODE">Coding Problem</option>
              </>
            )}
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

        {/* STANDARD CODE SPECIFIC (Only for Web/Desktop Assessments) */}
        {type === "CODE" && !isAIInterview && (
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

              {/* SIGNATURE BUILDER (Language Specific) */}
              <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl p-4">
                 <div className="flex items-center justify-between mb-3">
                   <label className="text-xs font-semibold text-[var(--color-text)] uppercase tracking-wide flex items-center gap-2">
                     Signature for {SUPPORTED_LANGUAGES.find(l => l.id === selectedEditingLang)?.name}
                   </label>
                   {!currentSig ? (
                     <button 
                       type="button" 
                       onClick={() => updateCurrentSig({ name: "solution", returnType: "integer", args: [{ name: "nums", type: "integer_array" }] })}
                       className="text-xs text-indigo-500 font-bold hover:underline"
                     >
                       + Define Signature
                     </button>
                   ) : (
                     <div className="flex gap-4">
                        <button type="button" onClick={copyToAllLanguages} className="text-[10px] text-indigo-500 hover:underline">Sync to all languages</button>
                        <button type="button" onClick={() => updateCurrentSig(undefined)} className="text-[10px] text-red-500 hover:underline">Remove</button>
                     </div>
                   )}
                 </div>
                 
                 {currentSig && (
                   <div className="space-y-4">
                     <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                       <div>
                         <label className="block text-[10px] font-black text-[var(--color-text-secondary)] uppercase mb-1">Function Name</label>
                         <input
                           type="text"
                           value={currentSig.name}
                           onChange={(e) => updateCurrentSig({ name: e.target.value })}
                           placeholder="e.g. isPalindrome"
                           className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-2 py-1 text-xs font-mono"
                         />
                       </div>
                       <div>
                         <label className="block text-[10px] font-black text-[var(--color-text-secondary)] uppercase mb-1">Return Type</label>
                         <select
                           value={currentSig.returnType}
                           onChange={(e) => updateCurrentSig({ returnType: e.target.value })}
                           className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-2 py-1 text-xs"
                         >
                           {["integer", "float", "string", "boolean", "integer_array", "string_array", "void"].map(t => (
                             <option key={t} value={t}>{t}</option>
                           ))}
                         </select>
                       </div>
                     </div>
                     
                     {currentSig.returnType === "void" && (
                       <div>
                         <label className="block text-[10px] font-black text-emerald-500 uppercase mb-1">Target Mutation Argument</label>
                         <input
                           type="text"
                           value={currentSig.targetMutationArg || ""}
                           onChange={(e) => updateCurrentSig({ targetMutationArg: e.target.value })}
                           placeholder="e.g. nums"
                           className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-2 py-1 text-xs outline-none focus:border-emerald-500"
                         />
                       </div>
                     )}
                     
                     <div>
                       <div className="flex items-center justify-between mb-2">
                         <label className="text-[10px] font-black text-[var(--color-text-secondary)] uppercase">Arguments</label>
                         <button 
                           type="button" 
                           onClick={() => updateCurrentSig({ args: [...(currentSig.args||[]), { name: `arg${currentSig.args?.length||0}`, type: "integer" }] })}
                           className="text-[10px] text-indigo-500 font-bold"
                         >
                           + Add Arg
                         </button>
                       </div>
                       <div className="space-y-2">
                         {currentSig.args?.map((arg: any, i: number) => (
                           <div key={i} className="flex gap-2 items-center">
                             <input 
                               type="text" 
                               value={arg.name} 
                               onChange={(e) => {
                                 const next = [...currentSig.args];
                                 next[i].name = e.target.value;
                                 updateCurrentSig({ args: next });
                               }} 
                               className="flex-1 bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-2 py-1 text-xs font-mono"
                             />
                             <select
                               value={arg.type}
                               onChange={(e) => {
                                 const next = [...currentSig.args];
                                 next[i].type = e.target.value;
                                 updateCurrentSig({ args: next });
                               }}
                               className="flex-1 bg-[var(--color-bg)] border border-[var(--color-border)] rounded px-2 py-1 text-xs"
                             >
                               {["integer", "float", "string", "boolean", "integer_array", "string_array"].map(t => (
                                 <option key={t} value={t}>{t}</option>
                               ))}
                             </select>
                             <button type="button" onClick={() => updateCurrentSig({ args: currentSig.args.filter((_: any, idx: number) => idx !== i) })} className="text-red-500 p-1"><HiOutlineTrash size={14}/></button>
                           </div>
                         ))}
                       </div>
                     </div>
                   </div>
                 )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1 uppercase tracking-wide">
                    Starter Code ({SUPPORTED_LANGUAGES.find(l => l.id === selectedEditingLang)?.name})
                  </label>
                  <textarea
                    value={starterCodes[selectedEditingLang] || ""}
                    onChange={(e) => setStarterCodes(prev => ({ ...prev, [selectedEditingLang]: e.target.value }))}
                    rows={8}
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
                    rows={8}
                    disabled={isUpdating}
                    className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-lg px-3 py-2 text-sm font-mono outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                  />
                </div>
              </div>
            </div>

            {/* Test Cases */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Public Test Cases</label>
                  <button type="button" onClick={() => setPublicTestCases([...publicTestCases, {inputs: {}}])} className="text-xs text-[var(--color-primary)]">+ Case</button>
                </div>
                {publicTestCases.map((tc, i) => (
                  <div key={i} className="flex flex-col gap-2 bg-[var(--color-bg-secondary)] p-2 rounded-lg border border-[var(--color-border)]">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-[10px] font-bold text-[var(--color-text-secondary)]">Case {i+1}</span>
                      <button type="button" onClick={() => setPublicTestCases(publicTestCases.filter((_, idx) => idx !== i))} className="text-red-500 p-1"><HiOutlineTrash size={14}/></button>
                    </div>
                    {currentSig?.args?.map((arg: any) => (
                      <div key={arg.name} className="flex items-center gap-2">
                        <span className="w-16 text-[9px] font-mono text-indigo-400 truncate">{arg.name}</span>
                        <textarea 
                          value={tc.inputs?.[arg.name] || ""} 
                          onChange={e => {
                            const next = [...publicTestCases];
                            next[i].inputs = { ...(next[i].inputs || {}), [arg.name]: e.target.value };
                            setPublicTestCases(next);
                          }} 
                          placeholder={arg.type} 
                          className="flex-1 text-[10px] bg-[var(--color-bg)] outline-none h-8 font-mono border border-[var(--color-border)] rounded px-1.5 focus:border-indigo-500" 
                        />
                      </div>
                    ))}
                    <div className="flex items-center gap-2 mt-1">
                      <span className="w-16 text-[9px] font-bold text-emerald-500 truncate">{currentSig?.returnType === 'void' ? 'Mutation' : 'Output'}</span>
                      <textarea 
                         value={currentSig?.returnType === 'void' ? (tc.expectedMutation || "") : (tc.output || "")} 
                         onChange={e => {
                            const next = [...publicTestCases];
                            if (currentSig?.returnType === 'void') next[i].expectedMutation = e.target.value;
                            else next[i].output = e.target.value;
                            setPublicTestCases(next);
                         }} 
                         placeholder="Expected result" 
                         className="flex-1 text-[10px] bg-emerald-500/5 outline-none h-8 font-mono border border-emerald-500/20 rounded px-1.5 focus:border-emerald-500" 
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">Hidden Test Cases</label>
                  <button type="button" onClick={() => setHiddenTestCases([...hiddenTestCases, {inputs: {}}])} className="text-xs text-[var(--color-primary)]">+ Case</button>
                </div>
                {hiddenTestCases.map((tc, i) => (
                  <div key={i} className="flex flex-col gap-2 bg-[var(--color-bg-secondary)] p-2 rounded-lg border border-[var(--color-border)]">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-[10px] font-bold text-[var(--color-text-secondary)]">Case {i+1}</span>
                      <button type="button" onClick={() => setHiddenTestCases(hiddenTestCases.filter((_, idx) => idx !== i))} className="text-red-500 p-1"><HiOutlineTrash size={14}/></button>
                    </div>
                    {currentSig?.args?.map((arg: any) => (
                      <div key={arg.name} className="flex items-center gap-2">
                        <span className="w-16 text-[9px] font-mono text-indigo-400 truncate">{arg.name}</span>
                        <textarea 
                          value={tc.inputs?.[arg.name] || ""} 
                          onChange={e => {
                            const next = [...hiddenTestCases];
                            next[i].inputs = { ...(next[i].inputs || {}), [arg.name]: e.target.value };
                            setHiddenTestCases(next);
                          }} 
                          placeholder={arg.type} 
                          className="flex-1 text-[10px] bg-[var(--color-bg)] outline-none h-8 font-mono border border-[var(--color-border)] rounded px-1.5 focus:border-indigo-500" 
                        />
                      </div>
                    ))}
                    <div className="flex items-center gap-2 mt-1">
                      <span className="w-16 text-[9px] font-bold text-emerald-500 truncate">{currentSig?.returnType === 'void' ? 'Mutation' : 'Output'}</span>
                      <textarea 
                         value={currentSig?.returnType === 'void' ? (tc.expectedMutation || "") : (tc.output || "")} 
                         onChange={e => {
                            const next = [...hiddenTestCases];
                            if (currentSig?.returnType === 'void') next[i].expectedMutation = e.target.value;
                            else next[i].output = e.target.value;
                            setHiddenTestCases(next);
                         }} 
                         placeholder="Expected result" 
                         className="flex-1 text-[10px] bg-emerald-500/5 outline-none h-8 font-mono border border-emerald-500/20 rounded px-1.5 focus:border-emerald-500" 
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        {/* AI VOICE INTERVIEW SPECIFIC FIELDS */}
        {isAIInterview && (
          <div className="sm:col-span-2 space-y-6 pt-4 border-t border-[var(--color-border)]">
            {/* Visual Code Reference Card (for CODE Discussion Topics) */}
            {type === "CODE" && (
              <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-secondary)] uppercase tracking-wide">
                    <HiOutlineCode className="w-4 h-4 text-[var(--color-primary)]" />
                    Visual Code Reference Card
                  </label>
                  <span className="text-[10px] text-[var(--color-text-secondary)]">
                    Displayed on candidate screen during discussion
                  </span>
                </div>
                <textarea
                  value={promptCardContent}
                  onChange={(e) => setPromptCardContent(e.target.value)}
                  rows={6}
                  disabled={isUpdating}
                  placeholder={`// Paste the code snippet to be displayed on the candidate's screen...\ndef calculate_metrics(data):\n    # TODO: Refactor concurrency bug\n    pass`}
                  className="w-full bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] text-[var(--color-text)] font-mono text-xs rounded-lg p-3 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                />
              </div>
            )}

            {/* Key Concept Evaluation Rubric Builder */}
            <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-secondary)] uppercase tracking-wide">
                    <HiOutlineDocumentText className="w-4 h-4 text-[var(--color-primary)]" />
                    Key Concept Evaluation Rubric
                  </h4>
                  <p className="text-[11px] text-[var(--color-text-secondary)] mt-0.5">
                    Define technical signals Gemini will grade against when evaluating spoken responses
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setRubricConcepts([
                      ...rubricConcepts,
                      { id: `c_${rubricConcepts.length + 1}`, name: "", criteria: "", weight: 25 },
                    ])
                  }
                  className="text-xs font-semibold text-[var(--color-primary)] hover:underline flex items-center gap-1"
                >
                  <HiOutlinePlus className="w-3.5 h-3.5" /> Add Concept
                </button>
              </div>

              <div className="space-y-3">
                {rubricConcepts.map((concept, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-[var(--color-bg-tertiary)] border border-[var(--color-border)] rounded-lg space-y-2 relative group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={concept.name}
                        onChange={(e) => {
                          const next = [...rubricConcepts];
                          next[idx].name = e.target.value;
                          setRubricConcepts(next);
                        }}
                        placeholder={`Concept ${idx + 1} Name (e.g. Dual-Writing Migration)`}
                        className="flex-1 bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] font-semibold rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs text-[var(--color-text-secondary)]">Weight:</span>
                        <input
                          type="number"
                          value={concept.weight}
                          onChange={(e) => {
                            const next = [...rubricConcepts];
                            next[idx].weight = Number(e.target.value) || 0;
                            setRubricConcepts(next);
                          }}
                          className="w-16 bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text)] font-mono text-center rounded-lg px-2 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                        />
                        <span className="text-xs text-[var(--color-text-secondary)]">%</span>
                      </div>
                      {rubricConcepts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setRubricConcepts(rubricConcepts.filter((_, i) => i !== idx))}
                          className="text-[var(--color-text-secondary)] hover:text-red-500 transition p-1.5 rounded-lg hover:bg-[var(--color-bg-secondary)]"
                        >
                          <HiOutlineX className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      value={concept.criteria}
                      onChange={(e) => {
                        const next = [...rubricConcepts];
                        next[idx].criteria = e.target.value;
                        setRubricConcepts(next);
                      }}
                      placeholder="Grading Signal / Criteria (e.g. Candidate mentions writing to old and new DB schemas simultaneously)"
                      className="w-full bg-[var(--color-bg)] border border-[var(--color-border)] text-[var(--color-text-secondary)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition"
                    />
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
