import { useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, FileText, Info, Plus } from 'lucide-react';
import { AnimatedNumber, AnimatedProgressBar } from '../components/motion/AnimatedPrimitives';
import { useToast } from '../components/ui/ToastProvider';
import {
  FoodItem,
  MealType,
  NutrientGapItem,
  UserProfile,
} from '../types/nutrition';

interface DeficiencyViewProps {
  profile: UserProfile;
  dailyGaps: NutrientGapItem[];
  weeklyAvgGaps: NutrientGapItem[];
  onLogFood: (
    food: FoodItem,
    grams: number,
    servingLabel: string,
    mealType: MealType,
    allergenStatus: 'safe' | 'warning' | 'unverified'
  ) => void;
  onOpenWeeklyReport: () => void;
}

export function DeficiencyView({
  profile,
  dailyGaps,
  weeklyAvgGaps,
  onLogFood,
  onOpenWeeklyReport,
}: DeficiencyViewProps) {
  const { toast } = useToast();
  const [timeframe, setTimeframe] = useState<'today' | 'weekly'>('today');

  const items = timeframe === 'today' ? dailyGaps : weeklyAvgGaps;
  const gapCount = items.filter((i) => i.status === 'Dietary Intake Gap').length;
  const approachingCount = items.filter((i) => i.status === 'Approaching Target').length;
  const onTrackCount = items.filter((i) => i.status === 'On Track').length;

  const handleQuickAdd = (food: FoodItem) => {
    const serving = food.servings[0] || { unit: '100g', label: '100g', grams: 100 };
    onLogFood(food, serving.grams, serving.label, 'Snack', 'safe');
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg sm:text-xl text-zinc-900 dark:text-white">
            8-Nutrient RDA Intake Gap Analysis
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            <span className="text-amber-500 font-semibold">{gapCount} Dietary Intake Gaps</span>
            {' · '}
            <span>{approachingCount} Approaching</span>
            {' · '}
            <span className="text-emerald-500 font-semibold">{onTrackCount} On Track</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={onOpenWeeklyReport}
            className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[#2E5813] dark:text-[#B5E48C]" />
            <span>Export Clinical PDF</span>
          </button>

          <div className="inline-flex p-1 bg-zinc-100/90 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.08] rounded-xl">
            {(
              [
                { id: 'today', label: "Today's Intake" },
                { id: 'weekly', label: '7-Day Avg' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeframe(opt.id)}
                className={`relative px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  timeframe === opt.id
                    ? 'text-[#14200D]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {timeframe === opt.id && (
                  <motion.span
                    layoutId="gap-timeframe-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_12px_-2px_rgba(181,228,140,0.65)]"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Mobile Swipe Hint */}
      <div className="md:hidden text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
        Swipe horizontally to inspect all 8 nutrients →
      </div>

      {/* 8 Tracked Nutrients: Horizontal Snap Carousel on Mobile, 3-Column Compact Grid on Desktop */}
      <div
        data-testid="intake-gap-cards"
        className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-2 md:pb-0 -mx-1 px-1 md:mx-0 md:px-0"
      >
        {items.map((item) => {
          const barPct = Math.min(100, item.percentOfTarget);
          const isGap = item.status === 'Dietary Intake Gap';
          const isApproaching = item.status === 'Approaching Target';

          return (
            <div
              key={item.key}
              className="saas-card rounded-2xl p-5 flex flex-col justify-between space-y-3.5 shrink-0 w-[84vw] max-w-[330px] md:w-auto md:max-w-none snap-start"
            >
              <div>
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <h3 className="font-display font-semibold text-sm sm:text-[15px] text-zinc-900 dark:text-white truncate">
                      {item.label}
                    </h3>
                    <div
                      className={`text-[11px] font-semibold mt-0.5 inline-flex items-center gap-1 ${
                        isGap
                          ? 'text-amber-500'
                          : isApproaching
                            ? 'text-amber-400'
                            : 'text-emerald-500'
                      }`}
                    >
                      {isGap ? (
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                      ) : !isApproaching ? (
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                      ) : null}
                      <span>{item.status}</span>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-white">
                      <AnimatedNumber value={item.intake} decimals={1} />{' '}
                      <span className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                        / {item.target} {item.unit}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      <AnimatedNumber value={item.percentOfTarget} suffix="% RDA" />
                    </div>
                  </div>
                </div>

                {/* Animated Progress Bar with 70% Gap Threshold Tick */}
                <div className="relative mt-2.5">
                  <AnimatedProgressBar
                    percentage={barPct}
                    heightClass="h-1.5"
                    barClassName={
                      isGap
                        ? 'bg-gradient-to-r from-rose-500 to-orange-500'
                        : isApproaching
                          ? 'bg-gradient-to-r from-amber-400 to-orange-400'
                          : 'bg-gradient-to-r from-emerald-400 to-teal-500'
                    }
                  />
                  <div
                    title="70% Intake Gap threshold"
                    className="pointer-events-none absolute top-0 bottom-0 left-[70%] w-px bg-zinc-400/70 dark:bg-white/30"
                  />
                </div>

                <p className="mt-2.5 text-[11.5px] text-zinc-600 dark:text-zinc-400 leading-snug line-clamp-2">
                  {item.guidanceNote}
                </p>
              </div>

              {/* Whole-Food Recommendations */}
              <div className="pt-2.5 border-t border-zinc-200/80 dark:border-white/[0.07]">
                <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Safe {profile.dietaryPreference} Sources
                </div>
                {item.suggestedFoods.length === 0 ? (
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                    Limited unfortified sources match your diet/allergy filters.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {item.suggestedFoods.slice(0, 3).map((food) => {
                      const serving = food.servings[0] || { label: '100g', grams: 100 };
                      const perServing = food.nutrientsPer100g[item.key];
                      const amount =
                        perServing !== null
                          ? Math.round(((perServing * serving.grams) / 100) * 10) / 10
                          : null;
                      return (
                        <div
                          key={food.id}
                          className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07]"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-zinc-900 dark:text-zinc-200 truncate block text-[12px]">
                              {food.name}
                            </span>
                            <span className="text-[10.5px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums truncate block">
                              {serving.label} · {amount !== null ? `${amount} ${item.unit}` : 'N/A'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleQuickAdd(food)}
                            className="btn-huly-glass px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                          >
                            <Plus className="w-3 h-3 text-[#2E5813] dark:text-[#B5E48C]" />
                            <span>Log</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
