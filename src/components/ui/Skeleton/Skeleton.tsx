import React from "react";
import "./Skeleton.css";

interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  className?: string;
  circle?: boolean;
}

const Skeleton: React.FC<SkeletonProps> = ({
  width,
  height,
  className = "",
  circle = false,
}) => {
  const style: React.CSSProperties = {
    width: width,
    height: height,
    borderRadius: circle ? "50%" : undefined,
  };

  return (
    <div className={`skeleton ${className}`} style={style} aria-hidden="true" />
  );
};

export default Skeleton;
