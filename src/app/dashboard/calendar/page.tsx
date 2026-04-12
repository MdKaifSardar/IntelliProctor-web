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
  INVITED: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20",
  IN_PROGRESS: "bg-blue-500/10 text-blue-500 border-blue-500/20",
  SUBMITTED: "bg-green-500/10 text-green-500 border-green-500/20",
  FLAGGED: "bg-red-500/10 text-red-500 border-red-500/20",
};

const monthNames = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function CalendarSkeleton() {
  return (
    <div className="animate-in fade-in duration-500">
      <div className="flex items-center justify-between mb-8">
        <div className="w-10 h-10 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)]" />
        <Skeleton width={150} height={24} className="rounded-lg" />
        <div className="w-10 h-10 rounded-xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)]" />
      </div>
      <div className="grid grid-cols-7 gap-3 mb-4">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} height={12} className="rounded-md" />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-3">
        {Array.from({ length: 35 }).map((_, i) => (
          <div key={i} className="aspect-square p-2 rounded-2xl bg-[var(--color-bg-secondary)] border border-[var(--color-border)] opacity-50">
            <Skeleton width={20} height={12} className="rounded-sm mb-2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CalendarPage() {
  const [interviews, setInterviews] = useState<CalendarInterview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  
  // Modal state
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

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

  // ─── Performance: Memoized Date-to-Events Mapping ───
  // This ensures we only group the interviews once when data or month changes
  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarInterview[]> = {};
    interviews.forEach((iv) => {
      // Use createdAt as the source of truth for "Invitation Date"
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
      setIsModalOpen(true);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto">
        <h1 className="text-3xl font-bold text-[var(--color-text)] mb-8">Calendar</h1>
        <CalendarSkeleton />
      </div>
    );
  }

  const days = [];
  // Empty slots for previous month
  for (let i = 0; i < firstDayOfMonth; i++) {
    days.push(<div key={`empty-${i}`} className="aspect-square opacity-20" />);
  }

  // Days of current month
  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = `${year}-${month}-${d}`;
    const dayEvents = eventsByDate[dayStr] || [];
    const isToday =
      d === today.getDate() &&
      month === today.getMonth() &&
      year === today.getFullYear();

    days.push(
      <div
        key={d}
        onClick={() => handleDayClick(dayStr)}
        className={`group relative aspect-square p-2 sm:p-3 rounded-2xl border-2 transition-all duration-300
          ${dayEvents.length > 0 ? "cursor-pointer active:scale-95 shadow-sm hover:shadow-md" : ""}
          ${isToday 
            ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5" 
            : "border-[var(--color-border)] bg-[var(--color-bg-secondary)] hover:border-[var(--color-primary)]/20 hover:bg-[var(--color-bg-tertiary)]"
          }`}
      >
        <div className="flex justify-between items-start">
          <span className={`text-sm font-bold ${isToday ? "text-[var(--color-primary)]" : "text-[var(--color-text-secondary)]"}`}>
            {d}
          </span>
          {isToday && (
            <div className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)] shadow-[0_0_8px_var(--color-primary)]" />
          )}
        </div>

        {/* Event Tags */}
        <div className="mt-2 space-y-1 overflow-hidden">
          {dayEvents.slice(0, 2).map((ev) => (
            <div
              key={ev.sessionId}
              className={`text-[9px] px-1.5 py-0.5 rounded-md border truncate font-medium ${
                statusColors[ev.status] ?? "bg-gray-500/10 text-gray-500"
              }`}
            >
              {ev.interviewTitle}
            </div>
          ))}
          {dayEvents.length > 2 && (
            <div className="text-[10px] font-bold text-[var(--color-primary)] pl-1 whitespace-nowrap">
              + {dayEvents.length - 2} more
            </div>
          )}
        </div>

        {/* Interactive Indicator for days with events */}
        {dayEvents.length > 0 && (
          <div className="absolute right-2 bottom-2 text-[var(--color-primary)] opacity-0 group-hover:opacity-100 transition-opacity">
            <HiOutlineInformationCircle className="w-4 h-4" />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
        <div>
          <h1 className="text-3xl font-bold text-[var(--color-text)]">Calendar</h1>
          <p className="text-[var(--color-text-secondary)] mt-1">Manage all your interview schedules in one place.</p>
        </div>
        
        {/* Month Navigation */}
        <div className="flex items-center gap-4 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] p-1.5 rounded-2xl shadow-sm">
          <button
            onClick={prevMonth}
            className="p-2.5 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition-all active:scale-90"
          >
            <HiOutlineChevronLeft className="w-5 h-5" />
          </button>
          <div className="px-4 text-center min-w-[140px]">
            <h2 className="text-base font-bold text-[var(--color-text)]">
              {monthNames[month]}
            </h2>
            <p className="text-[10px] uppercase tracking-widest text-[var(--color-text-secondary)] font-bold">
              {year}
            </p>
          </div>
          <button
            onClick={nextMonth}
            className="p-2.5 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)] hover:text-[var(--color-text)] transition-all active:scale-90"
          >
            <HiOutlineChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Week Header */}
      <div className="grid grid-cols-7 gap-3 mb-4">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div
            key={day}
            className="text-center text-[10px] font-black text-[var(--color-text-secondary)] uppercase tracking-widest py-2"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-3 mb-10">
        {days}
      </div>

      {/* UI Legend */}
      <div className="flex flex-wrap items-center gap-6 p-6 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-3xl">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded bg-yellow-500/20 border border-yellow-500/40" />
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">Invited</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded bg-blue-500/20 border border-blue-500/40" />
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">In Progress</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded bg-green-500/20 border border-green-500/40" />
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">Submitted</span>
        </div>
        <div className="h-4 w-px bg-[var(--color-border)] mx-2 hidden sm:block" />
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-[var(--color-primary)]" />
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">Current Day</span>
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
