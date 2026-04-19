import { useState, useEffect, useRef } from "react";
import { HiOutlinePlus, HiOutlineChatAlt2, HiOutlineTrash, HiOutlineDotsVertical, HiOutlineRefresh, HiOutlinePencil } from "react-icons/hi";
import { AIChatSession } from "@/lib/actions/question-ai/actions";

interface SessionListingProps {
  sessions: AIChatSession[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  onClearHistory: (id: string) => void;
  isLoading: boolean;
  generatingSessionIds?: Set<string>;
  abortingSessionIds?: Set<string>;
  onLoadMore?: () => void;
  onRename?: (id: string, newTitle: string) => Promise<{ success: boolean }>;
  hasMore?: boolean;
}


export default function SessionListing({
  sessions,
  activeId,
  onSelect,
  onCreate,
  onDelete,
  onClearHistory,
  isLoading,
  generatingSessionIds,
  abortingSessionIds,
  onLoadMore,
  onRename,
  hasMore
}: SessionListingProps) {
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tempTitle, setTempTitle] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close menu on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpenId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  return (
    <div className="flex-1 bg-[var(--color-bg)] flex flex-col h-full min-w-0">


      {/* Sidebar Header */}
      <div className="p-3">
        <button
          onClick={onCreate}
          disabled={isLoading}
          className="w-full h-10 flex items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] text-white text-xs font-bold hover:opacity-90 transition shadow-sm disabled:opacity-50 cursor-pointer"
        >
          <HiOutlinePlus className="w-4 h-4" />
          New Chat
        </button>

      </div>

      {/* Session List */}
      <div className="flex-1 overflow-y-auto px-2 pb-4 custom-scrollbar">
        <p className="px-2 text-[10px] uppercase font-black text-[var(--color-text-secondary)] mb-2 mt-2">History</p>
        
        {isLoading && sessions.length === 0 ? (
          <div className="px-3 py-4 space-y-3">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-8 bg-[var(--color-bg-tertiary)] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : sessions.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <HiOutlineChatAlt2 className="w-6 h-6 mx-auto mb-2 text-[var(--color-text-secondary)] opacity-30" />
            <p className="text-[10px] text-[var(--color-text-secondary)] font-medium">No previous chats</p>
          </div>
        ) : (
          <div className="space-y-1.5 px-1">
            {sessions.map((session) => (
              <div key={session.id} className={`group relative ${menuOpenId === session.id ? 'z-[200]' : 'z-0'}`}>
                <button
                  onClick={() => onSelect(session.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-all duration-200 flex items-start gap-2.5 cursor-pointer ${
                    activeId === session.id 
                    ? "bg-indigo-500/5 text-indigo-500 ring-1 ring-indigo-500/20 shadow-sm" 
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                  }`}
                >
                  <HiOutlineChatAlt2 className={`w-4 h-4 mt-0.5 shrink-0 transition-colors ${activeId === session.id ? "text-indigo-500" : "text-[var(--color-text-secondary)] group-hover:text-indigo-400"}`} />
                  <div className="min-w-0 pr-8 flex-1">
                     {editingId === session.id ? (
                        <input
                          autoFocus
                          value={tempTitle}
                          onChange={(e) => setTempTitle(e.target.value)}
                          onBlur={() => !isRenaming && setEditingId(null)}
                          onKeyDown={async (e) => {
                            if (e.key === "Escape") setEditingId(null);
                            if (e.key === "Enter" && tempTitle.trim() && tempTitle.trim() !== session.title) {
                              setIsRenaming(true);
                              const res = await onRename?.(session.id, tempTitle.trim());
                              setIsRenaming(false);
                              if (res?.success) setEditingId(null);
                            } else if (e.key === "Enter") {
                              setEditingId(null);
                            }
                          }}
                          className="w-full bg-[var(--color-bg-tertiary)] text-[var(--color-text)] text-[11px] font-bold px-1 py-0.5 rounded border border-indigo-500 outline-none"
                        />
                     ) : (
                        <>
                          <p className={`text-[11px] font-bold truncate leading-tight transition-colors ${activeId === session.id ? "text-indigo-600" : ""}`}>
                            {session.title || "New Chat"}
                          </p>
                          
                          {abortingSessionIds?.has(session.id) ? (
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <div className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(239,68,68,0.5)]" />
                                <p className="text-[9px] text-red-500 font-black uppercase tracking-tighter animate-pulse">Aborting...</p>
                              </div>
                          ) : generatingSessionIds?.has(session.id) ? (
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <div className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-pulse shadow-[0_0_8px_rgba(99,102,241,0.5)]" />
                                <p className="text-[9px] text-indigo-500 font-black uppercase tracking-tighter animate-pulse">Thinking...</p>
                              </div>
                          ) : (
                              <p className="text-[8px] opacity-40 mt-1 font-black uppercase tracking-tighter">
                                {session.updatedAt ? new Date(session.updatedAt).toLocaleDateString() : "Just now"}
                              </p>
                          )}
                        </>
                     )}
                  </div>
                </button>

                {/* Dropdown Menu Trigger */}
                <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpenId(menuOpenId === session.id ? null : session.id);
                    }}
                    className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                      menuOpenId === session.id 
                        ? "bg-indigo-500 text-white shadow-lg" 
                        : "text-[var(--color-text-secondary)] hover:bg-indigo-500/10 hover:text-indigo-500 opacity-0 group-hover:opacity-100"
                    }`}
                  >
                    <HiOutlineDotsVertical className="w-3.5 h-3.5" />
                  </button>

                  {/* Dropdown Menu Overlay */}
                  {menuOpenId === session.id && (
                    <div 
                      ref={menuRef}
                      className="absolute right-0 mt-1 w-32 bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl shadow-xl py-1 animate-in fade-in zoom-in-95 duration-200"
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setTempTitle(session.title || "New Chat");
                          setEditingId(session.id);
                          setMenuOpenId(null);
                        }}
                        className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-[var(--color-text-secondary)] hover:bg-indigo-500/10 hover:text-indigo-500 flex items-center gap-2 transition-colors"
                      >
                        <HiOutlinePencil className="w-3.5 h-3.5" />
                        Rename
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onClearHistory(session.id);
                          setMenuOpenId(null);
                        }}
                        className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-[var(--color-text-secondary)] hover:bg-indigo-500/10 hover:text-indigo-500 flex items-center gap-2 transition-colors"
                      >
                        <HiOutlineRefresh className="w-3.5 h-3.5" />
                        Clear Context
                      </button>
                      <div className="h-[1px] bg-[var(--color-border)] my-1" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDelete(session.id);
                          setMenuOpenId(null);
                        }}
                        className="w-full text-left px-3 py-1.5 text-[10px] font-bold text-red-500 hover:bg-red-500/10 flex items-center gap-2 transition-colors"
                      >
                        <HiOutlineTrash className="w-3.5 h-3.5" />
                        Delete Session
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            
            {hasMore && (
              <button 
                onClick={onLoadMore}
                disabled={isLoading}
                className="w-full py-2 text-[10px] font-bold text-indigo-500 hover:bg-indigo-500/5 rounded-lg transition disabled:opacity-30 cursor-pointer"
              >
                {isLoading ? "Loading..." : "Load Older Chats"}
              </button>

            )}
          </div>
        )}
      </div>

    </div>
  );
}
