import { HulyDotsLoader } from '../motion/AnimatedPrimitives';

export function SkeletonLine({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`rounded-lg skeleton-shimmer ${className}`} />;
}

export function FoodListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
          <div className="flex-1 space-y-2">
            <SkeletonLine className="h-4 w-3/4" />
            <SkeletonLine className="h-3 w-1/2" />
          </div>
          <div className="w-16 space-y-2">
            <SkeletonLine className="h-3.5 w-full" />
            <SkeletonLine className="h-3 w-2/3 ml-auto" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ScannerResultSkeleton() {
  return (
    <div className="space-y-4 py-2">
      <div className="flex items-center justify-between pb-4 border-b border-zinc-200/80 dark:border-white/[0.08]">
        <div className="space-y-2 flex-1">
          <HulyDotsLoader
            size="md"
            label="AI Vision extracting dishes, weights & macros..."
            className="text-xs font-semibold text-orange-600 dark:text-amber-300"
          />
          <SkeletonLine className="h-4 w-3/4" />
        </div>
      </div>

      {/* Smooth glowing scan progress bar */}
      <div className="w-full h-1 rounded-full bg-zinc-200/80 dark:bg-white/[0.06] overflow-hidden relative">
        <div className="ai-scan-progress-bar absolute inset-y-0 w-2/5 rounded-full bg-gradient-to-r from-transparent via-amber-400 to-orange-500 shadow-[0_0_12px_rgba(249,115,22,0.85)]" />
      </div>

      {[0, 1].map((i) => (
        <div
          key={i}
          className="p-4 rounded-xl border border-zinc-200/70 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-white/[0.02] space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <SkeletonLine className="h-9 sm:col-span-3" />
            <SkeletonLine className="h-9" />
          </div>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 5 }).map((_, j) => (
              <SkeletonLine key={j} className="h-12" />
            ))}
          </div>
          <SkeletonLine className="h-10 w-full" />
        </div>
      ))}
    </div>
  );
}
