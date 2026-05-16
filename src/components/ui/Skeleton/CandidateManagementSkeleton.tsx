import React from "react";
import Skeleton from "./Skeleton";

interface SkeletonProps {
  isTableOnly?: boolean;
}

const CandidateManagementSkeleton: React.FC<SkeletonProps> = ({ isTableOnly = false }) => {
  return (
    <div className={`pb-8 max-w-7xl mx-auto ${!isTableOnly ? "animate-pulse" : ""}`}>
      {/* ── Back Navigation ── */}
      {!isTableOnly && (
        <div className="flex items-center gap-2 mb-6">
          <Skeleton width={16} height={16} className="rounded" />
          <Skeleton width={160} height={16} className="rounded-md" />
        </div>
      )}

      {/* ── Header ── */}
      {!isTableOnly && (
        <div className="mb-8 space-y-2">
          <Skeleton width={280} height={32} className="rounded-lg" />
          <Skeleton width={450} height={16} className="rounded-md" />
        </div>
      )}

      {/* ── Action Bar & Filters ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Skeleton width="100%" height={40} className="rounded-xl" />
          </div>
          <div className="flex items-center gap-3">
             <Skeleton width={100} height={40} className="rounded-xl" />
             <Skeleton width={130} height={40} className="rounded-xl" />
          </div>
        </div>
        
        {/* Status Tabs Shimmer */}
        <div className="flex gap-4 mt-6 border-b border-[var(--color-border)]">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="pb-2 border-b-2 border-transparent">
              <Skeleton width={80} height={20} className="rounded" />
            </div>
          ))}
        </div>
      </div>

      {/* ── Sessions Table Skeleton ── */}
      <div className="bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-[var(--color-bg-tertiary)] border-b border-[var(--color-border)]">
              <tr>
                {[1, 2, 3, 4, 5].map((i) => (
                  <th key={i} className="px-6 py-4">
                    <Skeleton width={i === 1 ? 120 : 80} height={14} className="rounded" />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((row) => (
                <tr key={row} className="hover:bg-[var(--color-bg-tertiary)] transition-colors">
                  {/* Candidate Identity */}
                  <td className="px-6 py-5">
                    <div className="flex items-center gap-3">
                      <Skeleton width={32} height={32} circle={true} />
                      <div className="space-y-1.5">
                        <Skeleton width={140} height={16} className="rounded" />
                        <Skeleton width={180} height={12} className="rounded opacity-60" />
                      </div>
                    </div>
                  </td>
                  {/* Status */}
                  <td className="px-6 py-5">
                    <Skeleton width={90} height={24} className="rounded-full" />
                  </td>
                  {/* Proctored Result / Score */}
                  <td className="px-6 py-5">
                    <Skeleton width={70} height={16} className="rounded" />
                  </td>
                  {/* Risk Profile */}
                  <td className="px-6 py-5">
                    <div className="flex gap-1.5">
                      <Skeleton width={24} height={24} className="rounded-md" />
                      <Skeleton width={24} height={24} className="rounded-md" />
                    </div>
                  </td>
                  {/* Actions */}
                  <td className="px-6 py-5">
                    <Skeleton width={110} height={36} className="rounded-lg" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default CandidateManagementSkeleton;
