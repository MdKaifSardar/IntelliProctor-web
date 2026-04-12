"use client";

import { useEffect, useState, useMemo } from "react";
import {
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineCalendar,
  HiOutlineInformationCircle,
} from "react-icons/hi";
import { getCalendarInterviews, CalendarInterview } from "@/lib/actions/session/actions";
import CalendarDayModal from "@/components/calendar/CalendarDayModal";
import Skeleton from "@/components/ui/Skeleton/Skeleton";

const statusColors: Record<string, string> = {
  INVITED: "bg-[var(--color-warning)]/10 text-[var(--color-warning)] border-[var(--color-warning)]/20",
  IN_PROGRESS: "bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20",
  ACTIVE: "bg-[var(--color-primary)]/10 text-[var(--color-primary)] border-[var(--color-primary)]/20",
  SUBMITTED: "bg-[var(--color-success)]/10 text-[var(--color-success)] border-[var(--color-success)]/20",
  COMPLETED: "bg-[var(--color-success)]/10 text-[var(--color-success)] border-[var(--color-success)]/20",
  FLAGGED: "bg-[var(--color-danger)]/10 text-[var(--color-danger)] border-[var(--color-danger)]/20",
  REJECTED: "bg-[var(--color-danger)]/10 text-[var(--color-danger)] border-[var(--color-danger)]/20",
  EXPIRED: "bg-[var(--color-text-secondary)]/10 text-[var(--color-text-secondary)] border-[var(--color-border)]",
};

