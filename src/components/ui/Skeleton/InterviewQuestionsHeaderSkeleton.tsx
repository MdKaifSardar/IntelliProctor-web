import React from "react";
import Skeleton from "./Skeleton";

const InterviewQuestionsHeaderSkeleton: React.FC = () => {
  return (
    <div className="mb-8">
      {/* Title Shim */}
      <Skeleton width={200} height={32} className="mb-2" />
      {/* Description Shim */}
      <Skeleton width="100%" height={16} className="max-w-[400px]" />
    </div>
  );
};

export default InterviewQuestionsHeaderSkeleton;
