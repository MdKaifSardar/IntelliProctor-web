import React from "react";
import Skeleton from "./Skeleton";

const QuestionsSkeleton: React.FC = () => {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="flex items-start justify-between bg-[var(--color-bg)] border border-[var(--color-border)] rounded-xl p-4 gap-4"
        >
          {/* Q-Number and Points Circle */}
          <Skeleton width={40} height={40} className="shrink-0" />

          <div className="flex-1 space-y-3">
            <div className="flex items-center gap-2">
              {/* Type Badge */}
              <Skeleton width={80} height={20} className="rounded-full" />
              {/* Optional Language Text */}
              <Skeleton width={100} height={16} />
            </div>

            {/* Question Text Lines */}
            <div className="space-y-2">
              <Skeleton width="100%" height={16} />
              <Skeleton width="90%" height={16} />
            </div>

            {/* Options (MCQ/MULTI) Grid placeholder */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Skeleton width="100%" height={32} />
              <Skeleton width="100%" height={32} />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1 shrink-0">
            <Skeleton width={32} height={32} />
            <Skeleton width={32} height={32} />
          </div>
        </div>
      ))}
    </div>
  );
};

export default QuestionsSkeleton;
