import React from "react";
import Skeleton from "./Skeleton";

interface TableSkeletonProps {
  embedded?: boolean;
}

const TableSkeleton: React.FC<TableSkeletonProps> = ({ embedded = false }) => {
  return (
    <div
      className={
        embedded
          ? "p-6"
          : "bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6"
      }
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
        {/* Title Shim */}
        <Skeleton width={180} height={24} />
        <div className="flex items-center gap-3 w-full sm:w-auto">
          {/* Search Shim */}
          <Skeleton width={200} height={36} className="rounded-lg" />
          {/* Filter Shim */}
          <Skeleton width={120} height={36} className="rounded-lg" />
        </div>
      </div>

      <div className="space-y-4">
        {/* Header Row Shim */}
        <div className="grid grid-cols-5 gap-4 pb-4 border-b border-[var(--color-border)]">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} width="100%" height={16} />
          ))}
        </div>

        {/* Data Rows Shims */}
        {[1, 2, 3, 4, 5].map((row) => (
          <div
            key={row}
            className="grid grid-cols-5 gap-4 py-4 border-b border-[var(--color-border)] last:border-0"
          >
            <div className="flex items-center gap-3">
              <Skeleton width={32} height={32} circle />
              <div className="space-y-1 flex-1">
                <Skeleton width="80%" height={14} />
                <Skeleton width="60%" height={12} />
              </div>
            </div>
            <div className="flex items-center">
              <Skeleton width="70%" height={14} />
            </div>
            <div className="flex items-center">
              <Skeleton width="60%" height={14} />
            </div>
            <div className="flex items-center">
              <Skeleton width="50%" height={14} />
            </div>
            <div className="flex items-center justify-end">
              <Skeleton width={80} height={32} className="rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TableSkeleton;
