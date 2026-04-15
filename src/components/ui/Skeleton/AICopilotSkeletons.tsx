import React from "react";
import Skeleton from "./Skeleton";

/**
 * Skeleton for the sidebar session items
 */
export const SessionListingSkeleton = () => {
  return (
    <div className="space-y-3 px-2">
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex items-center gap-3 p-2">
          <Skeleton circle width={32} height={32} />
          <div className="flex-1 space-y-2">
            <Skeleton width="80%" height={12} />
            <Skeleton width="40%" height={8} />
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Skeleton for the actual chat message bubbles
 */
export const AIChatMessageSkeleton = () => {
  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {[1, 2, 3].map((i) => (
        <div key={i} className="space-y-6">
          {/* User Message Skeleton */}
          <div className="flex justify-end pr-2 pl-12">
            <div className="space-y-2 w-full max-w-[70%] flex flex-col items-end">
              <Skeleton width={`${Math.max(40, 100 - i * 15)}%`} height={42} className="rounded-2xl rounded-tr-sm" />
              <Skeleton width="60px" height={6} className="opacity-30" />
            </div>
          </div>

          {/* Assistant Message Skeleton */}
          <div className="flex justify-start pl-2 pr-12">
            <div className="flex gap-4 w-full max-w-[90%]">
              <div className="shrink-0 mt-1">
                <Skeleton circle width={36} height={36} className="ring-2 ring-[var(--color-bg-tertiary)]" />
              </div>
              <div className="flex-1 space-y-4">
                <div className="space-y-2">
                  <Skeleton width="100%" height={100} className="rounded-2xl rounded-tl-sm shadow-sm" />
                  <Skeleton width="85%" height={12} className="opacity-40" />
                  <Skeleton width="40%" height={12} className="opacity-30" />
                </div>
                
                <div className="flex gap-3 mt-4">
                  <Skeleton width={120} height={36} className="rounded-xl" />
                  <Skeleton width={90} height={36} className="rounded-xl opacity-60" />
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

