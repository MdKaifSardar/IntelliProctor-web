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
  updateAIChatSessionModel,
  AIChatSession 
} from "@/lib/actions/question-ai/actions";
import MessageBubble from "./MessageBubble";
import SessionListing from "./SessionListing";
import { Question } from "@/lib/actions/question/actions";
import QuestionTerminal from "./QuestionTerminal";
import ConfirmModal from "../ConfirmModal";
import { 
  AIChatMessageSkeleton, 
  SessionListingSkeleton 
} from "../ui/Skeleton/AICopilotSkeletons";
import { SUPPORTED_MODELS, DEFAULT_MODEL_ID } from "@/lib/ai/models";
import { 
  HiOutlineSparkles, 
  HiOutlinePaperAirplane, 
  HiOutlinePaperClip, 
  HiOutlineX, 
  HiOutlineCheck, 
  HiOutlineTrash, 
  HiOutlineViewGrid,
  HiOutlineTag,
  HiOutlineMenuAlt2,
  HiOutlineChevronDown,
  HiOutlineRefresh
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
  
  // Responsive / Toggle States
  const [isHistoryOpen, setIsHistoryOpen] = useState(true);
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // Modal States
  const [deleteModal, setDeleteModal] = useState<{ isOpen: boolean; sessionId: string | null }>({
    isOpen: false,
    sessionId: null
  });
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [isUpdatingModel, setIsUpdatingModel] = useState(false);

  const [taggedGroupIds, setTaggedGroupIds] = useState<Set<string>>(new Set());
  const [taggedQuestionIds, setTaggedQuestionIds] = useState<Set<string>>(new Set());

  // Selection state for AI-suggested questions
  const [selectedAIQuestions, setSelectedAIQuestions] = useState<any[]>([]);
  const [selectedSTexts, setSelectedSTexts] = useState<Set<string>>(new Set());

  const scrollRef = useRef<HTMLDivElement>(null);

  // Sync mobile state
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (mobile) {
        setIsHistoryOpen(false);
        setIsTerminalOpen(false);
      }
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const activeSession = sessions.find(s => s.id === activeSessionId);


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
         modelId: DEFAULT_MODEL_ID,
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
    setDeleteModal({ isOpen: true, sessionId: sid });
  };

  const confirmDeleteSession = async () => {
    const sid = deleteModal.sessionId;
    if (!sid) return;

    setIsLoading(true);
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
    setIsLoading(false);
    setDeleteModal({ isOpen: false, sessionId: null });
  };

  const handleModelChange = async (newModelId: string) => {
    if (!activeSessionId || isUpdatingModel || isLocked) return;
    setIsUpdatingModel(true);
    const res = await updateAIChatSessionModel(orgId, jobId, interviewId, activeSessionId, newModelId);
    if (res.success) {
      setSessions(prev => prev.map(s => s.id === activeSessionId ? { ...s, modelId: newModelId } : s));
      toast.success(`Switched to ${SUPPORTED_MODELS.find(m => m.id === newModelId)?.name}`);
    } else {
      toast.error(res.error ?? "Failed to update model");
    }
    setIsUpdatingModel(false);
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
         modelId: DEFAULT_MODEL_ID,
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
    setClearModalOpen(true);
  };

  const confirmClearHistory = async () => {
    if (!activeSessionId) return;
    setIsClearing(true);
    const res = await clearAIChatHistory(orgId, jobId, interviewId, activeSessionId);
    if (res.success) {
      setMessages([]);
      toast.success("History cleared");
    } else {
      toast.error(res.error ?? "Failed to clear context");
    }
    setIsClearing(false);
    setClearModalOpen(false);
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
      <div className="flex h-[600px] bg-[var(--color-bg-tertiary)] rounded-2xl border border-[var(--color-border)] overflow-hidden">
        <div className="w-[220px] border-r border-[var(--color-border)] p-4">
           <div className="h-10 bg-[var(--color-bg-tertiary)] rounded-xl mb-6 animate-pulse" />
           <SessionListingSkeleton />
        </div>
        <div className="flex-1 p-6">
           <AIChatMessageSkeleton />
        </div>
      </div>
    );
  }


  return (
    <div className="flex h-[600px] bg-[var(--color-bg-tertiary)] rounded-2xl border border-[var(--color-border)] overflow-hidden shadow-sm relative group/chat-layout">
      
      {/* 1. Session History Sidebar (Responsive Drawer) */}
      <div className={`
        ${isMobile ? "fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm transition-opacity" : "relative border-r border-[var(--color-border)] transition-all duration-300"}
        ${isMobile && !isHistoryOpen ? "opacity-0 pointer-events-none" : "opacity-100"}
      `}
      onClick={() => isMobile && setIsHistoryOpen(false)}
      >
        <div className={`
          h-full bg-[var(--color-bg)] transition-transform duration-300 flex flex-col
          ${isMobile ? "w-64 shadow-2xl" : "w-[220px]"}
          ${!isHistoryOpen && isMobile ? "-translate-x-full" : "translate-x-0"}
          ${!isHistoryOpen && !isMobile ? "w-0 -translate-x-full" : ""}
        `}
        onClick={e => e.stopPropagation()}
        >
          {isMobile && (
            <div className="p-3 flex justify-end lg:hidden">
              <button onClick={() => setIsHistoryOpen(false)} className="p-2 rounded-lg hover:bg-[var(--color-bg-tertiary)]">
                <HiOutlineX className="w-5 h-5 text-[var(--color-text-secondary)]" />
              </button>
            </div>
          )}
          <SessionListing 
            sessions={sessions}
            activeId={activeSessionId}
            onSelect={(id) => {
              setActiveSessionId(id);
              if (isMobile) setIsHistoryOpen(false);
            }}
            onCreate={handleCreateNewSession}
            onDelete={handleDeleteSession}
            isLoading={isSidebarLoading}
            onLoadMore={handleLoadMoreSessions}
            hasMore={hasMoreSessions}
          />
        </div>
      </div>

      {/* 2. Main Chat Area */}
      <div className="flex-1 flex flex-col bg-[var(--color-bg-secondary)] relative overflow-hidden min-w-0">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg)] h-14 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
              <button 
                onClick={() => setIsHistoryOpen(prev => !prev)}
                className="p-2 -ml-2 rounded-lg hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] transition-colors"
              >
                <HiOutlineMenuAlt2 className="w-5 h-5" />
              </button>
              <HiOutlineSparkles className="w-4 h-4 text-indigo-500 shrink-0 hidden sm:block" />
              <div className="min-w-0">
                <p className="text-[9px] uppercase font-black tracking-widest text-indigo-500/80 leading-none truncate">AI Co-Pilot</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                   <h4 className="text-xs font-bold text-[var(--color-text)] truncate max-w-[120px] sm:max-w-none">
                     {activeSession?.title || "New Chat"}
                   </h4>
                </div>
              </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Model Switcher */}
            <div className="relative group/model">
              <button 
                disabled={!activeSessionId || isUpdatingModel}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-secondary)] hover:bg-[var(--color-bg-tertiary)] transition-all disabled:opacity-50 ${isUpdatingModel ? 'animate-pulse' : ''}`}
              >
                <div className="hidden sm:block">
                  <p className="text-[8px] uppercase font-bold text-[var(--color-text-secondary)] leading-none text-left">Current Model</p>
                  <p className="text-[10px] font-bold text-[var(--color-text)] mt-0.5">
                    {SUPPORTED_MODELS.find(m => m.id === (activeSession?.modelId || DEFAULT_MODEL_ID))?.name.split(' ').pop()}
                  </p>
                </div>
                {isUpdatingModel ? <HiOutlineRefresh className="w-3 h-3 animate-spin"/> : <HiOutlineChevronDown className="w-3.5 h-3.5 opacity-50" />}
              </button>
              
              {/* Dropdown Meta */}
              <div className="absolute right-0 top-full mt-1 w-52 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl shadow-xl p-1 opacity-0 pointer-events-none group-hover/model:opacity-100 group-hover/model:pointer-events-auto transition-all z-[70] origin-top-right">
                <p className="px-2 py-1.5 text-[9px] font-black uppercase text-[var(--color-text-secondary)] border-b border-[var(--color-border)] mb-1">Select Model</p>
                {SUPPORTED_MODELS.map(model => (
                  <button
                    key={model.id}
                    onClick={() => handleModelChange(model.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg flex flex-col gap-0.5 transition ${activeSession?.modelId === model.id ? 'bg-indigo-500/5 text-indigo-500' : 'hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]'}`}
                  >
                    <span className="text-xs font-bold">{model.name}</span>
                    <span className="text-[9px] opacity-60 line-clamp-1">{model.description}</span>
                  </button>
                ))}
              </div>
            </div>

            <button 
              onClick={() => setIsTerminalOpen(prev => !prev)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${isTerminalOpen ? 'bg-indigo-500 text-white shadow-lg' : 'bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-border)]'}`}
            >
              <HiOutlineTag className="w-4 h-4" />
              <span className="hidden sm:inline">Context</span>
              {(taggedGroupIds.size > 0 || taggedQuestionIds.size > 0) && (
                <span className={`w-2 h-2 rounded-full ${isTerminalOpen ? 'bg-white' : 'bg-indigo-500'} animate-pulse`} />
              )}
            </button>
          </div>
        </div>

        {/* Messages */}
        <div 
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-[var(--color-bg-secondary)]"
        >
          {!activeSessionId ? (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-4 opacity-50">
              <HiOutlineSparkles className="w-12 h-12 text-indigo-500 opacity-20" />
              <div>
                <p className="text-sm font-bold text-[var(--color-text)]">AI Co-Pilot Ready</p>
                <p className="text-[10px] text-[var(--color-text-secondary)] mt-1">Start a new thread to generate questions or syllabus.</p>
              </div>
            </div>
          ) : isLoading && messages.length === 0 ? (
            <AIChatMessageSkeleton />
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
              {isLoading && messages.length > 0 && (
                <div className="flex justify-start pl-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="bg-[var(--color-bg)] border border-[var(--color-border)] p-3 rounded-2xl rounded-tl-sm flex gap-1.5 shadow-sm">
                    <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Input Area */}
        <div className="p-4 bg-[var(--color-bg)] border-t border-[var(--color-border)]">
          <div className="max-w-4xl mx-auto space-y-3">
             {/* Selected/Commit UI */}
             {selectedAIQuestions.length > 0 && (
               <div className="flex items-center justify-between p-2.5 bg-indigo-500/10 rounded-xl border border-indigo-500/20 animate-in slide-in-from-bottom-4">
                  <p className="text-[10px] font-bold text-indigo-600 px-2">
                    {selectedAIQuestions.length} suggested questions selected
                  </p>
                  <div className="flex gap-2">
                    <button 
                      onClick={() => { setSelectedAIQuestions([]); setSelectedSTexts(new Set()); }}
                      className="p-1.5 rounded-lg hover:bg-white/50 text-indigo-600"
                    >
                      <HiOutlineX className="w-4 h-4" />
                    </button>
                    <button 
                      onClick={handleCommit}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500 text-white rounded-lg text-[10px] font-black hover:opacity-90 shadow-lg"
                    >
                      <HiOutlineCheck className="w-3.5 h-3.5" />
                      ADD TO INTERVIEW
                    </button>
                  </div>
               </div>
             )}

             <div className="relative flex items-end gap-3">
                <div className="relative flex-1 group">
                   <textarea 
                     value={input}
                     onChange={(e) => setInput(e.target.value)}
                     onKeyDown={(e) => {
                       if (e.key === 'Enter' && !e.shiftKey) {
                         e.preventDefault();
                         handleSendMessage();
                       }
                     }}
                     placeholder={activeSessionId ? "Ask the Co-Pilot to generate, edit or explain..." : "Type your first message to start..."}
                     className="w-full bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl px-4 py-3.5 pr-12 text-xs text-[var(--color-text)] focus:outline-none focus:ring-1 focus:ring-indigo-500/30 focus:border-indigo-500/50 resize-none min-h-[50px] max-h-[150px] transition-all"
                     rows={1}
                   />
                   <div className="absolute right-3 bottom-3 flex items-center gap-2">
                      <button 
                        disabled={isLoading || isLocked}
                        className="p-1.5 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] transition disabled:opacity-30"
                      >
                        <HiOutlinePaperClip className="w-4 h-4" />
                      </button>
                   </div>
                </div>
                <button 
                  onClick={handleSendMessage}
                  disabled={!input.trim() || isLoading || isLocked}
                  className="h-[48px] px-6 text-white bg-indigo-500 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:opacity-90 transition shadow-lg shadow-indigo-500/20 disabled:opacity-50 disabled:shadow-none shrink-0 flex items-center gap-2"
                >
                  <span className="hidden sm:inline">Send</span>
                  <HiOutlinePaperAirplane className="w-3.5 h-3.5 rotate-90" />
                </button>
             </div>
             
             <div className="flex items-center justify-between px-1">
               <p className="text-[9px] text-[var(--color-text-secondary)] opacity-40">
                 Shift + Enter for newline • AI may generate inaccurate info
               </p>
               {activeSessionId && (
                 <button 
                   onClick={handleClearHistoryInSession}
                   className="text-[9px] font-bold text-red-500 hover:underline uppercase tracking-tighter opacity-70 hover:opacity-100 transition"
                 >
                   Clear History
                 </button>
               )}
             </div>
          </div>
        </div>
      </div>

      {/* 3. Question Terminal Sidebar (Responsive Drawer) */}
      <div className={`
        ${isMobile ? "fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm transition-opacity" : "relative border-l border-[var(--color-border)] transition-all duration-300"}
        ${isMobile && !isTerminalOpen ? "opacity-0 pointer-events-none" : "opacity-100"}
      `}
      onClick={() => isMobile && setIsTerminalOpen(false)}
      >
        <div className={`
          h-full bg-[var(--color-bg)] transition-transform duration-300
          ${isMobile ? "w-80 ml-auto shadow-2xl" : "w-[280px]"}
          ${!isTerminalOpen && isMobile ? "translate-x-full" : "translate-x-0"}
          ${!isTerminalOpen && !isMobile ? "w-0 translate-x-full" : ""}
        `}
        onClick={e => e.stopPropagation()}
        >
          {isMobile && (
            <div className="p-3 flex justify-start lg:hidden border-b border-[var(--color-border)]">
              <button onClick={() => setIsTerminalOpen(false)} className="p-2 rounded-lg hover:bg-[var(--color-bg-tertiary)]">
                <HiOutlineX className="w-5 h-5 text-[var(--color-text-secondary)]" />
              </button>
              <h4 className="ml-2 text-sm font-bold flex items-center gap-2">
                 <HiOutlineTag className="text-indigo-500" /> Referable Context
              </h4>
            </div>
          )}
          <QuestionTerminal
            orgId={orgId}
            jobId={jobId}
            interviewId={interviewId}
            taggedGroupIds={taggedGroupIds}
            taggedQuestionIds={taggedQuestionIds}
            onTagGroup={(gid: string) => {
              setTaggedGroupIds(prev => {
                const next = new Set(prev);
                if (next.has(gid)) next.delete(gid);
                else next.add(gid);
                return next;
              });
            }}
            onTagQuestion={(qid: string) => {
              setTaggedQuestionIds(prev => {
                const next = new Set(prev);
                if (next.has(qid)) next.delete(qid);
                else next.add(qid);
                return next;
              });
            }}
          />

        </div>
      </div>

      {/* 4. Persistence Modals */}
      <ConfirmModal 
        isOpen={deleteModal.isOpen}
        title="Delete Thread?"
        message="This conversation history will be permanently removed. This action cannot be undone."
        confirmLabel="Delete Permanently"
        variant="danger"
        isLoading={isLoading}
        onConfirm={confirmDeleteSession}
        onCancel={() => setDeleteModal({ isOpen: false, sessionId: null })}
      />

      <ConfirmModal 
        isOpen={clearModalOpen}
        title="Clear Messages?"
        message="All messages in this thread will be cleared, but the thread itself will remain. AI will lose recent context."
        confirmLabel="Clear Now"
        variant="warning"
        isLoading={isClearing}
        onConfirm={confirmClearHistory}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  );
}
