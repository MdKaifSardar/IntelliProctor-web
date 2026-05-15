import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import useSWR, { useSWRConfig } from "swr";
import { toast } from "react-hot-toast";
import {
  generateAICoPilotResponse,
  getAIChatHistory,
  clearAIChatHistory,
  listAIChatSessions,
  createAIChatSession,
  deleteAIChatSession,
  updateAIChatSessionModel,
  deleteAIChatMessages,
  renameAIChatSession,
  AIChatSession,
} from "@/lib/actions/question-ai/actions";
import MessageBubble from "./MessageBubble";
import SessionListing from "./SessionListing";
import { Question } from "@/lib/models/question";
import { QuestionGroup } from "@/lib/models/group";
import QuestionTerminal from "./QuestionTerminal";
import ConfirmModal from "../ConfirmModal";
import { getQuestionSignature } from "@/lib/ai/utils/normalization";
import {
  AIChatMessageSkeleton,
  SessionListingSkeleton,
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
  HiOutlineChevronUp,
  HiOutlineRefresh,
  HiOutlineCode,
  HiOutlineArrowsExpand,
  HiOutlineDatabase,
} from "react-icons/hi";
import { getTruncatedLabel } from "@/lib/utils/label-utils";

interface CoPilotChatProps {
  orgId: string;
  jobId: string;
  interviewId: string;
  existingQuestions: Question[];
  existingGroups: QuestionGroup[];
  onCommit: (proposedQuestions: any[]) => Promise<void>;
  isLocked: boolean;
  // Selection Props (Now parent-owned for better sync)
  selectedAIQuestions: any[];
  selectedSTexts: Set<string>;
  onToggleSelection: (q: any, isSelected: boolean) => void;
  refreshSignal: number;
}

