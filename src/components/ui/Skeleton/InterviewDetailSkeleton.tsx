import React from "react";
import Skeleton from "./Skeleton";

const InterviewDetailSkeleton: React.FC = () => {
  return (
    <div className="pb-8">
      {/* ── Header ── */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-8">
        <div className="flex-1 min-w-0 space-y-3">
          {/* Title */}
          <Skeleton width={320} height={32} className="rounded-lg" />
          {/* Subtitle / Details */}
          <div className="flex flex-wrap items-center gap-4">
            <Skeleton width={200} height={16} className="rounded-md" />
            <Skeleton width={120} height={16} className="rounded-md" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Status Badge */}
          <Skeleton width={80} height={24} className="rounded-full" />
          {/* Action Buttons */}
          <Skeleton width={110} height={36} className="rounded-lg" />
          <Skeleton width={80} height={36} className="rounded-lg" />
          <Skeleton width={36} height={36} className="rounded-lg" />
        </div>
      </div>

      {/* ── Stats Grid ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-5 flex items-center gap-4"
          >
            <Skeleton width={48} height={48} className="rounded-xl" />
            <div className="space-y-2 flex-1">
              <Skeleton width="50%" height={12} className="rounded" />
              <Skeleton width="80%" height={24} className="rounded" />
            </div>
          </div>
        ))}
      </div>

      {/* ── Detection Configuration ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
        <div className="flex items-center gap-2 mb-5">
          <Skeleton width={24} height={24} className="rounded" />
          <Skeleton width={200} height={24} className="rounded" />
        </div>

        <div className="space-y-8">
          {/* Modules Row */}
          <div>
            <Skeleton width={120} height={12} className="mb-3 rounded" />
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} width={130} height={40} className="rounded-xl" />
              ))}
            </div>
          </div>

          {/* Config Grid (Sliders & Toggles) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 space-y-3"
              >
                <div className="flex justify-between">
                  <Skeleton width="40%" height={14} className="rounded" />
                  <Skeleton width="15%" height={14} className="rounded" />
                </div>
                <Skeleton width="100%" height={8} className="rounded" />
              </div>
            ))}
          </div>

          {/* Weights Section */}
          <div>
            <Skeleton width={110} height={12} className="mb-4 rounded" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="space-y-2">
                  <div className="flex justify-between">
                    <Skeleton width="30%" height={10} className="rounded" />
                    <Skeleton width="10%" height={10} className="rounded" />
                  </div>
                  <Skeleton width="100%" height={6} className="rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Management Sections ── */}
      <div className="space-y-8">
        {[1, 2].map((i) => (
          <div
            key={i}
            className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-4">
              <Skeleton width={48} height={48} className="rounded-xl shrink-0" />
              <div className="space-y-2">
                <Skeleton width={180} height={20} className="rounded" />
                <Skeleton width={400} height={14} className="rounded" />
              </div>
            </div>
            <Skeleton width={160} height={40} className="rounded-xl shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
};

export default InterviewDetailSkeleton;
