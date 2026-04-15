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
    <div className="space-y-6">
      {[1, 2, 3].map((i) => (
        <React.Fragment key={i}>
          {/* User Message Skeleton */}
          <div className="flex justify-end pr-4 pl-12">
            <div className="space-y-2 w-full max-w-[80%] flex flex-col items-end">
              <Skeleton width="100%" height={40} className="rounded-2xl rounded-tr-sm" />
              <Skeleton width="100px" height={8} />
            </div>
          </div>

          {/* Assistant Message Skeleton */}
          <div className="flex justify-start pl-4 pr-12">
            <div className="flex gap-3 w-full max-w-[85%]">
              <Skeleton circle width={32} height={32} className="shrink-0" />
              <div className="flex-1 space-y-3">
                <Skeleton width="100%" height={80} className="rounded-2xl rounded-tl-sm" />
                <div className="flex gap-2">
                  <Skeleton width={100} height={30} className="rounded-lg" />
                  <Skeleton width={100} height={30} className="rounded-lg" />
                </div>
                <Skeleton width="120px" height={8} />
              </div>
            </div>
          </div>
        </React.Fragment>
      ))}
    </div>
  );
};
