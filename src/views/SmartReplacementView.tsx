import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { AnimatedNumber } from '../components/motion/AnimatedPrimitives';
import { useToast } from '../components/ui/ToastProvider';
import { generateSmartReplacements } from '../services/nutritionEngine';
import {
  DailyTotals,
  FoodItem,
  MealType,
  NutritionTargets,
  UserProfile,
} from '../types/nutrition';

interface SmartReplacementViewProps {
  profile: UserProfile;
  targets: NutritionTargets;
  todayTotals: DailyTotals;
  foodPool: FoodItem[];
  initialFood?: { food: FoodItem; grams: number } | null;
  onLogFood: (
    food: FoodItem,
    grams: number,
    servingLabel: string,
    mealType: MealType,
    allergenStatus: 'safe' | 'warning' | 'unverified'
  ) => void;
}

export function SmartReplacementView({
  profile,
  targets,
  todayTotals,
  foodPool,
  initialFood,
  onLogFood,
}: SmartReplacementViewProps) {
  const { toast } = useToast();
  const defaultTargetFood =
    initialFood?.food ||
    foodPool.find((f) => f.id === 'curated-masala-dosa') ||
    foodPool[0];

  const [selectedFood, setSelectedFood] = useState<FoodItem>(defaultTargetFood);
  const [grams, setGrams] = useState<number>(
    initialFood?.grams || defaultTargetFood?.servings[0]?.grams || 150
  );
  const [mealType, setMealType] = useState<MealType>('Lunch');

  useEffect(() => {
    if (initialFood) {
      setSelectedFood(initialFood.food);
      setGrams(initialFood.grams);
    }
  }, [initialFood]);

  const analysis = generateSmartReplacements(
    selectedFood,
    Math.max(1, grams),
    profile,
    targets,
    todayTotals,
    foodPool
  );

  const quickExamples = [
    foodPool.find((f) => f.id === 'curated-masala-dosa'),
    foodPool.find((f) => f.id === 'curated-peanut-butter'),
    foodPool.find((f) => f.id === 'curated-restaurant-curry-unverified'),
    foodPool.find((f) => f.id === 'curated-dosa-plain'),
  ].filter(Boolean) as FoodItem[];

  const formatDelta = (val: number, unit: string, preferHigher: boolean) => {
    const sign = val > 0 ? '+' : '';
    const isGood = preferHigher ? val > 0 : val < 0;
    const isNeutral = Math.abs(val) < 0.5;
    return (
      <span
        className={`font-mono text-[11px] font-semibold tabular-nums ${
          isNeutral
            ? 'text-[#71717A] dark:text-zinc-500'
            : isGood
              ? 'text-[#16A36A] dark:text-emerald-400'
              : 'text-[#B87518] dark:text-amber-400'
        }`}
      >
        {sign}
        {val}
        {unit}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Selector Card */}
      <div className="saas-card saas-card-static rounded-2xl p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display font-bold text-xl text-[#18181B] dark:text-white">
            Smart Food Replacement System
          </h2>
          <p className="text-sm text-[#71717A] dark:text-zinc-400 mt-0.5">
            Compare any food against allergy-safe, goal-calibrated alternatives with side-by-side macro deltas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
              Original Food
            </label>
            <select
              value={selectedFood.id}
              onChange={(e) => {
                const found = foodPool.find((f) => f.id === e.target.value);
                if (found) {
                  setSelectedFood(found);
                  setGrams(found.servings[0]?.grams || 100);
                }
              }}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] text-sm bg-white dark:bg-[#0E0C10] text-[#18181B] dark:text-zinc-100 focus:outline-none focus:border-orange-500"
            >
              {!foodPool.some((f) => f.id === selectedFood.id) && (
                <option value={selectedFood.id}>{selectedFood.name} (Scanned)</option>
              )}
              {foodPool.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
              Portion (g)
            </label>
            <input
              type="number"
              min={10}
              max={1500}
              value={grams}
              onChange={(e) => setGrams(Math.max(10, Number(e.target.value) || 0))}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm font-mono tabular-nums text-[#18181B] dark:text-white focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
              Log Swap As
            </label>
            <select
              value={mealType}
              onChange={(e) => setMealType(e.target.value as MealType)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] text-sm bg-white dark:bg-[#0E0C10] text-[#18181B] dark:text-zinc-100 focus:outline-none focus:border-orange-500"
            >
              <option value="Breakfast">Breakfast</option>
              <option value="Lunch">Lunch</option>
              <option value="Dinner">Dinner</option>
              <option value="Snack">Snack</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
          <span className="text-[#71717A] dark:text-zinc-400">Common scenarios:</span>
          {quickExamples.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => {
                setSelectedFood(ex);
                setGrams(ex.servings[0]?.grams || 150);
              }}
              className="btn-huly-glass px-2.5 py-1 rounded-lg text-xs font-medium"
            >
              {ex.name.split('(')[0].trim()}
            </button>
          ))}
        </div>
      </div>

      {/* Side-by-Side Comparison Cards */}
      <div className="space-y-5">
        {analysis.replacements.map((option, idx) => (
          <motion.div
            key={`${selectedFood.id}-${option.alternative.id}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: idx * 0.06 }}
            className="saas-card rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E4E4E7] dark:border-white/[0.08]">
              <div>
                <div className="text-xs font-semibold text-orange-600 dark:text-amber-300">
                  Smart Swap Option 0{idx + 1}
                  {option.triggersResolved.length > 0 && (
                    <span className="font-normal text-[#71717A] dark:text-zinc-400">
                      {' '}· {option.triggersResolved.join(' · ')}
                    </span>
                  )}
                </div>
                <p className="text-sm text-[#52525B] dark:text-zinc-300 mt-1">{option.rationale}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onLogFood(option.alternative, option.grams, option.servingLabel, mealType, 'safe');
                }}
                className="btn-huly-primary px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-center"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Replacement</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-center">
              {/* Original Column */}
              <div className="lg:col-span-5 p-4 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08]">
                <div className="text-[11px] font-medium text-[#71717A] dark:text-zinc-400 mb-1">
                  Original Selection ({grams}g)
                </div>
                <div className="font-display font-semibold text-sm text-[#18181B] dark:text-white mb-3">
                  {selectedFood.name}
                </div>
                <div className="grid grid-cols-4 gap-2 text-xs tabular-nums">
                  <div>
                    <div className="text-[#71717A] dark:text-zinc-500 text-[11px]">Calories</div>
                    <div className="font-mono font-semibold text-[#27272A] dark:text-zinc-200">
                      <AnimatedNumber value={analysis.originalMacros.calories} />
                    </div>
                  </div>
                  <div>
                    <div className="text-[#71717A] dark:text-zinc-500 text-[11px]">Protein</div>
                    <div className="font-mono font-semibold text-[#27272A] dark:text-zinc-200">
                      <AnimatedNumber value={analysis.originalMacros.proteinG} suffix="g" />
                    </div>
                  </div>
                  <div>
                    <div className="text-[#71717A] dark:text-zinc-500 text-[11px]">Carbs</div>
                    <div className="font-mono font-semibold text-[#27272A] dark:text-zinc-200">
                      <AnimatedNumber value={analysis.originalMacros.carbsG} suffix="g" />
                    </div>
                  </div>
                  <div>
                    <div className="text-[#71717A] dark:text-zinc-500 text-[11px]">Fat</div>
                    <div className="font-mono font-semibold text-[#27272A] dark:text-zinc-200">
                      <AnimatedNumber value={analysis.originalMacros.fatG} suffix="g" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-1 flex justify-center">
                <div className="w-8 h-8 rounded-full bg-orange-500/15 border border-orange-400/35 shadow-[0_0_16px_-4px_rgba(249,115,22,0.4)] flex items-center justify-center text-orange-500 dark:text-amber-300">
                  <ArrowRight className="w-4 h-4 rotate-90 lg:rotate-0" />
                </div>
              </div>

              {/* Recommended Alternative Column */}
              <div className="lg:col-span-5 p-4 rounded-xl bg-gradient-to-br from-amber-500/[0.08] via-orange-500/[0.05] to-amber-600/[0.08] border border-orange-500/30">
                <div className="text-[11px] font-medium text-orange-600 dark:text-amber-300 mb-1">
                  Recommended Alternative ({option.servingLabel})
                </div>
                <div className="font-display font-semibold text-sm text-[#18181B] dark:text-white mb-3">
                  {option.alternative.name}
                </div>
                <div className="grid grid-cols-4 gap-2 text-xs tabular-nums">
                  <div>
                    <div className="text-[#71717A] dark:text-zinc-400 text-[11px]">Calories</div>
                    <div className="font-mono font-semibold text-[#18181B] dark:text-white">
                      <AnimatedNumber value={option.altMacros.calories} />
                    </div>
                    <div>{formatDelta(option.deltas.calories, '', false)}</div>
                  </div>
                  <div>
                    <div className="text-[#71717A] dark:text-zinc-400 text-[11px]">Protein</div>
                    <div className="font-mono font-semibold text-[#18181B] dark:text-white">
                      <AnimatedNumber value={option.altMacros.proteinG} suffix="g" />
                    </div>
                    <div>{formatDelta(option.deltas.proteinG, 'g', true)}</div>
                  </div>
                  <div>
                    <div className="text-[#71717A] dark:text-zinc-400 text-[11px]">Carbs</div>
                    <div className="font-mono font-semibold text-[#18181B] dark:text-white">
                      <AnimatedNumber value={option.altMacros.carbsG} suffix="g" />
                    </div>
                    <div>{formatDelta(option.deltas.carbsG, 'g', false)}</div>
                  </div>
                  <div>
                    <div className="text-[#71717A] dark:text-zinc-400 text-[11px]">Fat</div>
                    <div className="font-mono font-semibold text-[#18181B] dark:text-white">
                      <AnimatedNumber value={option.altMacros.fatG} suffix="g" />
                    </div>
                    <div>{formatDelta(option.deltas.fatG, 'g', false)}</div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
