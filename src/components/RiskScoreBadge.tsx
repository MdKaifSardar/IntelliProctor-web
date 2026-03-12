interface RiskScoreBadgeProps {
  score: number | null;
  size?: "sm" | "md" | "lg";
}

export function RiskScoreBadge({ score, size = "md" }: RiskScoreBadgeProps) {
  const sizes = {
    sm: "w-10 h-10 text-sm",
    md: "w-16 h-16 text-xl",
    lg: "w-24 h-24 text-3xl",
  };

  if (score === null) {
    return (
      <div className="flex flex-col items-center gap-2">
        <div
          className={`${sizes[size]} rounded-full bg-[var(--color-bg-secondary)] border border-dashed border-[var(--color-border)] flex items-center justify-center text-[var(--color-text-secondary)] font-medium text-xs`}
        >
          N/A
        </div>
        {size !== "sm" && (
          <span className="text-[10px] uppercase tracking-wider text-[var(--color-text-secondary)] font-semibold">
            No Score
          </span>
        )}
      </div>
    );
  }

  const getColors = (s: number) => {
    if (s >= 70)
      return {
        ring: "ring-red-500",
        text: "text-red-500",
        bg: "bg-red-500/10",
        label: "High Risk",
      };
    if (s >= 40)
      return {
        ring: "ring-yellow-500",
        text: "text-yellow-500",
        bg: "bg-yellow-500/10",
        label: "Medium Risk",
      };
    return {
      ring: "ring-green-500",
      text: "text-green-500",
      bg: "bg-green-500/10",
      label: "Low Risk",
    };
  };

  const colors = getColors(score);

  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className={`${sizes[size]} rounded-full ${colors.bg} ring-2 ${colors.ring} flex items-center justify-center font-bold ${colors.text}`}
      >
        {score}
      </div>
      {size !== "sm" && (
        <span className={`text-xs font-medium ${colors.text}`}>
          {colors.label}
        </span>
      )}
    </div>
  );
}
