import React from "react";
import Skeleton from "./Skeleton";

const PageHeaderSkeleton: React.FC = () => {
  return (
    <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
      <div className="space-y-3">
        {/* Breadcrumb shim */}
        <Skeleton width={150} height={16} />
        {/* Title shim */}
        <Skeleton width={300} height={32} />
        {/* Status Badge shim */}
        <Skeleton width={100} height={24} className="rounded-full" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* Action Buttons shim */}
        <Skeleton width={120} height={40} className="rounded-xl" />
        <Skeleton width={120} height={40} className="rounded-xl" />
      </div>
    </div>
  );
};

export default PageHeaderSkeleton;
