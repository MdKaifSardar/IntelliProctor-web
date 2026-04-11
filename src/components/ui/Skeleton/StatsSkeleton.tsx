import React from "react";
import Skeleton from "./Skeleton";

const StatsSkeleton: React.FC = () => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div key={i} className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6">
          <div className="flex items-center gap-4">
            {/* Icon Circle */}
            <Skeleton width={48} height={48} circle />
            <div className="space-y-2 flex-1">
              {/* Label */}
              <Skeleton width="40%" height={12} />
              {/* Value */}
              <Skeleton width="70%" height={24} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default StatsSkeleton;
