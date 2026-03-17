"use client";

import { useEffect, useState } from "react";
import {
  HiOutlineChevronLeft,
  HiOutlineChevronRight,
  HiOutlineCalendar,
} from "react-icons/hi";
import { listMyInterviews } from "@/lib/actions/session/actions";

interface MyInterview {
  sessionId: string;
  interviewTitle: string;
  orgName: string;
  status: string;
  scheduledStart: string | null;
}

export default function CalendarPage() {
  const [interviews, setInterviews] = useState<MyInterview[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(new Date());

  useEffect(() => {
    (async () => {
      const res = await listMyInterviews(1, 100); // Fetch more for calendar
      if (res.success && res.data) setInterviews(res.data.items);
      setIsLoading(false);
    })();
  }, []);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDayOfMonth = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = new Date();

  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const getEventsForDay = (day: number) => {
    return interviews.filter((iv) => {
      if (!iv.scheduledStart) return false;
      const d = new Date(iv.scheduledStart);
      return (
        d.getDate() === day &&
        d.getMonth() === month &&
        d.getFullYear() === year
      );
    });
  };

  const prevMonth = () => setCurrentMonth(new Date(year, month - 1, 1));
  const nextMonth = () => setCurrentMonth(new Date(year, month + 1, 1));

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <svg
          className="animate-spin h-6 w-6 text-[var(--color-primary)]"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
          />
        </svg>
      </div>
    );
  }

  const days = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    days.push(<div key={`empty-${i}`} />);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const events = getEventsForDay(d);
    const isToday =
      d === today.getDate() &&
      month === today.getMonth() &&
      year === today.getFullYear();

    days.push(
      <div
        key={d}
        className={`min-h-[80px] p-2 rounded-xl border transition ${
          isToday
            ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5"
            : "border-[var(--color-border)] bg-[var(--color-bg-secondary)]"
        }`}
      >
        <span
          className={`text-xs font-semibold ${
            isToday
              ? "text-[var(--color-primary)]"
              : "text-[var(--color-text-secondary)]"
          }`}
        >
          {d}
        </span>
        <div className="mt-1 space-y-1">
          {events.map((ev) => (
            <div
              key={ev.sessionId}
              className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-500 truncate"
              title={ev.interviewTitle}
            >
              {ev.interviewTitle}
            </div>
          ))}
        </div>
      </div>,
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-[var(--color-text)] mb-6">
        Calendar
      </h1>

      {/* Month Navigation */}
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={prevMonth}
          className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)] transition"
        >
          <HiOutlineChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-lg font-semibold text-[var(--color-text)]">
          {monthNames[month]} {year}
        </h2>
        <button
          onClick={nextMonth}
          className="p-2 rounded-xl text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-secondary)] transition"
        >
          <HiOutlineChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Day Headers */}
      <div className="grid grid-cols-7 gap-2 mb-2">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div
            key={d}
            className="text-center text-xs font-semibold text-[var(--color-text-secondary)] uppercase"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7 gap-2">{days}</div>

      {/* Legend */}
      <div className="mt-6 flex items-center gap-4 text-xs text-[var(--color-text-secondary)]">
        <span className="flex items-center gap-1">
          <div className="w-3 h-3 rounded bg-indigo-500/10 border border-indigo-500/30" />
          Scheduled Interview
        </span>
        <span className="flex items-center gap-1">
          <div className="w-3 h-3 rounded border-2 border-[var(--color-primary)]" />
          Today
        </span>
      </div>
    </div>
  );
}
