import React from "react";
import Skeleton from "./Skeleton";

const ManagersSkeleton: React.FC = () => {
  return (
    <div className="max-w-4xl mx-auto pb-8">
      {/* Back link shim */}
      <Skeleton width={140} height={14} className="mb-6" />

      {/* ── Header ── */}
      <div className="mb-8 space-y-2.5">
        <Skeleton width={240} height={32} />
        <Skeleton width={320} height={16} />
      </div>

      {/* ── Main card ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-3">
            <Skeleton width={40} height={40} className="rounded-xl" />
            <div className="space-y-1.5">
              <Skeleton width={130} height={14} />
              <Skeleton width={90} height={12} />
            </div>
          </div>
          <Skeleton width={150} height={40} className="rounded-xl" />
        </div>

        {/* Manager list items */}
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between bg-[var(--color-bg)] rounded-2xl px-5 py-4 border border-[var(--color-border)]"
            >
              <div className="flex items-center gap-4">
                <Skeleton width={40} height={40} circle />
                <div className="space-y-1.5">
                  <Skeleton width={160} height={14} />
                  <Skeleton width={120} height={12} />
                </div>
              </div>
              <Skeleton width={36} height={36} className="rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ManagersSkeleton;
