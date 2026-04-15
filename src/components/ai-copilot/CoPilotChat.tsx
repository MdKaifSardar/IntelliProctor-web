"use client";

import { useState, useEffect, useRef } from "react";
import { toast } from "react-hot-toast";
import { 
  generateAICoPilotResponse, 
  getAIChatHistory, 
  clearAIChatHistory, 
  listAIChatSessions, 
  createAIChatSession, 
  deleteAIChatSession, 
  AIChatSession 
} from "@/lib/actions/question-ai/actions";
import MessageBubble from "./MessageBubble";
import SessionListing from "./SessionListing";
import { Question } from "@/lib/actions/question/actions";
import QuestionTerminal from "./QuestionTerminal";
import { 
  HiOutlineSparkles, 
  HiOutlinePaperAirplane, 
  HiOutlinePaperClip, 
  HiOutlineX, 
  HiOutlineCheck, 
  HiOutlineTrash, 
  HiOutlineViewGrid,
  HiOutlineTag
} from "react-icons/hi";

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
  const [sessions, setSessions] = useState<AIChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [isSidebarLoading, setIsSidebarLoading] = useState(true);
  
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [hasMoreSessions, setHasMoreSessions] = useState(false);
  
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [taggedGroupIds, setTaggedGroupIds] = useState<Set<string>>(new Set());
  const [taggedQuestionIds, setTaggedQuestionIds] = useState<Set<string>>(new Set());

  // Selection state for AI-suggested questions
  const [selectedAIQuestions, setSelectedAIQuestions] = useState<any[]>([]);
  const [selectedSTexts, setSelectedSTexts] = useState<Set<string>>(new Set());

  const scrollRef = useRef<HTMLDivElement>(null);

  // 1. Initial Load: Sessions
  useEffect(() => {
    async function initCoPilot() {
      setIsSidebarLoading(true);
      const res = await listAIChatSessions(orgId, jobId, interviewId);
      
      if (res.success && res.data) {
        setSessions(res.data);
        setHasMoreSessions(res.data.length === 10);
        
        const lastSessionId = localStorage.getItem(`last_ai_session_${interviewId}`);
        const sessionExists = res.data.find(s => s.id === lastSessionId);
        
        if (sessionExists) {
          setActiveSessionId(lastSessionId);
        } else if (res.data.length > 0) {
          setActiveSessionId(res.data[0].id);
        }
      }
      setIsSidebarLoading(false);
      setIsInitialLoading(false);
    }
    initCoPilot();
  }, [orgId, jobId, interviewId]);

  // 2. Load Messages
  useEffect(() => {
    if (!activeSessionId) {
      setMessages([]);
      return;
    }

    async function loadMessages() {
      setIsLoading(true);
      const res = await getAIChatHistory(orgId, jobId, interviewId, activeSessionId!);
      if (res.success && res.data) {
        setMessages(res.data);
      } else {
        setMessages([]);
      }
      setIsLoading(false);
      localStorage.setItem(`last_ai_session_${interviewId}`, activeSessionId!);
    }
    loadMessages();
  }, [activeSessionId, orgId, jobId, interviewId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleLoadMoreSessions = async () => {
    if (isSidebarLoading || !hasMoreSessions) return;
    setIsSidebarLoading(true);
    const lastSession = sessions[sessions.length - 1];
    const res = await listAIChatSessions(orgId, jobId, interviewId, lastSession.updatedAt || undefined);
    if (res.success && res.data) {
      setSessions(prev => [...prev, ...res.data!]);
      setHasMoreSessions(res.data.length === 10);
    }
    setIsSidebarLoading(false);
  };

  const handleCreateNewSession = async () => {
    if (isLoading || isLocked) return;
    setIsLoading(true);
    const res = await createAIChatSession(orgId, jobId, interviewId);
    if (res.success && res.data) {
       const newSession: AIChatSession = {
         id: res.data.id,
         title: "New Chat",
         namingStatus: "PENDING",
         createdAt: new Date().toISOString(),
         updatedAt: new Date().toISOString()
       };
       setSessions(prev => [newSession, ...prev]);
       setActiveSessionId(newSession.id);
    } else {
       toast.error(res.error ?? "Failed to start new chat");
    }
    setIsLoading(false);
  };

  const handleDeleteSession = async (sid: string) => {
    if (!window.confirm("Delete this conversation thread permanently?")) return;
    const res = await deleteAIChatSession(orgId, jobId, interviewId, sid);
    if (res.success) {
      setSessions(prev => prev.filter(s => s.id !== sid));
      if (activeSessionId === sid) {
        setActiveSessionId(null);
        localStorage.removeItem(`last_ai_session_${interviewId}`);
      }
      toast.success("Thread deleted");
    } else {
      toast.error(res.error ?? "Failed to delete thread");
    }
  };

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading || isLocked) return;

    let sid = activeSessionId;
    if (!sid) {
       const sessionRes = await createAIChatSession(orgId, jobId, interviewId);
       if (!sessionRes.success || !sessionRes.data) {
         toast.error("Could not initialize chat session");
         return;
       }
       sid = sessionRes.data.id;
       const newSession: AIChatSession = {
         id: sid,
         title: "New Chat",
         namingStatus: "PENDING",
         createdAt: new Date().toISOString(),
         updatedAt: new Date().toISOString()
       };
       setSessions(prev => [newSession, ...prev]);
       setActiveSessionId(sid);
    }

    const currentInput = input;
    const currentGroupRefs = Array.from(taggedGroupIds);
    const currentQuestionRefs = Array.from(taggedQuestionIds);
    
    // Optimistic Update
    const now = Date.now();
    setMessages(prev => [
      ...prev, 
      { role: "user", content: currentInput, timestamp: { seconds: Math.floor(now/1000), nanoseconds: (now % 1000) * 1e6 } }
    ]);

    setInput("");
    setIsLoading(true);
    setTaggedGroupIds(new Set());
    setTaggedQuestionIds(new Set());

    const res = await generateAICoPilotResponse(
      orgId, 
      jobId, 
      interviewId,
      sid!,
      currentInput, 
      currentGroupRefs,
      currentQuestionRefs
    );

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

      const sessionsRes = await listAIChatSessions(orgId, jobId, interviewId);
      if (sessionsRes.success && sessionsRes.data) {
        setSessions(sessionsRes.data);
      }
    } else {
      toast.error(res.error ?? "Failed to get AI response");
    }
    setIsLoading(false);
  };

  const handleClearHistoryInSession = async () => {
    if (!activeSessionId || isClearing || isLoading || isLocked) return;
    if (!window.confirm("Clear all messages in this thread?")) return;

    setIsClearing(true);
    const res = await clearAIChatHistory(orgId, jobId, interviewId, activeSessionId);
    if (res.success) {
      setMessages([]);
      toast.success("History cleared");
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
      <div className="flex items-center justify-center h-[600px] bg-[var(--color-bg-tertiary)] rounded-xl border border-[var(--color-border)]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[var(--color-primary)]"></div>
      </div>
    );
  }

  return (
    <div className="flex h-[600px] bg-[var(--color-bg-tertiary)] rounded-2xl border border-[var(--color-border)] overflow-hidden shadow-sm relative">
      <SessionListing 
        sessions={sessions}
        activeId={activeSessionId}
        onSelect={setActiveSessionId}
        onCreate={handleCreateNewSession}
        onDelete={handleDeleteSession}
        isLoading={isSidebarLoading}
        onLoadMore={handleLoadMoreSessions}
        hasMore={hasMoreSessions}
      />

      <div className="flex-1 flex flex-col bg-[var(--color-bg-secondary)] relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-bg)]">
          <div className="flex items-center gap-3">
              <HiOutlineSparkles className="w-5 h-5 text-indigo-500" />
              <div>
                <p className="text-[10px] uppercase font-black tracking-widest text-indigo-500/80 leading-none">AI Co-Pilot</p>
                <h4 className="text-xs font-bold text-[var(--color-text)] mt-1 truncate max-w-[200px]">
                  {sessions.find(s => s.id === activeSessionId)?.title || "Start a Thread"}
                </h4>
              </div>
          </div>
          <div className="flex items-center gap-2">
            <button 
                onClick={() => setIsTerminalOpen(!isTerminalOpen)}
                className={`p-2 rounded-lg transition ${isTerminalOpen ? "bg-indigo-500/10 text-indigo-500" : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"}`}
                title="Toggle Question Terminal"
            >
                <HiOutlineViewGrid className="w-5 h-5" />
            </button>
            <button 
                disabled={!activeSessionId || messages.length === 0 || isLoading || isClearing || isLocked}
                onClick={handleClearHistoryInSession}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-red-500 hover:bg-red-500/10 transition disabled:opacity-30"
                title="Clear messages in this session"
            >
                <HiOutlineTrash className="w-4 h-4" />
                <span className="hidden sm:inline">Reset Thread</span>
            </button>
          </div>
        </div>

        {/* Chat Area */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 custom-scrollbar">
          {!activeSessionId ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-8">
              <div className="w-16 h-16 rounded-3xl bg-indigo-500/10 flex items-center justify-center mb-6 animate-pulse">
                <HiOutlineSparkles className="w-8 h-8 text-indigo-500" />
              </div>
              <h3 className="text-lg font-bold text-[var(--color-text)] mb-2">Ready to assist your hiring process.</h3>
              <p className="text-sm text-[var(--color-text-secondary)] max-w-sm">Select a previous conversation from the sidebar or start a fresh thread to brainstorm questions.</p>
              <button 
                onClick={handleCreateNewSession}
                className="mt-6 px-6 py-2.5 rounded-xl bg-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-500/20 hover:scale-[1.02] transition-transform active:scale-95"
              >
                Create New Chat
              </button>
            </div>
          ) : messages.length === 0 && !isLoading ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-8 opacity-50">
              <div className="bg-[var(--color-bg)] p-6 rounded-3xl border border-[var(--color-border)] mb-4">
                <HiOutlineSparkles className="w-10 h-10 text-indigo-500" />
              </div>
              <p className="text-sm font-bold text-[var(--color-text)]">Fresh Thread</p>
              <p className="text-xs mt-1">Ask me anything about this role or specific topics to cover.</p>
            </div>
          ) : (
            <>
              {messages.map((m, i) => (
                <MessageBubble 
                  key={m.id || i} 
                  role={m.role} 
                  content={m.content} 
                  parsed={m.parsed}
                  onSelectQuestion={toggleSelectAIQuestion}
                  selectedQuestionTexts={selectedSTexts}
                />
              ))}
            </>
          )}
          {isLoading && (
            <div className="flex justify-start mb-4">
              <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-4 rounded-2xl rounded-tl-none shadow-sm">
                  <div className="flex gap-1.5">
                      <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                      <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                      <div className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce"></div>
                  </div>
              </div>
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="p-4 bg-[var(--color-bg)] border-t border-[var(--color-border)]">
          {/* Tags Chips */}
          {(taggedGroupIds.size > 0 || taggedQuestionIds.size > 0) && (
            <div className="flex flex-wrap gap-2 mb-3">
              {Array.from(taggedGroupIds).map(gid => (
                <div key={gid} className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-indigo-500 text-white text-[10px] font-bold">
                  <HiOutlineTag className="shrink-0" />
                  <span>Group Ref</span>
                  <button onClick={() => setTaggedGroupIds(prev => {
                    const next = new Set(prev);
                    next.delete(gid);
                    return next;
                  })}>
                    <HiOutlineX className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {Array.from(taggedQuestionIds).map(qid => (
                <div key={qid} className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-indigo-500/10 text-indigo-500 text-[10px] font-bold border border-indigo-500/20">
                  <HiOutlinePaperClip className="shrink-0" />
                  <span>Question Ref</span>
                  <button onClick={() => setTaggedQuestionIds(prev => {
                    const next = new Set(prev);
                    next.delete(qid);
                    return next;
                  })}>
                    <HiOutlineX className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-3">
            <button 
              disabled={!activeSessionId}
              onClick={() => setIsTerminalOpen(!isTerminalOpen)}
              className={`p-2.5 rounded-xl transition ${isTerminalOpen ? "bg-indigo-500/10 text-indigo-500" : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)]"}`}
              title="Attach context from bank"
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
                placeholder={isLocked ? "Interview is locked" : (!activeSessionId ? "Select a chat to begin..." : "Describe the questions you need...")}
                disabled={isLocked}
                rows={1}
                className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] text-[var(--color-text)] rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 transition resize-none pr-10 min-h-[42px]"
              />
              <button 
                disabled={!input.trim() || isLoading || isLocked}
                onClick={handleSendMessage}
                className="absolute right-2 bottom-2 p-1.5 rounded-lg bg-indigo-500 text-white hover:opacity-90 disabled:opacity-30 transition shadow-lg shadow-indigo-500/20"
              >
                <HiOutlinePaperAirplane className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Pending Changes Sticky Bar */}
        {selectedAIQuestions.length > 0 && (
          <div className="absolute bottom-0 left-0 right-0 bg-indigo-600 text-white px-6 py-4 flex items-center justify-between shadow-2xl animate-in slide-in-from-bottom-full duration-500 z-10">
             <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center font-black text-lg">
                  {selectedAIQuestions.length}
                </div>
                <div>
                  <p className="text-sm font-bold">Questions Selected</p>
                  <p className="text-[10px] uppercase font-black opacity-70 tracking-widest">Ready to sync with interview bank</p>
                </div>
             </div>
             <div className="flex gap-3">
                <button 
                  onClick={() => { setSelectedAIQuestions([]); setSelectedSTexts(new Set()); }}
                  className="px-4 py-2 text-xs font-bold hover:bg-white/10 rounded-xl transition"
                >
                  Clear Selection
                </button>
                <button 
                  onClick={handleCommit}
                  className="bg-white text-indigo-600 px-6 py-2 rounded-xl text-xs font-black shadow-lg hover:scale-105 transition-transform active:scale-95"
                >
                  Sync to Bank
                </button>
             </div>
          </div>
        )}
      </div>

      {/* Terminal Sidebar */}
      <div 
        className={`w-72 border-l border-[var(--color-border)] transform transition-transform duration-300 ease-in-out absolute lg:relative inset-y-0 right-0 z-20 bg-[var(--color-bg)] ${
          isTerminalOpen ? "translate-x-0" : "translate-x-full lg:hidden"
        }`}
      >
        <div className="h-full flex flex-col">
          <div className="lg:hidden p-4 border-b border-[var(--color-border)] flex justify-end">
            <button onClick={() => setIsTerminalOpen(false)}>
              <HiOutlineX className="w-5 h-5" />
            </button>
          </div>
          <QuestionTerminal 
            orgId={orgId}
            jobId={jobId}
            interviewId={interviewId}
            taggedGroupIds={taggedGroupIds}
            taggedQuestionIds={taggedQuestionIds}
            onTagGroup={(gid) => setTaggedGroupIds(prev => {
              const next = new Set(prev);
              if (next.has(gid)) next.delete(gid);
              else next.add(gid);
              return next;
            })}
            onTagQuestion={(qid) => setTaggedQuestionIds(prev => {
              const next = new Set(prev);
              if (next.has(qid)) next.delete(qid);
              else next.add(qid);
              return next;
            })}
          />
        </div>
      </div>
    </div>
  );
}
