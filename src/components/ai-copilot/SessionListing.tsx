"use client";

import { HiOutlinePlus, HiOutlineChatAlt2, HiOutlineTrash, HiOutlineDotsVertical } from "react-icons/hi";
import { AIChatSession } from "@/lib/actions/question-ai/actions";

interface SessionListingProps {
  sessions: AIChatSession[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  isLoading: boolean;
  onLoadMore?: () => void;
  hasMore?: boolean;
}


export default function SessionListing({
  sessions,
  activeId,
  onSelect,
  onCreate,
  onDelete,
  isLoading,
  onLoadMore,
  hasMore
}: SessionListingProps) {
  return (
    <div className="w-[220px] shrink-0 bg-[var(--color-bg)] border-r border-[var(--color-border)] flex flex-col h-full animate-in slide-in-from-left duration-500">

      {/* Sidebar Header */}
      <div className="p-3">
        <button
          onClick={onCreate}
          disabled={isLoading}
          className="w-full h-10 flex items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] text-white text-xs font-bold hover:opacity-90 transition shadow-sm disabled:opacity-50"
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
          <div className="space-y-1">
            {sessions.map((session) => (
              <div key={session.id} className="group relative">
                <button
                  onClick={() => onSelect(session.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl transition-all duration-200 flex items-start gap-2.5 ${
                    activeId === session.id 
                    ? "bg-indigo-500/10 text-indigo-500 ring-1 ring-indigo-500/20" 
                    : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)]"
                  }`}
                >
                  <HiOutlineChatAlt2 className={`w-4 h-4 mt-0.5 shrink-0 ${activeId === session.id ? "text-indigo-500" : "text-[var(--color-text-secondary)]"}`} />
                  <div className="min-w-0 pr-6">
                     <p className="text-xs font-semibold truncate leading-tight">
                       {session.title || "New Chat"}
                     </p>
                     <p className="text-[9px] opacity-60 mt-1 font-medium">
                       {session.updatedAt ? new Date(session.updatedAt).toLocaleDateString() : "Just now"}
                     </p>
                  </div>
                </button>
                
                {/* Delete Button (Visible on hover) */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(session.id);
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-all duration-200"
                >
                  <HiOutlineTrash className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            
            {hasMore && (
              <button 
                onClick={onLoadMore}
                disabled={isLoading}
                className="w-full py-2 text-[10px] font-bold text-indigo-500 hover:bg-indigo-500/5 rounded-lg transition disabled:opacity-30"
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
