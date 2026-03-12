import React from "react";
import Skeleton from "./Skeleton";

const TimelineSkeleton: React.FC = () => {
  return (
    <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-5 gap-4">
        <Skeleton width="40%" height={24} />
        {/* Dropdown filter placeholder */}
        <Skeleton width={130} height={38} className="rounded-lg" />
      </div>

      {/* Timeline items placeholder */}
      <div className="relative pl-6 space-y-8 mt-6">
        {/* Vertical line connecting timeline events */}
        <div className="absolute left-2.5 top-0 bottom-0 w-px bg-[var(--color-border)]" />

        {[1, 2, 3].map((i) => (
          <div key={i} className="relative">
            {/* Timeline dot */}
            <div className="absolute -left-6 top-1">
              <Skeleton width={12} height={12} circle />
            </div>

            <div className="p-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)]">
              {/* Event Time and Severity Badge */}
              <div className="flex items-center justify-between mb-2">
                <Skeleton width={100} height={16} />
                <Skeleton width={80} height={20} className="rounded-full" />
              </div>

              {/* Event Detail/Description */}
              <Skeleton width="100%" height={24} className="mb-2" />
              <Skeleton width="80%" height={16} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TimelineSkeleton;
