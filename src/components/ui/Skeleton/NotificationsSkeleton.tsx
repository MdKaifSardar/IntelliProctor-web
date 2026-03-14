import Skeleton from "./Skeleton";

/**
 * Mirrors the NotificationsPage list layout.
 * Renders N shimmer rows shaped like notification items.
 */
export default function NotificationsSkeleton({
  count = 6,
}: {
  count?: number;
}) {
  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="space-y-2">
          <Skeleton width={160} height={28} className="rounded-lg" />
          <Skeleton width={90} height={14} className="rounded-md" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton width={36} height={36} className="rounded-xl" />
          <Skeleton width={120} height={36} className="rounded-xl" />
        </div>
      </div>

      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Skeleton width={120} height={36} className="rounded-xl" />
        <Skeleton width={140} height={36} className="rounded-xl" />
        <Skeleton width={130} height={36} className="rounded-xl" />
        <Skeleton className="flex-1 min-w-[160px] max-w-xs h-9 rounded-xl" />
      </div>

      {/* Notification rows */}
      <div className="space-y-2 mt-4">
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            className="flex items-start gap-3 p-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg-secondary)]"
          >
            {/* Checkbox */}
            <Skeleton
              width={16}
              height={16}
              className="rounded mt-1 shrink-0"
            />
            {/* Type icon */}
            <Skeleton width={36} height={36} className="rounded-xl shrink-0" />
            {/* Content */}
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Skeleton width="55%" height={14} className="rounded-md" />
                <Skeleton
                  width={64}
                  height={12}
                  className="rounded-md shrink-0"
                />
              </div>
              <Skeleton width="85%" height={12} className="rounded-md" />
              <Skeleton width="60%" height={12} className="rounded-md" />
            </div>
            {/* Action */}
            <Skeleton width={28} height={28} className="rounded-lg shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}