export default function CoPilotChat({
  orgId,
  jobId,
  interviewId,
  existingQuestions,
  existingGroups,
  onCommit,
  isLocked,
  selectedAIQuestions,
  selectedSTexts,
  onToggleSelection,
  refreshSignal,
}: CoPilotChatProps) {
  const { mutate } = useSWRConfig();
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  // --- SWR Fetchers ---
  const fetchSessions = async () => {
    const res = await listAIChatSessions(orgId, jobId, interviewId);
    if (!res.success) throw new Error(res.error);
    setHasMoreSessions((res.data || []).length === 10);
    return res.data || [];
  };

  const fetchMessages = async (key: string) => {
    const sid = key.replace("messages-", "");
    const res = await getAIChatHistory(orgId, jobId, interviewId, sid);
    if (!res.success) throw new Error(res.error);
    return res.data || [];
  };

  // --- SWR Hooks ---
  const { data: rawSessions, isLoading: isSidebarLoading } = useSWR(
    `sessions-${orgId}-${jobId}-${interviewId}`,
    fetchSessions,
    { revalidateOnFocus: false }
  );
  const sessions = rawSessions || [];

  const { data: rawMessages, isLoading: isHistoryLoading } = useSWR(
    activeSessionId ? `messages-${activeSessionId}` : null,
    fetchMessages,
    { revalidateOnFocus: false }
  );
  const messages = rawMessages || [];

  // Memoize existing question signatures for efficient duplicate matching
  const existingSignatures = useMemo(() => {
    return new Set(existingQuestions.map((q) => getQuestionSignature(q.text)));
  }, [existingQuestions]);

  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isAborting, setIsAborting] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isSessionCreating, setIsSessionCreating] = useState(false);
  const [hasMoreSessions, setHasMoreSessions] = useState(false);
  const [generatingSessionIds, setGeneratingSessionIds] = useState<Set<string>>(
    new Set(),
  );
  const [abortingSessionIds, setAbortingSessionIds] = useState<Set<string>>(
    new Set(),
  );
  const [isFullScreen, setIsFullScreen] = useState(false);
  const pendingAborts = useRef<Set<string>>(new Set());

  const activeSessionIdRef = useRef<string | null>(activeSessionId);
  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  // Responsive / Toggle States
  const [isHistoryOpen, setIsHistoryOpen] = useState(
    typeof window !== "undefined" ? window.innerWidth >= 1024 : false,
  );
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(
    typeof window !== "undefined" ? window.innerWidth < 1024 : false,
  );
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);

  // Modal States
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    sessionId: string | null;
  }>({
    isOpen: false,
    sessionId: null,
  });
  const [clearModalOpen, setClearModalOpen] = useState(false);
  const [isUpdatingModel, setIsUpdatingModel] = useState(false);

  const [taggedGroupIds, setTaggedGroupIds] = useState<Set<string>>(new Set());
  const [taggedQuestionIds, setTaggedQuestionIds] = useState<Set<string>>(
    new Set(),
  );
  const [taggedMessageIds, setTaggedMessageIds] = useState<Set<string>>(new Set());
  const [isContextPanelOpen, setIsContextPanelOpen] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-expand textarea height
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    // Reset height to shrink if needed
    textarea.style.height = "auto";
    // Set to scrollHeight
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [input]);

  // Sync mobile state
  useEffect(() => {
    setIsMounted(true);
    const checkMobile = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (mobile) {
        setIsHistoryOpen(false);
        setIsTerminalOpen(false);
      } else {
        setIsHistoryOpen(true);
      }
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const activeSession = sessions.find((s) => s.id === activeSessionId);

  // 1. Auto-select session on initial load
  useEffect(() => {
    if (sessions.length > 0 && !activeSessionId) {
      const lastSessionId = localStorage.getItem(`last_ai_session_${interviewId}`);
      const sessionExists = sessions.find((s) => s.id === lastSessionId);
      if (sessionExists) {
        setActiveSessionId(lastSessionId);
      } else {
        setActiveSessionId(sessions[0].id);
      }
    }
  }, [sessions, activeSessionId, interviewId]);

  // 2. Sync Loading State and LocalStorage when switching sessions
  useEffect(() => {
    if (!activeSessionId) return;
    
    if (generatingSessionIds.has(activeSessionId)) {
      setIsLoading(true);
    } else {
      setIsLoading(false);
    }
    
    localStorage.setItem(`last_ai_session_${interviewId}`, activeSessionId);
  }, [activeSessionId, generatingSessionIds, interviewId]);

  // 3. Auto-scroll chat
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, isFullScreen]); // Tag sizes removed to prevent disruptive scrolling

  // 3.1 ESC key to exit full screen
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullScreen(false);
    };
    if (isFullScreen) {
      window.addEventListener("keydown", handleEsc);
    }
    return () => window.removeEventListener("keydown", handleEsc);
  }, [isFullScreen]);

  const handleLoadMoreSessions = async () => {
    if (isSidebarLoading || !hasMoreSessions) return;
    const lastSession = sessions[sessions.length - 1];
    const res = await listAIChatSessions(
      orgId,
      jobId,
      interviewId,
      lastSession.updatedAt || undefined,
    );
    if (res.success && res.data) {
      mutate(
        `sessions-${orgId}-${jobId}-${interviewId}`,
        (prev: any[] = []) => [...prev, ...res.data!],
        false
      );
      setHasMoreSessions(res.data.length === 10);
    }
  };

  const handleCreateNewSession = async () => {
    if (isLoading || isLocked || isSessionCreating) return;
    setIsSessionCreating(true);
    const res = await createAIChatSession(orgId, jobId, interviewId);
    if (res.success && res.data) {
      const newSession: AIChatSession = {
        id: res.data.id,
        title: "New Chat",
        modelId: DEFAULT_MODEL_ID,
        namingStatus: "PENDING",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      mutate(
        `sessions-${orgId}-${jobId}-${interviewId}`,
        (prev: any[] = []) => [newSession, ...prev],
        false
      );
      mutate(`messages-${res.data.id}`, [], false);
      setActiveSessionId(newSession.id);
    } else {
      toast.error(res.error ?? "Failed to start new chat");
    }
    setIsSessionCreating(false);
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
      mutate(
        `sessions-${orgId}-${jobId}-${interviewId}`,
        (prev: any[] = []) => prev.filter((s) => s.id !== sid),
        false
      );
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
    const res = await updateAIChatSessionModel(
      orgId,
      jobId,
      interviewId,
      activeSessionId,
      newModelId,
    );
    if (res.success) {
      mutate(
        `sessions-${orgId}-${jobId}-${interviewId}`,
        (prev: any[] = []) =>
          prev.map((s) =>
            s.id === activeSessionId ? { ...s, modelId: newModelId } : s
          ),
        false
      );
      toast.success(
        `Switched to ${SUPPORTED_MODELS.find((m) => m.id === newModelId)?.name}`,
      );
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
        updatedAt: new Date().toISOString(),
      };
      mutate(
        `sessions-${orgId}-${jobId}-${interviewId}`,
        (prev: any[] = []) => [newSession, ...prev],
        false
      );
      setActiveSessionId(sid);
    }

    const currentInput = input;
    const currentGroupRefs = Array.from(taggedGroupIds);
    const currentQuestionRefs = Array.from(taggedQuestionIds);
    const currentMessageRefs = Array.from(taggedMessageIds);

    // Construct local references for optimistic rendering
    const localRefs: {
      type: "GROUP" | "QUESTION" | "MESSAGE";
      id: string;
      label: string;
    }[] = [];
    currentGroupRefs.forEach((gid) => {
      localRefs.push({
        type: "GROUP",
        id: gid,
        label:
          existingGroups.find((g) => g.id === gid)?.name || "Unnamed Group",
      });
    });
    currentQuestionRefs.forEach((qid) => {
      const q = existingQuestions.find((item) => item.id === qid);
      if (q && !currentGroupRefs.includes(q.groupId || "")) {
        localRefs.push({
          type: "QUESTION",
          id: qid,
          label: q.text.substring(0, 50) + (q.text.length > 50 ? "..." : ""),
        });
      }
    });
    currentMessageRefs.forEach((mid) => {
      const m = messages.find(msg => msg.id === mid);
      if (m) {
        const label = m.role === "model" ? (m.parsed?.message || "AI Response") : m.content;
        localRefs.push({
          type: "MESSAGE",
          id: mid,
          label: label.substring(0, 30) + (label.length > 30 ? "..." : ""),
        });
      }
    });

    // Optimistic Update
    const now = Date.now();
    const optimisticId = `opt-${now}`;
    mutate(
      `messages-${sid}`,
      (prev: any[] = []) => [
        ...prev,
        {
          id: optimisticId, // Assign unique temp ID
          role: "user",
          content: currentInput,
          references: localRefs,
          timestamp: {
            seconds: Math.floor(now / 1000),
            nanoseconds: (now % 1000) * 1e6,
          },
        },
      ],
      false
    );

    setInput("");
    setIsLoading(true);
    setGeneratingSessionIds((prev) => new Set(prev).add(sid!));
    setTaggedGroupIds(new Set());
    setTaggedQuestionIds(new Set());
    setTaggedMessageIds(new Set());

    const res = await generateAICoPilotResponse(
      orgId,
      jobId,
      interviewId,
      sid!,
      currentInput,
      currentGroupRefs,
      currentQuestionRefs,
      currentMessageRefs,
      localRefs
    );


    // Cleanup generation tracking
    setGeneratingSessionIds((prev) => {
      const next = new Set(prev);
      next.delete(sid!);
      return next;
    });

    // 10. Background Cleanup & Finalization (ALWAYS runs regardless of current session)
    const wasAbortedLocally = pendingAborts.current.has(sid!);
    pendingAborts.current.delete(sid!);

    // Helper to clear the 'Aborting...' indicator independently
    const clearAbortingTag = () => {
      setAbortingSessionIds((prev) => {
        const n = new Set(prev);
        n.delete(sid!);
        return n;
      });
    };

    if (wasAbortedLocally) {
      if (res.success && res.messageIds) {
        // Background cleanup of aborted messages
        const cleanupRes = await deleteAIChatMessages(
          orgId,
          jobId,
          interviewId,
          sid!,
          res.messageIds,
        );
        clearAbortingTag();
        if (cleanupRes.success) {
          toast.success("Aborted successfully");
        } else {
          toast.error("Abort cleanup failed: Messages may remain in history.", {
            duration: 4000,
          });
          // If we are currently looking at this session, we need to restore UI to match DB
          if (sid === activeSessionIdRef.current) {
            const responseNow = Date.now();
            const userMsg = {
              role: "user" as const,
              content: currentInput,
              references: localRefs,
              timestamp: {
                seconds: Math.floor(now / 1000),
                nanoseconds: (now % 1000) * 1e6,
              },
            };
            const aiMessage = {
              id: res.messageIds?.[1],
              role: "model" as const,
              content: JSON.stringify(res.data),
              parsed: res.data!,
              timestamp: {
                seconds: Math.floor(responseNow / 1000),
                nanoseconds: (responseNow % 1000) * 1e6,
              },
            };
            mutate(
              `messages-${sid}`,
              (prev: any[] = []) => [...prev, userMsg, aiMessage],
              false
            );
          }
        }
      } else {
        // Signal arrived but server failed or didn't save anyway
        clearAbortingTag();
        toast.success("Aborted successfully");
      }
    }

    // Remove the abort from tracking
    setGeneratingSessionIds((prev) => {
      const next = new Set(prev);
      next.delete(sid!);
      return next;
    });

    // Handle normal (non-aborted) success/failure via GLOBAL MUTATOR
    if (!wasAbortedLocally) {
      if (res.success && res.data) {
        const responseNow = Date.now();
        mutate(
          `messages-${sid}`,
          (prev: any[] = []) => {
            const newArray = [...prev];
            const lastMsg = newArray[newArray.length - 1];
            if (lastMsg && lastMsg.role === "user" && lastMsg.id.startsWith("opt-")) {
              lastMsg.id = res.messageIds?.[0] || lastMsg.id; // Overwrite fake ID!
            }
            newArray.push({
              id: res.messageIds?.[1],
              role: "model" as const,
              content: JSON.stringify(res.data),
              parsed: res.data,
              timestamp: {
                seconds: Math.floor(responseNow / 1000),
                nanoseconds: (responseNow % 1000) * 1e6,
              },
            });
            return newArray;
          },
          false
        );

        // Revalidate sessions to update titles and timestamps
        mutate(`sessions-${orgId}-${jobId}-${interviewId}`);
      } else if (!res.success) {
        toast.error(res.error ?? "Failed to get AI response");
        mutate(
          `messages-${sid}`,
          (prev: any[] = []) => {
            const m = prev[prev.length - 1];
            if (m && m.role === "user" && sid === activeSessionIdRef.current) setInput(m.content);
            return prev.slice(0, -1);
          },
          false
        );
      }
    }

    if (sid === activeSessionIdRef.current) {
      setIsLoading(false);
    }
  };

  const handleClearHistoryInSession = async () => {
    if (!activeSessionId || isClearing || isLoading || isLocked) return;
    setClearModalOpen(true);
  };

  const confirmClearHistory = async () => {
    if (!activeSessionId) return;
    setIsClearing(true);
    const res = await clearAIChatHistory(
      orgId,
      jobId,
      interviewId,
      activeSessionId,
    );
    if (res.success) {
      mutate(`messages-${activeSessionId}`, [], false);
      toast.success("History cleared");
    } else {
      toast.error(res.error ?? "Failed to clear context");
    }
    setIsClearing(false);
    setClearModalOpen(false);
  };

  const toggleSelectAIQuestion = useCallback(
    (q: any, isSelected: boolean) => {
      onToggleSelection(q, isSelected);
    },
    [onToggleSelection],
  );

  const handleToggleTag = useCallback((mid: string) => {
    setTaggedMessageIds(prev => {
      const next = new Set(prev);
      if (next.has(mid)) {
        next.delete(mid);
      } else {
        next.add(mid);
        setIsContextPanelOpen(true);
      }
      return next;
    });
  }, []);

  const handleCommit = async () => {
    if (selectedAIQuestions.length === 0) return;
    await onCommit(selectedAIQuestions);
    // NOTE: Selections are NO LONGER cleared here.
    // They are cleared by parent after successful sync or removal.
  };

  return (
    <div
      className={`
      flex bg-[var(--color-bg-tertiary)] overflow-hidden transition-all duration-300
      ${
        isFullScreen
          ? "fixed inset-0 z-[1000] h-screen rounded-none"
          : "relative h-[600px] rounded-2xl border border-[var(--color-border)] shadow-sm group/chat-layout"
      }
    `}
    >
      {/* 1. Integrated Session History (Left Sidebar) */}
      <div
        className={`
        ${isMobile ? `fixed inset-0 z-[100] ${isMounted ? "transition-all duration-500" : ""}` : `relative border-r border-[var(--color-border)] bg-[var(--color-bg)] ${isMounted ? "transition-all duration-500" : ""} overflow-hidden`}
        ${isMobile && !isHistoryOpen ? "invisible pointer-events-none" : "visible"}
        ${!isMobile && isHistoryOpen ? "w-[280px]" : !isMobile ? "w-0 border-none" : "w-full"}
      `}
      >
        {/* Mobile Backdrop */}
        {isMobile && (
          <div
            className={`absolute inset-0 bg-black/40 backdrop-blur-sm ${isMounted ? "transition-opacity duration-500" : ""} ${isHistoryOpen ? "opacity-100" : "opacity-0"}`}
            onClick={() => setIsHistoryOpen(false)}
          />
        )}

        <div
          className={`
          bg-[var(--color-bg)] flex flex-col ${isMounted ? "transition-all duration-500" : ""}
          ${
            isMobile
              ? "absolute top-4 bottom-4 left-4 w-80 max-w-[calc(100%-2rem)] shadow-2xl z-[150] rounded-3xl border border-[var(--color-border)] overflow-hidden h-auto"
              : "w-full h-full"
          }
          ${isMobile && !isHistoryOpen ? "-translate-x-[110%] opacity-0" : "translate-x-0 opacity-100"}
        `}
        >
          <div className="p-4 flex items-center justify-between border-b border-[var(--color-border)]">
            <h4 className="text-[10px] font-black uppercase tracking-widest text-[var(--color-text-secondary)] opacity-60">
              Recruitment Threads
            </h4>
            {isMobile && (
              <button
                onClick={() => setIsHistoryOpen(false)}
                className="p-2 rounded-xl hover:bg-[var(--color-bg-tertiary)] transition cursor-pointer"
              >
                <HiOutlineX className="w-5 h-5 text-[var(--color-text-secondary)]" />
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto custom-scrollbar">
            {isSidebarLoading && sessions.length === 0 ? (
              <div className="py-4">
                <div className="h-8 bg-[var(--color-bg-tertiary)] rounded-xl mx-4 mb-4 animate-pulse" />
                <SessionListingSkeleton />
              </div>
            ) : (
              <SessionListing
                sessions={sessions}
                activeId={activeSessionId}
                onSelect={(id) => {
                  setActiveSessionId(id);
                  if (isMobile) setIsHistoryOpen(false);
                }}
                onCreate={handleCreateNewSession}
                onDelete={handleDeleteSession}
                onClearHistory={async (id) => {
                  if (activeSessionId === id) {
                    setClearModalOpen(true);
                  } else {
                    // For background sessions, clear immediately without modal to avoid UX jumping
                    setIsClearing(true);
                    const res = await clearAIChatHistory(
                      orgId,
                      jobId,
                      interviewId,
                      id,
                    );
                    if (res.success) toast.success("History cleared");
                    else toast.error(res.error ?? "Failed to clear");
                    setIsClearing(false);
                  }
                }}
                isLoading={isSidebarLoading}
                onLoadMore={handleLoadMoreSessions}
                hasMore={hasMoreSessions}
                generatingSessionIds={generatingSessionIds}
                abortingSessionIds={abortingSessionIds}
                onRename={async (sid, newTitle) => {
                  const res = await renameAIChatSession(
                    orgId,
                    jobId,
                    interviewId,
                    sid,
                    newTitle,
                  );
                  if (res.success) {
                    mutate(
                      `sessions-${orgId}-${jobId}-${interviewId}`,
                      (prev: any[] = []) =>
                        prev.map((s) =>
                          s.id === sid ? { ...s, title: newTitle } : s
                        ),
                      false
                    );
                    toast.success("Chat renamed successfully");
                  } else {
                    toast.error(res.error ?? "Failed to rename chat");
                  }
                  return res;
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Chat Area */}
      <div className="flex-1 flex flex-col bg-[var(--color-bg-secondary)] relative overflow-hidden min-w-0">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg)] h-14 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setIsHistoryOpen((prev) => !prev)}
              className="p-2 -ml-2 rounded-lg hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] transition-colors cursor-pointer"
            >
              {isHistoryOpen && !isMobile ? (
                <HiOutlineX className="w-5 h-5" />
              ) : (
                <HiOutlineMenuAlt2 className="w-5 h-5" />
              )}
            </button>

            <HiOutlineSparkles className="w-4 h-4 text-indigo-500 shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <p className="text-[9px] uppercase font-black tracking-widest text-indigo-500/80 leading-none truncate">
                AI Co-Pilot
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <h4 className="text-xs font-bold text-[var(--color-text)] truncate max-w-[120px] sm:max-w-none">
                  {activeSession?.title || "New Chat"}
                </h4>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setIsFullScreen((prev) => !prev)}
              className="p-2 rounded-lg hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-indigo-500 transition-colors cursor-pointer"
              title={isFullScreen ? "Exit Full Screen (Esc)" : "Full Screen"}
            >
              <HiOutlineArrowsExpand
                className={`w-5 h-5 ${isFullScreen ? "rotate-180" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-4 space-y-6 custom-scrollbar bg-[var(--color-bg-secondary)]"
        >
          {!activeSessionId ||
          (!isHistoryLoading &&
            !isSidebarLoading &&
            !isLoading &&
            messages.length === 0) ? (
            <div className="flex flex-col items-center justify-center h-full text-center space-y-4 opacity-50">
              <HiOutlineSparkles className="w-12 h-12 text-indigo-500 opacity-20" />
              <div>
                <p className="text-sm font-bold text-[var(--color-text)]">
                  AI Co-Pilot Ready
                </p>
                <p className="text-[10px] text-[var(--color-text-secondary)] mt-1">
                  {activeSessionId
                    ? "Send a message to start the conversation."
                    : "Start a new thread to generate questions or syllabus."}
                </p>
              </div>
            </div>
          ) : isHistoryLoading ||
            (isSidebarLoading && messages.length === 0) ? (
            <AIChatMessageSkeleton />
          ) : (
            <>
              {messages.map((m, i) => (
                <MessageBubble
                  key={m.id || i}
                  messageId={m.id}
                  role={m.role}
                  content={m.content}
                  parsed={m.parsed}
                  references={m.references}
                  onSelectQuestion={toggleSelectAIQuestion}
                  selectedQuestionTexts={selectedSTexts}
                  existingSignatures={existingSignatures}
                  isTagged={taggedMessageIds.has(m.id)}
                  onToggleTag={handleToggleTag}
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
          <div className="max-w-4xl mx-auto space-y-4">
            {/* Model Switcher & Selection Tags Row */}
            <div className="flex items-center justify-between gap-4">
              {/* Model Selector Pill */}
              <div className="relative">
                <button
                  onClick={() => setIsModelMenuOpen((prev) => !prev)}
                  disabled={!activeSessionId || isUpdatingModel}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-bg-tertiary)] hover:bg-[var(--color-border)] transition-all disabled:opacity-50 text-[10px] text-[var(--color-text)] font-bold cursor-pointer ${isUpdatingModel ? "animate-pulse" : ""}`}
                >
                  <HiOutlineSparkles className="w-3.5 h-3.5 text-indigo-500" />
                  <span>
                    {
                      SUPPORTED_MODELS.find(
                        (m) =>
                          m.id === (activeSession?.modelId || DEFAULT_MODEL_ID),
                      )?.name
                    }
                  </span>
                  {isUpdatingModel ? (
                    <HiOutlineRefresh className="w-3 h-3 animate-spin text-indigo-500" />
                  ) : (
                    <HiOutlineChevronDown
                      className={`w-3 h-3 opacity-50 transition-transform ${isModelMenuOpen ? "rotate-180" : ""}`}
                    />
                  )}
                </button>

                {isModelMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-[1100]"
                      onClick={() => setIsModelMenuOpen(false)}
                    />
                    <div className="absolute left-0 bottom-full mb-2 w-56 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-2xl shadow-2xl p-1.5 animate-in slide-in-from-bottom-2 duration-200 z-[1110] backdrop-blur-md">
                      <p className="px-2.5 py-1.5 text-[9px] font-black uppercase text-[var(--color-text-secondary)] border-b border-[var(--color-border)] mb-1">
                        Select Engine
                      </p>
                      <div className="max-h-48 overflow-y-auto custom-scrollbar">
                        {SUPPORTED_MODELS.map((model) => (
                          <button
                            key={model.id}
                            onClick={() => {
                              handleModelChange(model.id);
                              setIsModelMenuOpen(false);
                            }}
                            className={`w-full text-left px-2.5 py-2.5 rounded-xl flex flex-col gap-0.5 transition-all cursor-pointer ${activeSession?.modelId === model.id ? "bg-indigo-500 text-white shadow-lg" : "hover:bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"}`}
                          >
                            <div className="flex items-center gap-1.5 justify-between">
                              <span className="text-[11px] font-bold truncate">
                                {model.name}
                              </span>
                              <span className={`text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-sm shrink-0 ${activeSession?.modelId === model.id ? "bg-white/20 text-white" : "bg-[var(--color-border)] text-[var(--color-text-secondary)]"}`}>
                                {model.provider}
                              </span>
                            </div>
                            <span
                              className={`text-[8px] line-clamp-1 ${activeSession?.modelId === model.id ? "text-white/60" : "opacity-60"}`}
                            >
                              {model.description}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Selected/Commit Status */}
              {selectedAIQuestions.length > 0 && (
                <button
                  onClick={handleCommit}
                  className="flex items-center gap-2 px-3 py-1.5 bg-indigo-500 text-white rounded-full text-[10px] font-black hover:scale-105 transition-transform shadow-lg shadow-indigo-500/20 active:scale-95 cursor-pointer"
                >
                  <HiOutlineCheck className="w-3.5 h-3.5" />
                  ADD {selectedAIQuestions.length} TO BANK
                </button>
              )}
            </div>

            <div className="relative flex items-end gap-3 translate-z-0">
              {/* 
                  UNIFIED REFERENCE BAR (Persistent Context Layer) 
                  Consolidates Groups, Questions, and Messages above the input
                */}
                <div className={`absolute bottom-full left-0 right-0 mb-2 bg-[var(--color-bg)]/95 backdrop-blur-md border border-[var(--color-border)] rounded-2xl shadow-xl z-40 overflow-hidden transition-all duration-300 ease-in-out flex flex-col ${
                  isContextPanelOpen && (taggedGroupIds.size > 0 || taggedQuestionIds.size > 0 || taggedMessageIds.size > 0)
                    ? "max-h-60 opacity-100 p-3 translate-y-0"
                    : "max-h-0 opacity-0 p-0 translate-y-2 pointer-events-none border-transparent"
                }`}>
                  <div className="w-full flex items-center justify-between shrink-0 mb-1.5 px-1">
                    <span className="text-[9px] font-black uppercase tracking-widest text-[var(--color-text-secondary)] opacity-60">
                      Active Context ({taggedGroupIds.size + taggedQuestionIds.size + taggedMessageIds.size})
                    </span>
                    <button
                      onClick={() => {
                        setTaggedGroupIds(new Set());
                        setTaggedQuestionIds(new Set());
                        setTaggedMessageIds(new Set());
                      }}
                      className="text-[9px] font-bold text-red-500 hover:bg-red-500/5 px-2 py-1 rounded-lg transition-colors"
                    >
                      Clear All
                    </button>
                  </div>
                  <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-wrap gap-2">

                  {/* 1. Group Chips (Indigo) */}
                  {Array.from(taggedGroupIds).map((gid) => (
                    <div
                      key={gid}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-500 text-white text-[10px] font-bold flex items-center gap-2 shadow-sm animate-in zoom-in-95"
                    >
                      <HiOutlineDatabase className="w-3.5 h-3.5" />
                      <span className="truncate max-w-[120px]">
                        {existingGroups.find((g) => g.id === gid)?.name || "Target Group"}
                      </span>
                      <button
                        onClick={() => {
                          setTaggedGroupIds((prev) => {
                            const n = new Set(prev);
                            n.delete(gid);
                            return n;
                          });
                        }}
                        className="hover:scale-110 transition active:scale-95"
                      >
                        <HiOutlineX className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {/* 2. Question Chips (Emerald) - Filtered if parent group is tagged */}
                  {Array.from(taggedQuestionIds)
                    .filter((qid) => {
                      const q = existingQuestions.find((item) => item.id === qid);
                      return !taggedGroupIds.has(q?.groupId || "");
                    })
                    .map((qid) => {
                      const qText = existingQuestions.find((q) => q.id === qid)?.text || "Target Question";
                      return (
                        <div
                          key={qid}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-2 shadow-sm animate-in zoom-in-95"
                        >
                          <HiOutlineCode className="w-3.5 h-3.5" />
                          <span className="truncate max-w-[150px]">
                            {qText}
                          </span>
                          <button
                            onClick={() => {
                              setTaggedQuestionIds((prev) => {
                                const n = new Set(prev);
                                n.delete(qid);
                                return n;
                              });
                            }}
                            className="hover:scale-110 transition active:scale-95"
                          >
                            <HiOutlineX className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}

                  {/* 3. Message Chips (Violet) - Jump to Source enabled */}
                  {Array.from(taggedMessageIds).map((mid) => {
                    const msg = messages.find(m => m.id === mid);
                    const label = msg?.role === "model" 
                      ? (msg.parsed?.message || "AI Response") 
                      : (msg?.content || "Previous Message");
                    return (
                      <div
                        key={mid}
                        onClick={() => {
                          // Jump to Source logic
                          const el = document.querySelector(`[data-message-id="${mid}"]`);
                          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-violet-500 text-white text-[10px] font-bold flex items-center gap-2 shadow-sm animate-in zoom-in-95 cursor-pointer hover:bg-violet-600 transition-colors"
                        title="Click to jump to source message"
                      >
                        <HiOutlineTag className="w-3.5 h-3.5" />
                        <span className="truncate max-w-[150px]">
                          {label}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setTaggedMessageIds((prev) => {
                              const n = new Set(prev);
                              n.delete(mid);
                              return n;
                            });
                          }}
                          className="hover:scale-110 transition active:scale-95"
                        >
                          <HiOutlineX className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  </div>
                </div>

              <div className="relative flex-1 group ring-1 ring-[var(--color-border)] hover:ring-indigo-500/30 rounded-2xl transition-all overflow-hidden bg-[var(--color-bg-secondary)] focus-within:ring-indigo-500/50 focus-within:shadow-xl focus-within:shadow-indigo-500/5 min-h-[56px] flex flex-col justify-center">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={
                    isSessionCreating
                      ? "Initializing session..."
                      : activeSessionId
                        ? "Ask the Co-Pilot to generate, edit or explain..."
                        : "Start your recruitment session..."
                  }
                  disabled={isSessionCreating || isLocked}
                  className="w-full bg-transparent border-none rounded-2xl px-4 py-4 pr-12 text-xs text-[var(--color-text)] focus:outline-none resize-none transition-all disabled:opacity-50 overflow-y-auto custom-scrollbar"
                  style={{ 
                    height: "auto",
                    minHeight: "44px",
                    maxHeight: isMobile ? "120px" : "260px"
                  }}
                  rows={1}
                />
                <div className="absolute right-3 bottom-3 flex items-center gap-2">
                  {/* Context Hub Toggle (Arrow Icon) */}
                  {(taggedGroupIds.size > 0 || taggedQuestionIds.size > 0 || taggedMessageIds.size > 0) && (
                    <button
                      onClick={() => setIsContextPanelOpen((prev) => !prev)}
                      className={`p-2 rounded-xl transition-all cursor-pointer relative ${isContextPanelOpen ? "bg-indigo-500 text-white shadow-lg" : "text-indigo-500 bg-indigo-500/10 hover:bg-indigo-500/20"}`}
                      title={
                        isContextPanelOpen
                          ? "Close Context Hub"
                          : "View Active References"
                      }
                    >
                      {isContextPanelOpen ? (
                        <HiOutlineChevronDown className="w-4 h-4" />
                      ) : (
                        <HiOutlineChevronUp className="w-4 h-4" />
                      )}
                      <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-[8px] font-black text-white ring-2 ring-[var(--color-bg)] shadow-md animate-in zoom-in-50">
                        {taggedGroupIds.size + taggedQuestionIds.size + taggedMessageIds.size}
                      </span>
                    </button>
                  )}

                  {/* Reference Bank Toggle (PaperClip) */}
                  <button
                    onClick={() => setIsTerminalOpen((prev) => !prev)}
                    className={`p-2 rounded-xl transition-all cursor-pointer ${isTerminalOpen ? "bg-indigo-500 text-white shadow-lg" : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-indigo-500"}`}
                    title="Open Question Bank"
                  >
                    <HiOutlinePaperClip className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {isLoading || isAborting ? (
                <button
                  disabled={isAborting}
                  onClick={() => {
                    if (!activeSessionId) return;

                    const sid = activeSessionId;
                    // Instant UI Cleanup — no server call needed
                    pendingAborts.current.add(sid);
                    setAbortingSessionIds((prev) => new Set(prev).add(sid));
                    setIsLoading(false);
                    mutate(`messages-${sid}`, (prev: any[] = []) => {
                      const m = prev[prev.length - 1];
                      if (m && m.role === "user") setInput(m.content);
                      return prev.slice(0, -1);
                    }, false);
                    setGeneratingSessionIds((prev) => {
                      const n = new Set(prev);
                      n.delete(sid);
                      return n;
                    });
                  }}
                  className={`h-[56px] w-[56px] flex items-center justify-center text-white rounded-2xl transition-all shadow-lg shrink-0 cursor-pointer ${isAborting ? "bg-red-400 opacity-80 cursor-not-allowed" : "bg-red-500 hover:bg-red-600 shadow-red-500/20 animate-pulse"}`}
                  title="Abort AI Generation"
                >
                  {isAborting ? (
                    <HiOutlineRefresh className="w-5 h-5 animate-spin" />
                  ) : (
                    <HiOutlineX className="w-5 h-5 group-hover:scale-110 active:scale-95 transition-transform stroke-[3]" />
                  )}
                </button>
              ) : (
                <button
                  onClick={handleSendMessage}
                  disabled={!input.trim() || isLocked || isSessionCreating}
                  className="h-[56px] w-[56px] flex items-center justify-center text-white bg-indigo-500 rounded-2xl hover:opacity-90 transition shadow-lg shadow-indigo-500/20 disabled:opacity-50 disabled:shadow-none shrink-0 group/send cursor-pointer"
                >
                  {isSessionCreating ? (
                    <HiOutlineRefresh className="w-5 h-5 animate-spin" />
                  ) : (
                    <HiOutlinePaperAirplane className="w-5 h-5 rotate-90 group-hover:scale-110 group-active:scale-95 transition-transform" />
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Question Terminal Overlay (Right Sidebar) */}
      <div
        className={`
        fixed inset-0 z-[1500] ${isMounted ? "transition-all duration-500" : ""}
        ${isTerminalOpen ? "visible" : "invisible"}
      `}
      >
        {/* Backdrop */}
        <div
          className={`absolute inset-0 bg-black/40 backdrop-blur-sm ${isMounted ? "transition-opacity duration-500" : ""} ${isTerminalOpen ? "opacity-100" : "opacity-0"}`}
          onClick={() => setIsTerminalOpen(false)}
        />
        <div
          className={`
          absolute top-4 bottom-4 right-4 bg-[var(--color-bg)] rounded-3xl ${isMounted ? "transition-all duration-500" : ""} shadow-2xl border border-[var(--color-border)] flex flex-col overflow-hidden
          ${isTerminalOpen ? "translate-x-0 opacity-100 w-80 md:w-96" : "translate-x-full opacity-0 w-80 md:w-96"}
        `}
        >
          <div className="p-4 flex items-center justify-between border-b border-[var(--color-border)]">
            <h4 className="text-sm font-bold flex items-center gap-2">
              <HiOutlineTag className="text-indigo-500" /> Reference Bank
            </h4>
            <button
              onClick={() => setIsTerminalOpen(false)}
              className="p-2 rounded-xl hover:bg-[var(--color-bg-tertiary)] transition cursor-pointer"
            >
              <HiOutlineX className="w-5 h-5 text-[var(--color-text-secondary)]" />
            </button>
          </div>
          <div className="flex-1 overflow-hidden relative">
            <QuestionTerminal
              orgId={orgId}
              jobId={jobId}
              interviewId={interviewId}
              taggedGroupIds={taggedGroupIds}
              taggedQuestionIds={taggedQuestionIds}
              onTagGroup={(gid: string) => {
                setTaggedGroupIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(gid)) next.delete(gid);
                  else next.add(gid);
                  return next;
                });
              }}
              onTagQuestion={(qid: string) => {
                setTaggedQuestionIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(qid)) next.delete(qid);
                  else next.add(qid);
                  return next;
                });
              }}
              refreshSignal={refreshSignal}
            />
          </div>
          <div className="p-4 bg-[var(--color-bg-secondary)] border-t border-[var(--color-border)]">
            <button
              onClick={() => setIsTerminalOpen(false)}
              className="w-full py-2.5 bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-500/20 cursor-pointer"
            >
              Apply References
            </button>
          </div>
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
