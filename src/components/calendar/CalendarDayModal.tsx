"use client";

import { useEffect, useRef } from "react";
import { HiOutlineX, HiOutlineCalendar, HiOutlineOfficeBuilding, HiOutlineBriefcase, HiOutlineClock } from "react-icons/hi";
import { CalendarInterview } from "@/lib/actions/session/actions";

interface CalendarDayModalProps {
  isOpen: boolean;
  date: Date | null;
  interviews: CalendarInterview[];
  onClose: () => void;
}

const statusColors: Record<string, string> = {
  INVITED: "bg-[var(--color-warning)]/10 text-[var(--color-warning)] border-[var(--color-warning)]/20",
  IN_PROGRESS: "bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20",
  ACTIVE: "bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20",
  SUBMITTED: "bg-[var(--color-success)]/10 text-[var(--color-success)] border-[var(--color-success)]/20",
  COMPLETED: "bg-[var(--color-success)]/10 text-[var(--color-success)] border-[var(--color-success)]/20",
  FLAGGED: "bg-[var(--color-danger)]/10 text-[var(--color-danger)] border-[var(--color-danger)]/20",
  REJECTED: "bg-[var(--color-danger)]/10 text-[var(--color-danger)] border-[var(--color-danger)]/20",
};

export default function CalendarDayModal({
  isOpen,
  date,
  interviews,
  onClose,
}: CalendarDayModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);

  // Prevent body scrolling while modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [isOpen]);

  // Escape key handler
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !date) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl w-full max-w-2xl shadow-2xl animate-in slide-in-from-bottom-4 duration-300 flex flex-col max-h-[85vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-[var(--color-border)] bg-[var(--color-bg-tertiary)]/30">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--color-primary)]/10 flex items-center justify-center text-[var(--color-primary)]">
              <HiOutlineCalendar className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-[var(--color-text)] leading-tight">
                {date.toLocaleDateString("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </h3>
              <p className="text-sm text-[var(--color-text-secondary)]">
                {interviews.length} {interviews.length === 1 ? "Interview" : "Interviews"} Scheduled
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition-all active:scale-95"
          >
            <HiOutlineX className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
          {interviews.map((iv) => (
            <div
              key={iv.sessionId}
              className="group p-5 bg-[var(--color-bg-tertiary)]/50 border border-[var(--color-border)] rounded-2xl hover:border-[var(--color-primary)]/40 transition-all duration-300"
            >
              <div className="flex flex-col gap-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-left">
                  <div className="space-y-1">
                    <h4 className="text-lg font-bold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors">
                      {iv.interviewTitle}
                    </h4>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                        <HiOutlineOfficeBuilding className="w-3.5 h-3.5" />
                        {iv.orgName}
                      </span>
                      <span className="text-[var(--color-border)] text-xs">•</span>
                      <span className="flex items-center gap-1.5 text-xs text-[var(--color-text-secondary)]">
                        <HiOutlineBriefcase className="w-3.5 h-3.5" />
                        {iv.jobTitle}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`inline-flex px-3 py-1 rounded-full text-[10px] font-black border uppercase tracking-widest self-start ${
                      statusColors[iv.status] ?? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] border-[var(--color-border)]"
                    }`}
                  >
                    {iv.status.replace("_", " ")}
                  </span>
                </div>

                {/* Schedule Window */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[var(--color-border)]/50">
                  <div className="flex flex-col gap-1.5 p-3 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)]/40">
                    <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)] tracking-wider">
                      Scheduled Start
                    </span>
                    {iv.scheduledStart ? (
                      <div className="flex items-center gap-2">
                        <HiOutlineClock className="w-4 h-4 text-[var(--color-primary)]" />
                        <span className="text-sm font-semibold text-[var(--color-text)]">
                          {new Date(iv.scheduledStart).toLocaleDateString("en-IN", {
                            day: "2-digit", month: "short"
                          })} • {new Date(iv.scheduledStart).toLocaleTimeString("en-IN", {
                            hour: "2-digit", minute: "2-digit"
                          })}
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-[var(--color-text-secondary)] italic">Not set</span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1.5 p-3 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)]/40">
                    <span className="text-[10px] uppercase font-bold text-[var(--color-text-secondary)] tracking-wider">
                      Scheduled End
                    </span>
                    {iv.scheduledEnd ? (
                      <div className="flex items-center gap-2">
                        <HiOutlineClock className="w-4 h-4 text-[var(--color-warning)]" />
                        <span className="text-sm font-semibold text-[var(--color-text)]">
                          {new Date(iv.scheduledEnd).toLocaleDateString("en-IN", {
                            day: "2-digit", month: "short"
                          })} • {new Date(iv.scheduledEnd).toLocaleTimeString("en-IN", {
                            hour: "2-digit", minute: "2-digit"
                          })}
                        </span>
                      </div>
                    ) : (
                      <span className="text-sm text-[var(--color-text-secondary)] italic">Not set</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="p-4 bg-[var(--color-bg-tertiary)]/20 border-t border-[var(--color-border)] flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-[var(--color-bg-tertiary)] text-[var(--color-text)] text-sm font-bold border border-[var(--color-border)] hover:bg-[var(--color-border)] transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
