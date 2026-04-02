import React from "react";
import Skeleton from "./Skeleton";

// Mirrors the exact section layout of the Job Detail page
const JobDetailSkeleton: React.FC = () => {
  return (
    <div className="pb-8">
      {/* Back link shim */}
      <Skeleton width={100} height={14} className="mb-6" />

      {/* ── Header ── */}
      <div className="flex items-start justify-between mb-8">
        <div className="space-y-2.5">
          <Skeleton width={280} height={30} />
          <Skeleton width={200} height={16} />
        </div>
        <div className="flex items-center gap-3">
          <Skeleton width={72} height={26} className="rounded-full" />
          <Skeleton width={110} height={36} className="rounded-lg" />
        </div>
      </div>

      {/* ── Description card ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8 space-y-3">
        <Skeleton width={100} height={12} />
        <Skeleton width="100%" height={14} />
        <Skeleton width="85%" height={14} />
        <Skeleton width="60%" height={14} />
      </div>

      {/* ── Assigned Managers card ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
        <div className="flex items-center justify-between mb-4">
          <Skeleton width={160} height={12} />
          <Skeleton width={72} height={28} className="rounded-lg" />
        </div>
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between bg-[var(--color-bg)] rounded-xl px-4 py-3 border border-[var(--color-border)]"
            >
              <div className="space-y-1.5">
                <Skeleton width={140} height={14} />
                <Skeleton width={180} height={12} />
              </div>
              <Skeleton width={28} height={28} className="rounded-lg" />
            </div>
          ))}
        </div>
      </div>

      {/* ── Interviews section header ── */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Skeleton width={140} height={22} />
          <Skeleton width={100} height={22} className="rounded-full" />
        </div>
        <Skeleton width={130} height={36} className="rounded-xl" />
      </div>

      {/* ── Pipeline section ── */}
      <div className="space-y-6">
        <div>
          <Skeleton width={130} height={12} className="mb-3" />
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-stretch gap-2">
                {/* Stage badge */}
                <div className="flex flex-col items-center gap-0.5 shrink-0">
                  <Skeleton width={28} height={28} circle />
                  {i < 3 && <Skeleton width={2} height={32} />}
                </div>
                {/* Card */}
                <div className="flex-1 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <Skeleton width={160} height={16} />
                    <Skeleton width={70} height={20} className="rounded-full" />
                  </div>
                  <div className="flex items-center gap-4">
                    <Skeleton width={80} height={12} />
                    <Skeleton width={80} height={12} />
                  </div>
                </div>
                {/* Controls */}
                <div className="flex flex-col gap-1 shrink-0">
                  <Skeleton width={28} height={28} className="rounded-lg" />
                  <Skeleton width={28} height={28} className="rounded-lg" />
                  <Skeleton width={28} height={28} className="rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Standalone section ── */}
        <div>
          <Skeleton width={160} height={12} className="mb-3" />
          <div className="flex items-center gap-2">
            <div className="flex-1 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <Skeleton width={180} height={16} />
                <Skeleton width={70} height={20} className="rounded-full" />
              </div>
              <div className="flex items-center gap-4">
                <Skeleton width={80} height={12} />
                <Skeleton width={80} height={12} />
              </div>
            </div>
            <Skeleton width={36} height={36} className="rounded-xl shrink-0" />
          </div>
        </div>
      </div>
    </div>
  );
};

export default JobDetailSkeleton;
