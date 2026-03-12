import React from "react";
import Skeleton from "./Skeleton";

const StatsSkeleton: React.FC = () => {
  return (
    <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-4">
            {/* Icon Circle */}
            <Skeleton width={48} height={48} circle />
            <div className="space-y-2 flex-1">
              {/* Label */}
              <Skeleton width="40%" height={12} />
              {/* Value */}
              <Skeleton width="70%" height={16} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default StatsSkeleton;
