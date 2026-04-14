"use client";

import { useState, useEffect, useRef } from "react";
import { toast } from "react-hot-toast";
import { HiOutlineSparkles, HiOutlinePaperAirplane, HiOutlinePaperClip, HiOutlineX, HiOutlineCheck, HiOutlineTrash } from "react-icons/hi";
import { generateAICoPilotResponse, getAIChatHistory, clearAIChatHistory } from "@/lib/actions/ai/actions";
import MessageBubble from "./MessageBubble";
import { Question } from "@/lib/actions/question/actions";

interface CoPilotChatProps {
  orgId: string;
  jobId: string;
  interviewId: string;
  existingQuestions: Question[];
  onCommit: (proposedQuestions: any[]) => Promise<void>;
  isLocked: boolean;
}

export default function CoPilotChat({ 
  orgId, 
  jobId, 
  interviewId, 
  existingQuestions, 
  onCommit,
  isLocked 
}: CoPilotChatProps) {
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  
  // Referencing state
  const [showRefSelector, setShowRefSelector] = useState(false);
  const [referencedQuestionIds, setReferencedQuestionIds] = useState<Set<string>>(new Set());

  // Selection state for AI-suggested questions
  const [selectedAIQuestions, setSelectedAIQuestions] = useState<any[]>([]);
  const [selectedSTexts, setSelectedSTexts] = useState<Set<string>>(new Set());

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function loadHistory() {
      const res = await getAIChatHistory(orgId, jobId, interviewId);
      if (res.success && res.data) {
        setMessages(res.data);
      }
      setIsInitialLoading(false);
    }
    loadHistory();
  }, [orgId, jobId, interviewId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading || isLocked) return;

    const currentInput = input;
    const currentRefs = existingQuestions.filter(q => referencedQuestionIds.has(q.id));
    
    // 1. Optimistic Update: Add user message instantly
    const now = Date.now();
    setMessages(prev => [
      ...prev, 
      { role: "user", content: currentInput, timestamp: { seconds: Math.floor(now/1000), nanoseconds: (now % 1000) * 1e6 } }
    ]);

    // Clear inputs immediately for better UX
    setInput("");
    setIsLoading(true);
    setReferencedQuestionIds(new Set());
    setShowRefSelector(false);

    // 2. Server Call
    const res = await generateAICoPilotResponse(
      orgId, 
      jobId, 
      interviewId, 
      currentInput, 
      currentRefs
    );

    // 3. Update with AI response
    if (res.success && res.data) {
      const responseNow = Date.now();
      setMessages(prev => [
          ...prev, 
          { 
            role: "model", 
            content: JSON.stringify(res.data), 
            parsed: res.data, 
            timestamp: { seconds: Math.floor(responseNow/1000), nanoseconds: (responseNow % 1000) * 1e6 } 
          }
      ]);
    } else {
      toast.error(res.error ?? "Failed to get AI response");
    }
    setIsLoading(false);
  };

  const handleClearChat = async () => {
    if (isClearing || isLoading || isLocked) return;
    if (!window.confirm("Are you sure you want to clear the AI's context? This will permanently delete the conversation history for this interview.")) return;

    setIsClearing(true);
    const res = await clearAIChatHistory(orgId, jobId, interviewId);
    
    if (res.success) {
      setMessages([]);
      toast.success("AI context reset successfully");
    } else {
      toast.error(res.error ?? "Failed to clear context");
    }
    setIsClearing(false);
  };

  const toggleSelectAIQuestion = (q: any, isSelected: boolean) => {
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

  const handleCommit = async () => {
    if (selectedAIQuestions.length === 0) return;
    await onCommit(selectedAIQuestions);
    setSelectedAIQuestions([]);
    setSelectedSTexts(new Set());
  };

  if (isInitialLoading) {
    return (
      <div className="flex items-center justify-center h-[500px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-primary)]"></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[500px] bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)] overflow-hidden relative">
      {/* Header / Actions Bar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
        <div className="flex items-center gap-2">
            <HiOutlineSparkles className="w-4 h-4 text-[var(--color-primary)]" />
            <span className="text-[10px] uppercase font-black tracking-wider text-[var(--color-text-secondary)]">AI Co-Pilot</span>
        </div>
        <button 
            disabled={messages.length === 0 || isLoading || isClearing || isLocked}
            onClick={handleClearChat}
            className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] font-bold text-red-500 hover:bg-red-500/10 transition disabled:opacity-30"
        >
            <HiOutlineTrash className="w-3.5 h-3.5" />
            {isClearing ? "Clearing..." : "Clear Context"}
        </button>
      </div>

      {/* Chat Area */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center px-8 opacity-50">
            <HiOutlineSparkles className="w-12 h-12 mb-4 text-[var(--color-primary)]" />
            <p className="text-sm font-medium">I'm your AI Co-Pilot.</p>
            <p className="text-xs">Ask me to generate a syllabus, create a question set, or refine your existing content.</p>
          </div>
        )}
        {messages.map((m, i) => (
          <MessageBubble 
            key={i} 
            role={m.role} 
            content={m.content} 
            parsed={m.parsed}
            onSelectQuestion={toggleSelectAIQuestion}
            selectedQuestionTexts={selectedSTexts}
          />
        ))}
        {isLoading && (
          <div className="flex justify-start mb-4">
            <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-4 rounded-2xl rounded-tl-none shadow-sm">
                <div className="flex gap-1">
                    <div className="w-1.5 h-1.5 bg-[var(--color-text-secondary)] rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                    <div className="w-1.5 h-1.5 bg-[var(--color-text-secondary)] rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                    <div className="w-1.5 h-1.5 bg-[var(--color-text-secondary)] rounded-full animate-bounce"></div>
                </div>
            </div>
          </div>
        )}
      </div>

      {/* Input Area */}
      <div className="p-4 bg-[var(--color-bg)] border-t border-[var(--color-border)]">
        {/* References Chips */}
        {referencedQuestionIds.size > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {existingQuestions.filter(q => referencedQuestionIds.has(q.id)).map(q => (
              <div key={q.id} className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-indigo-500/10 text-indigo-500 text-[10px] font-bold border border-indigo-500/20">
                <HiOutlinePaperClip className="shrink-0" />
                <span className="truncate max-w-[120px]">{q.text}</span>
                <button onClick={() => setReferencedQuestionIds(prev => {
                  const next = new Set(prev);
                  next.delete(q.id);
                  return next;
                })} className="hover:text-red-500">
                  <HiOutlineX className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Reference Selector Portal (Simplified) */}
        {showRefSelector && (
          <div className="mb-3 p-2 bg-[var(--color-bg-secondary)] rounded-xl border border-[var(--color-border)] max-h-40 overflow-y-auto">
            <p className="text-[10px] uppercase font-black text-[var(--color-text-secondary)] mb-2 px-1">Attach Questions</p>
            {existingQuestions.map(q => (
              <div 
                key={q.id} 
                onClick={() => setReferencedQuestionIds(prev => {
                    const next = new Set(prev);
                    if (next.has(q.id)) next.delete(q.id);
                    else next.add(q.id);
                    return next;
                })}
                className={`flex items-center gap-2 p-2 rounded-lg cursor-pointer transition text-xs mb-1 ${
                    referencedQuestionIds.has(q.id) ? "bg-indigo-500/10 text-indigo-500" : "hover:bg-gray-100"
                }`}
              >
                <div className={`w-3 h-3 rounded border flex items-center justify-center ${
                    referencedQuestionIds.has(q.id) ? "bg-indigo-500 border-indigo-500 text-white" : "border-gray-300"
                }`}>
                    {referencedQuestionIds.has(q.id) && <HiOutlineCheck className="w-2 w-2" />}
                </div>
                <span className="truncate">{q.text}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-end gap-2">
          <button 
            disabled={existingQuestions.length === 0}
            onClick={() => setShowRefSelector(!showRefSelector)}
            className={`p-2 rounded-xl transition ${showRefSelector ? "bg-indigo-500/10 text-indigo-500" : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"}`}
            title="Attach references"
          >
            <HiOutlinePaperClip className="w-5 h-5" />
          </button>
          
          <div className="flex-1 relative">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage();
                }
              }}
              placeholder={isLocked ? "Interview is locked" : "Prompt your AI Co-Pilot..."}
              disabled={isLocked}
              rows={1}
              className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] transition resize-none pr-10"
            />
            <button 
              disabled={!input.trim() || isLoading || isLocked}
              onClick={handleSendMessage}
              className="absolute right-2 bottom-1.5 p-1.5 rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 disabled:opacity-30 transition"
            >
              <HiOutlinePaperAirplane className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Pending Changes Sticky Bar */}
      {selectedAIQuestions.length > 0 && (
        <div className="bg-[var(--color-primary)] text-white px-4 py-3 flex items-center justify-between shadow-2xl animate-in slide-in-from-bottom-full duration-500">
           <div className="flex items-center gap-3">
              <span className="text-sm font-bold">{selectedAIQuestions.length} Questions Selected</span>
              <div className="w-1 h-1 bg-white/30 rounded-full"></div>
              <span className="text-[10px] uppercase font-black opacity-80">Sync to Interview Bank</span>
           </div>
           <div className="flex gap-2">
              <button 
                onClick={() => { setSelectedAIQuestions([]); setSelectedSTexts(new Set()); }}
                className="px-3 py-1 text-xs font-semibold hover:bg-white/10 rounded-lg transition"
              >
                Clear
              </button>
              <button 
                onClick={handleCommit}
                className="bg-white text-[var(--color-primary)] px-4 py-1.5 rounded-lg text-xs font-bold shadow-md hover:bg-gray-100 transition"
              >
                Commit Changes
              </button>
           </div>
        </div>
      )}
    </div>
  );
}
