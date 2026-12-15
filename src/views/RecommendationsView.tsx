import { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Plus, Search, ShieldCheck } from 'lucide-react';
import { AnimatedNumber } from '../components/motion/AnimatedPrimitives';
import { useToast } from '../components/ui/ToastProvider';
import { round1 } from '../services/nutritionEngine';
import {
  DailyTotals,
  FoodItem,
  FoodRecommendation,
  MealType,
  NutritionTargets,
  UserProfile,
} from '../types/nutrition';

interface RecommendationsViewProps {
  profile: UserProfile;
  targets: NutritionTargets;
  todayTotals: DailyTotals;
  recommendations: FoodRecommendation[];
  onLogFood: (
    food: FoodItem,
    grams: number,
    servingLabel: string,
    mealType: MealType,
    allergenStatus: 'safe' | 'warning' | 'unverified'
  ) => void;
}

type FilterMode = 'all' | 'protein' | 'gaps' | 'light';

export function RecommendationsView({
  profile,
  targets,
  todayTotals,
  recommendations,
  onLogFood,
}: RecommendationsViewProps) {
  const { toast } = useToast();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');
  const [mealType, setMealType] = useState<MealType>('Dinner');
  const [justLoggedId, setJustLoggedId] = useState<string | null>(null);

  const remainingCalories = Math.max(0, targets.calories - todayTotals.calories);
  const remainingProtein = Math.max(0, round1(targets.proteinG - todayTotals.proteinG));
  const remainingFiber = Math.max(0, round1(targets.fiberG - todayTotals.fiberG));

  const filtered = recommendations.filter((rec) => {
    const matchesSearch =
      !search.trim() ||
      `${rec.food.name} ${rec.food.category}`.toLowerCase().includes(search.trim().toLowerCase());
    if (!matchesSearch) return false;
    if (filter === 'protein') return rec.proteinG >= 10;
    if (filter === 'gaps') return rec.filledGaps.length > 0;
    if (filter === 'light') return rec.calories <= 220;
    return true;
  });

  const handleLog = (rec: FoodRecommendation) => {
    onLogFood(rec.food, rec.recommendedGrams, rec.servingLabel, mealType, 'safe');
    setJustLoggedId(rec.food.id);
    setTimeout(() => setJustLoggedId(null), 2200);
  };

  return (
    <div className="space-y-4">
      {/* Context Summary & Filter Toolbar */}
      <div className="saas-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl text-zinc-900 dark:text-white">
              Tailored for Your Remaining Daily Targets
            </h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Filtered strictly for <strong className="text-zinc-900 dark:text-zinc-200">{profile.dietaryPreference}</strong> · Goal:{' '}
              <strong className="text-zinc-900 dark:text-zinc-200">{profile.fitnessGoal}</strong>
              {profile.allergies.length > 0 && (
                <>
                  {' · '}Hard-excluding:{' '}
                  <strong className="text-red-500 dark:text-red-400">{profile.allergies.join(', ')}</strong>
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 tabular-nums">
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Remaining Calories</div>
              <div className="font-mono text-lg font-bold text-[#2E5813] dark:text-[#B5E48C]">
                <AnimatedNumber value={remainingCalories} suffix=" kcal" />
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Remaining Protein</div>
              <div className="font-mono text-lg font-bold text-emerald-500">
                <AnimatedNumber value={remainingProtein} decimals={1} suffix="g" />
              </div>
            </div>
            <div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Remaining Fiber</div>
              <div className="font-mono text-lg font-bold text-zinc-900 dark:text-white">
                <AnimatedNumber value={remainingFiber} decimals={1} suffix="g" />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3.5 pt-3 border-t border-zinc-200/80 dark:border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="inline-flex flex-wrap p-1 bg-zinc-100/90 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.08] rounded-xl gap-1 self-start">
            {(
              [
                { id: 'all', label: 'Top Matches' },
                { id: 'protein', label: 'High Protein (10g+)' },
                { id: 'gaps', label: 'Close Nutrient Gaps' },
                { id: 'light', label: 'Light (<220 kcal)' },
              ] as Array<{ id: FilterMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'text-[#14200D]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {filter === tab.id && (
                  <motion.span
                    layoutId="recs-filter-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_12px_-2px_rgba(181,228,140,0.6)]"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 sm:flex-none sm:w-52">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search recommendations..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-[#0E0C10] border border-zinc-200 dark:border-white/[0.1] text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#B5E48C]"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-500 dark:text-zinc-400">Meal:</span>
              <select
                value={mealType}
                onChange={(e) => setMealType(e.target.value as MealType)}
                className="px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-white/[0.1] bg-white dark:bg-[#0E0C10] font-medium text-zinc-800 dark:text-zinc-200"
              >
                <option value="Breakfast">Breakfast</option>
                <option value="Lunch">Lunch</option>
                <option value="Dinner">Dinner</option>
                <option value="Snack">Snack</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Recommendations Grid */}
      {filtered.length === 0 ? (
        <div className="saas-card rounded-2xl p-12 text-center space-y-2">
          <div className="text-sm font-semibold text-zinc-900 dark:text-white">
            No matching foods for this filter
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            All recommendations strictly enforce your dietary preference and allergy exclusions. Try switching back to Top Matches.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((rec) => {
            const isLogged = justLoggedId === rec.food.id;
            const totalMacroKcal = Math.max(1, rec.proteinG * 4 + rec.carbsG * 4 + rec.fatG * 9);
            const pPct = Math.round(((rec.proteinG * 4) / totalMacroKcal) * 100);
            const cPct = Math.round(((rec.carbsG * 4) / totalMacroKcal) * 100);
            const fPct = Math.max(0, 100 - pPct - cPct);

            return (
              <div
                key={rec.food.id}
                className="saas-card rounded-2xl p-4 flex flex-col justify-between"
              >
                <div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-0.5">
                    {rec.food.category} · {rec.servingLabel}
                  </div>
                  <h3 className="font-display font-semibold text-sm sm:text-[15px] text-zinc-900 dark:text-white leading-snug">
                    {rec.food.name}
                  </h3>

                  {/* Proportional Macro Mini-Bar */}
                  <div className="mt-2.5 h-1.5 w-full rounded-full overflow-hidden flex bg-zinc-200 dark:bg-white/[0.08]">
                    <div className="bg-emerald-400" style={{ width: `${pPct}%` }} title={`Protein ${pPct}%`} />
                    <div className="bg-sky-400" style={{ width: `${cPct}%` }} title={`Carbs ${cPct}%`} />
                    <div className="bg-amber-400" style={{ width: `${fPct}%` }} title={`Fat ${fPct}%`} />
                  </div>

                  {/* Tabular Macro Strip */}
                  <div className="mt-2.5 grid grid-cols-4 gap-2 py-2 border-y border-zinc-200/70 dark:border-white/[0.07] text-xs tabular-nums">
                    <div>
                      <div className="text-zinc-500 text-[10.5px]">Calories</div>
                      <div className="font-mono font-semibold text-zinc-900 dark:text-white">
                        {rec.calories}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 text-[10.5px]">Protein</div>
                      <div className="font-mono font-semibold text-emerald-500">
                        {rec.proteinG}g
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 text-[10.5px]">Carbs</div>
                      <div className="font-mono font-semibold text-sky-400">
                        {rec.carbsG}g
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 text-[10.5px]">Fiber</div>
                      <div className="font-mono font-semibold text-zinc-900 dark:text-white">
                        {rec.fiberG}g
                      </div>
                    </div>
                  </div>

                  {/* Rationale */}
                  <div className="mt-2.5 space-y-1">
                    <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                      Why this fits today
                    </div>
                    <ul className="space-y-0.5 text-[11.5px] text-zinc-600 dark:text-zinc-400 leading-snug">
                      {rec.reasons.map((r, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <span className="text-[#2E5813] dark:text-[#B5E48C] mt-0.5">•</span>
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-3.5 pt-3 border-t border-zinc-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2.5">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-500">
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Allergen-safe</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLog(rec)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                      isLogged
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        : 'btn-huly-primary'
                    }`}
                  >
                    {isLogged ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Logged</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Log Food</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
