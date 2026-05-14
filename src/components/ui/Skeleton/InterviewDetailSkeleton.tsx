import React from "react";
import Skeleton from "./Skeleton";

/**
 * InterviewDetailSkeleton
 * Mirrors the full layout of the Interview Detail page to provide a seamless
 * loading experience.
 */
const InterviewDetailSkeleton: React.FC = () => {
  return (
    <div className="pb-8">
      {/* Back button shim */}
      <Skeleton width={100} height={14} className="mb-6" />

      {/* ── Header Area ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-8">
        <div className="space-y-3 flex-1">
          {/* Title shim */}
          <Skeleton width="60%" height={32} />
          {/* Metadata shims (Dates, Candidate count) */}
          <div className="flex flex-wrap items-center gap-4">
            <Skeleton width={180} height={16} />
            <Skeleton width={120} height={16} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Badge shim */}
          <Skeleton width={80} height={24} className="rounded-full" />
          {/* Action Buttons shim */}
          <Skeleton width={100} height={36} className="rounded-lg" />
          <Skeleton width={36} height={36} className="rounded-lg" />
        </div>
      </div>

      {/* ── Stats Grid (4 Cards) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5"
          >
            <div className="flex items-center gap-4">
              <Skeleton width={48} height={48} className="rounded-xl" />
              <div className="space-y-2 flex-1">
                <Skeleton width="40%" height={12} />
                <Skeleton width="70%" height={24} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Detection Configuration Card ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
        <div className="flex items-center gap-2 mb-6">
          <Skeleton width={20} height={20} />
          <Skeleton width={200} height={20} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4"
            >
              <div className="flex items-start gap-3">
                <Skeleton width={32} height={32} className="rounded-lg" />
                <div className="space-y-2 flex-1">
                  <Skeleton width="50%" height={10} />
                  <Skeleton width="80%" height={14} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Interview Content Card ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <Skeleton width={48} height={48} className="rounded-xl shrink-0" />
            <div className="space-y-2">
              <Skeleton width={180} height={18} />
              <Skeleton width="100%" height={14} className="max-w-xl" />
              <Skeleton width="80%" height={14} className="max-w-xl" />
            </div>
          </div>
          <Skeleton width={160} height={40} className="rounded-xl shrink-0" />
        </div>
      </div>

      {/* ── Candidates Management Card ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <Skeleton width={48} height={48} className="rounded-xl shrink-0" />
            <div className="space-y-2">
              <Skeleton width={220} height={18} />
              <Skeleton width="100%" height={14} className="max-w-xl" />
              <Skeleton width="70%" height={14} className="max-w-xl" />
            </div>
          </div>
          <Skeleton width={160} height={40} className="rounded-xl shrink-0" />
        </div>
      </div>
    </div>
  );
};

export default InterviewDetailSkeleton;