const statusDotColors: Record<string, string> = {
  INVITED: "bg-[var(--color-warning)] shadow-[0_0_8px_var(--color-warning)]/40",
  IN_PROGRESS: "bg-[var(--color-primary)] shadow-[0_0_8px_var(--color-primary)]/40",
  ACTIVE: "bg-[var(--color-primary)] shadow-[0_0_8px_var(--color-primary)]/40",
  SUBMITTED: "bg-[var(--color-success)] shadow-[0_0_8px_var(--color-success)]/40",
  COMPLETED: "bg-[var(--color-success)] shadow-[0_0_8px_var(--color-success)]/40",
  FLAGGED: "bg-[var(--color-danger)] shadow-[0_0_8px_var(--color-danger)]/40",
  REJECTED: "bg-[var(--color-danger)] shadow-[0_0_8px_var(--color-danger)]/40",
  EXPIRED: "bg-[var(--color-text-secondary)]",
};

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function CalendarSkeleton() {
  return (
    <div className="animate-in fade-in duration-500 w-full">
      <div className="flex flex-col items-center justify-between mb-8 md:flex-row gap-6">
        <div className="w-full md:w-auto text-center md:text-left">
           <Skeleton width={180} height={32} className="mx-auto md:mx-0 rounded-lg" />
        </div>
        <div className="w-48 h-14 rounded-2xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] px-10" />
      </div>
      
      <div className="w-full overflow-x-hidden">
        <div className="min-w-[320px] sm:min-w-0">
          <div className="grid grid-cols-7 gap-1.5 sm:gap-3 mb-4">
            {Array.from({ length: 7 }).map((_, i) => (
              <Skeleton key={i} height={12} className="rounded-md" />
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5 sm:gap-3">
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={i} className="aspect-square md:aspect-square min-h-[64px] sm:min-h-0 p-2 rounded-xl sm:rounded-2xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] opacity-50">
                <Skeleton width={20} height={12} className="rounded-sm mb-2" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CalendarPage() {
  const [interviews, setInterviews] = useState<CalendarInterview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDayStr, setSelectedDayStr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setIsLoading(true);
      const res = await getCalendarInterviews();
      if (res.success && res.data) {
        setInterviews(res.data);
      }
      setIsLoading(false);
    })();
  }, []);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarInterview[]> = {};
    interviews.forEach((iv) => {
      const date = new Date(iv.createdAt);
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      if (!map[key]) map[key] = [];
      map[key].push(iv);
    });
    return map;
  }, [interviews]);

  const prevMonth = () => setCurrentMonth(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(year, month + 1, 1));

  const handleDayClick = (dayStr: string) => {
    const dayEvents = eventsByDate[dayStr] || [];
    if (dayEvents.length > 0) {
      const [y, m, d] = dayStr.split("-").map(Number);
      setSelectedDay(new Date(y, m, d));
      setSelectedDayStr(dayStr);
      setIsModalOpen(true);
    }
  };

  if (isLoading) {
    return (
      <div className="w-full max-w-5xl mx-auto">
        <CalendarSkeleton />
      </div>
    );
  }

  const days = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    days.push(<div key={`empty-${i}`} className="aspect-square opacity-20" />);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = `${year}-${month}-${d}`;
    const dayEvents = eventsByDate[dayStr] || [];
    const isToday =
      d === today.getDate() &&
      month === today.getMonth() &&
      year === today.getFullYear();
    
    const isSelected = isModalOpen && selectedDayStr === dayStr;

    days.push(
      <div
        key={d}
        onClick={() => handleDayClick(dayStr)}
        className={`group relative aspect-square md:aspect-square min-h-[64px] sm:min-h-0 p-1 sm:p-2.5 rounded-xl sm:rounded-2xl border transition-all duration-300
          ${dayEvents.length > 0 ? "cursor-pointer active:scale-95 shadow-sm hover:shadow-md" : ""}
          ${isSelected 
            ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 ring-1 ring-[var(--color-primary)]/20 z-10" 
            : isToday 
              ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5" 
              : "border-[var(--color-border)] bg-[var(--color-bg-secondary)] hover:border-[var(--color-primary)]/20 hover:bg-[var(--color-bg-tertiary)]"
          }`}
      >
        {/* TOP: Date Info (Heading) */}
        <div className="flex justify-between items-start mb-auto">
          <span className={`text-[10px] sm:text-xs font-bold leading-none ${isSelected || isToday ? "text-[var(--color-primary)]" : "text-[var(--color-text-secondary)]"}`}>
            {d}
          </span>
          {isToday && (
            <div className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-[var(--color-primary)] shadow-[0_0_8px_var(--color-primary)] shrink-0" />
          )}
        </div>

        {/* BOTTOM: Event Indicators (Inside box, clearly separated from heading) */}
        <div className="mt-auto pt-1 flex flex-col justify-end w-full">
          {/* Desktop View: Labels */}
          <div className="hidden sm:block space-y-1">
            {dayEvents.slice(0, 2).map((ev) => (
              <div
                key={ev.sessionId}
                className={`text-[9px] px-1.5 py-0.5 rounded-md border truncate font-medium ${
                  statusColors[ev.status] ?? "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)]"
                }`}
              >
                {ev.interviewTitle}
              </div>
            ))}
            {dayEvents.length > 2 && (
              <div className="text-[9px] font-bold text-[var(--color-primary)] pl-1 whitespace-nowrap">
                + {dayEvents.length - 2} more
              </div>
            )}
          </div>

          {/* Mobile View: Dots (Anchored at the bottom center) */}
          <div className="flex sm:hidden flex-wrap gap-1 justify-center items-center h-4">
            {dayEvents.slice(0, 3).map((ev) => (
               <div
                  key={ev.sessionId}
                  className={`w-1.5 h-1.5 rounded-full ring-1 ring-black/10 ${statusDotColors[ev.status] ?? "bg-[var(--color-text-secondary)]"}`}
               />
            ))}
            {dayEvents.length > 3 && (
              <div className="flex items-center justify-center bg-[var(--color-bg-tertiary)] px-1 py-0.5 rounded-sm border border-[var(--color-border)]">
                <span className="text-[7px] font-extrabold text-[var(--color-primary)] leading-none">
                   +{dayEvents.length - 3}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Desktop Detail Icon */}
        {dayEvents.length > 0 && !isSelected && (
          <div className="absolute right-1 bottom-1 text-[var(--color-primary)] opacity-0 group-hover:opacity-100 transition-opacity hidden sm:block">
            <HiOutlineInformationCircle className="w-3.5 h-3.5" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto overflow-hidden">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 sm:mb-10 px-4 sm:px-0">
        <div className="text-center md:text-left">
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--color-text)]">Calendar</h1>
          <p className="text-xs sm:text-sm text-[var(--color-text-secondary)] mt-1">Manage all your interview schedules from any device.</p>
        </div>
        
        <div className="flex items-center self-center gap-3 sm:gap-4 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] p-1.5 rounded-2xl shadow-sm">
          <button
            onClick={prevMonth}
            className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition-all active:scale-90"
          >
            <HiOutlineChevronLeft className="w-5 h-5" />
          </button>
          <div className="px-2 text-center min-w-[110px] sm:min-w-[140px]">
            <h2 className="text-sm sm:text-base font-bold text-[var(--color-text)]">
              {monthNames[month]}
            </h2>
            <p className="text-[9px] uppercase tracking-widest text-[var(--color-text-secondary)] font-bold">
              {year}
            </p>
          </div>
          <button
            onClick={nextMonth}
            className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition-all active:scale-90"
          >
            <HiOutlineChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="w-full overflow-x-auto pb-6 scrollbar-hide px-4 sm:px-0">
        <div className="min-w-[320px] sm:min-w-0">
          <div className="grid grid-cols-7 gap-1 sm:gap-2.5 mb-2 sm:mb-4">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div
                key={day}
                className="text-center text-[10px] sm:text-[11px] font-black text-[var(--color-text-secondary)] uppercase tracking-widest py-2"
              >
                <span className="hidden sm:inline">{day}</span>
                <span className="sm:hidden">{day[0]}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2.5">
            {days}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-4 p-4 sm:p-6 mx-4 sm:mx-0 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl sm:rounded-3xl shadow-sm mt-6 mb-10">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-warning)]" />
          <span className="text-[10px] sm:text-xs font-medium text-[var(--color-text-secondary)]">Invited</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-primary)]" />
          <span className="text-[10px] sm:text-xs font-medium text-[var(--color-text-secondary)]">Active</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-success)]" />
          <span className="text-[10px] sm:text-xs font-medium text-[var(--color-text-secondary)]">Done</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-[var(--color-danger)]" />
          <span className="text-[10px] sm:text-xs font-medium text-[var(--color-text-secondary)]">Flagged</span>
        </div>
      </div>

      <CalendarDayModal
        isOpen={isModalOpen}
        date={selectedDay}
        interviews={selectedDay ? (eventsByDate[`${selectedDay.getFullYear()}-${selectedDay.getMonth()}-${selectedDay.getDate()}`] || []) : []}
        onClose={() => setIsModalOpen(false)}
      />
    </div>
  );
}
