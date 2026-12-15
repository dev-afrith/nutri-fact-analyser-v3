import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Camera,
  CheckCircle2,
  ChevronDown,
  Droplets,
  FileText,
  Flame,
  MessageSquareText,
  Minus,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../context/ThemeContext';
import {
  AnimatedCircularRing,
  AnimatedNumber,
  AnimatedProgressBar,
} from '../components/motion/AnimatedPrimitives';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useToast } from '../components/ui/ToastProvider';
import {
  AppView,
  DailyTotals,
  FoodItem,
  FoodRecommendation,
  LoggedFoodEntry,
  MealType,
  NutrientGapItem,
  NutritionTargets,
  UserProfile,
} from '../types/nutrition';
import { getPastIsoDates } from '../services/storageService';
import { round1 } from '../services/nutritionEngine';
import { sliceVisibleEntries } from '../utils/logUtils';

interface DashboardViewProps {
  profile: UserProfile;
  targets: NutritionTargets;
  todayDate: string;
  todayEntries: LoggedFoodEntry[];
  allLogs: LoggedFoodEntry[];
  todayTotals: DailyTotals;
  nutrientGaps: NutrientGapItem[];
  recommendations: FoodRecommendation[];
  onAdjustWater: (deltaMl: number) => void;
  onDeleteEntry: (entryId: string) => void;
  onLogFood: (
    food: FoodItem,
    grams: number,
    servingLabel: string,
    mealType: MealType,
    allergenStatus: 'safe' | 'warning' | 'unverified'
  ) => void;
  onNavigate: (view: AppView) => void;
  onOpenWeeklyReport: () => void;
}

const MACRO_COLORS = {
  Protein: '#10B981',
  Carbs: '#38BDF8',
  Fat: '#F59E0B',
};

export function DashboardView({
  profile,
  targets,
  todayEntries,
  allLogs,
  todayTotals,
  nutrientGaps,
  recommendations,
  onAdjustWater,
  onDeleteEntry,
  onLogFood,
  onNavigate,
  onOpenWeeklyReport,
}: DashboardViewProps) {
  const { theme } = useTheme();
  const { toast } = useToast();
  const [trendMode, setTrendMode] = useState<'both' | 'calories' | 'protein'>('both');
  const [mealFilter, setMealFilter] = useState<'All' | MealType>('All');
  const [logSearch, setLogSearch] = useState('');
  const [showAllTodayLogs, setShowAllTodayLogs] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<LoggedFoodEntry | null>(null);

  const isDark = theme === 'dark';
  const gridStroke = isDark ? 'rgba(255,255,255,0.07)' : '#E4E4E7';
  const axisColor = isDark ? '#94A3B8' : '#71717A';
  const tooltipStyle = {
    borderRadius: '12px',
    borderColor: isDark ? 'rgba(129,140,248,0.28)' : '#E4E4E7',
    backgroundColor: isDark ? 'rgba(11,13,22,0.95)' : '#FFFFFF',
    color: isDark ? '#F4F4F5' : '#18181B',
    fontSize: '12px',
    backdropFilter: 'blur(12px)',
    boxShadow: isDark
      ? '0 12px 32px rgba(0, 0, 0, 0.7), 0 0 18px rgba(99, 102, 241, 0.25)'
      : '0 10px 25px -5px rgba(24, 24, 27, 0.14)',
  };

  const remainingCalories = Math.max(0, targets.calories - todayTotals.calories);
  const overCalories = Math.max(0, todayTotals.calories - targets.calories);
  const caloriePct = Math.min(100, Math.round((todayTotals.calories / Math.max(1, targets.calories)) * 100));
  const waterPct = Math.min(100, Math.round((todayTotals.waterMl / Math.max(1, targets.waterMl)) * 100));

  const proteinRemainingG = Math.max(0, round1(targets.proteinG - todayTotals.proteinG));
  const fiberRemainingG = Math.max(0, round1(targets.fiberG - todayTotals.fiberG));

  const macroChartData = [
    {
      name: 'Protein',
      label: 'Protein',
      grams: todayTotals.proteinG,
      target: targets.proteinG,
      kcal: Math.round(todayTotals.proteinG * 4),
      pct: Math.min(100, Math.round((todayTotals.proteinG / Math.max(1, targets.proteinG)) * 100)),
      color: MACRO_COLORS.Protein,
      gradient: 'from-emerald-400 to-teal-500',
    },
    {
      name: 'Carbs',
      label: 'Carbohydrates',
      grams: todayTotals.carbsG,
      target: targets.carbsG,
      kcal: Math.round(todayTotals.carbsG * 4),
      pct: Math.min(100, Math.round((todayTotals.carbsG / Math.max(1, targets.carbsG)) * 100)),
      color: MACRO_COLORS.Carbs,
      gradient: 'from-sky-400 to-blue-500',
    },
    {
      name: 'Fat',
      label: 'Healthy Fats',
      grams: todayTotals.fatG,
      target: targets.fatG,
      kcal: Math.round(todayTotals.fatG * 9),
      pct: Math.min(100, Math.round((todayTotals.fatG / Math.max(1, targets.fatG)) * 100)),
      color: MACRO_COLORS.Fat,
      gradient: 'from-amber-400 to-orange-500',
    },
  ];
  const hasMacroData = macroChartData.some((m) => m.kcal > 0);

  const last7Dates = getPastIsoDates(7);
  const trendData = last7Dates.map((iso) => {
    const dayLogs = allLogs.filter((l) => l.date === iso);
    const calories = Math.round(dayLogs.reduce((sum, l) => sum + l.calories, 0));
    const protein = round1(dayLogs.reduce((sum, l) => sum + l.proteinG, 0));
    const dt = new Date(`${iso}T12:00:00`);
    const label = dt.toLocaleDateString('en-US', { weekday: 'short' });
    return { date: iso, day: label, calories, protein };
  });

  const activeGaps = nutrientGaps.filter((g) => g.status === 'Dietary Intake Gap');
  const topRecommendation = recommendations[0] || null;

  const progressBars = [
    { label: 'Protein', val: todayTotals.proteinG, target: targets.proteinG, unit: 'g', gradient: 'bg-gradient-to-r from-emerald-400 to-teal-500' },
    { label: 'Carbohydrates', val: todayTotals.carbsG, target: targets.carbsG, unit: 'g', gradient: 'bg-gradient-to-r from-sky-400 to-blue-500' },
    { label: 'Healthy Fats', val: todayTotals.fatG, target: targets.fatG, unit: 'g', gradient: 'bg-gradient-to-r from-amber-400 to-orange-400' },
    { label: 'Dietary Fiber', val: todayTotals.fiberG, target: targets.fiberG, unit: 'g', gradient: 'bg-gradient-to-r from-emerald-400 to-cyan-400' },
    { label: 'Iron', val: todayTotals.ironMg, target: targets.rda.ironMg, unit: 'mg', gradient: 'bg-gradient-to-r from-[#B5E48C] to-[#7CCB4B]' },
    { label: 'Calcium', val: todayTotals.calciumMg, target: targets.rda.calciumMg, unit: 'mg', gradient: 'bg-gradient-to-r from-[#D8F3B0] to-[#A3D977]' },
    { label: 'Vitamin C', val: todayTotals.vitaminCMg, target: targets.rda.vitaminCMg, unit: 'mg', gradient: 'bg-gradient-to-r from-[#B5E48C] to-emerald-400' },
    { label: 'Potassium', val: todayTotals.potassiumMg, target: targets.rda.potassiumMg, unit: 'mg', gradient: 'bg-gradient-to-r from-[#A3D977] to-teal-400' },
  ];

  const filteredTodayEntries = todayEntries.filter((e) => {
    const matchesMeal = mealFilter === 'All' || e.mealType === mealFilter;
    const matchesSearch =
      !logSearch.trim() ||
      e.foodName.toLowerCase().includes(logSearch.trim().toLowerCase());
    return matchesMeal && matchesSearch;
  });

  const {
    visibleEntries: visibleTodayEntries,
    hasOverflow: hasMoreTodayEntries,
    hiddenCount: hiddenTodayCount,
  } = sliceVisibleEntries(filteredTodayEntries, showAllTodayLogs);

  const handleWater = (delta: number) => {
    onAdjustWater(delta);
  };

  const handleQuickLogRecommendation = (rec: FoodRecommendation) => {
    const hour = new Date().getHours();
    const inferredMeal: MealType =
      hour < 11 ? 'Breakfast' : hour < 15 ? 'Lunch' : hour < 18 ? 'Snack' : 'Dinner';
    onLogFood(
      rec.food,
      rec.recommendedGrams,
      rec.servingLabel,
      inferredMeal,
      'safe'
    );
  };

  const dailySummaryText =
    todayEntries.length === 0
      ? `You have ${targets.calories.toLocaleString()} kcal budgeted for ${profile.fitnessGoal.toLowerCase()} today. Scan your first meal or log a food to calibrate live pacing.`
      : overCalories > 0
      ? `You are ${overCalories.toLocaleString()} kcal above your ${targets.calories.toLocaleString()} kcal target across ${todayEntries.length} logged ${todayEntries.length === 1 ? 'entry' : 'entries'}. Prioritize light, high-fiber options for your next choice.`
      : caloriePct >= 75
      ? `Strong pacing at ${caloriePct}% of your daily goal (${remainingCalories.toLocaleString()} kcal remaining) across ${todayEntries.length} logged ${todayEntries.length === 1 ? 'entry' : 'entries'}.`
      : `You've logged ${todayTotals.calories.toLocaleString()} kcal (${caloriePct}% of target) with ${remainingCalories.toLocaleString()} kcal remaining to support your ${profile.fitnessGoal.toLowerCase()} goal.`;

  const proteinStatusOk = proteinRemainingG <= 5;
  const fiberStatusOk = fiberRemainingG <= 3;

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* Compact Greeting Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-1">
        <div className="space-y-1">
          <h2 className="font-display font-bold text-xl sm:text-2xl text-zinc-900 dark:text-white tracking-tight">
            Good day,{' '}
            <span className="bg-gradient-to-r from-[#2E5813] via-[#4A851C] to-[#2E5813] dark:from-[#D8F3B0] dark:via-[#B5E48C] dark:to-[#A3D977] bg-clip-text text-transparent">
              {profile.name.split(' ')[0]}
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
            <span className="font-semibold text-[#2E5813] dark:text-[#D8F3B0]">
              {profile.fitnessGoal}
            </span>
            <span aria-hidden="true">·</span>
            <span>{profile.dietaryPreference}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">
              BMI {targets.bmi} ({targets.bmiCategory})
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">TDEE {targets.tdee} kcal</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenWeeklyReport}
            className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5 text-[#2E5813] dark:text-[#B5E48C]" />
            <span>Weekly PDF</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('calculator')}
            className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Calculator className="w-3.5 h-3.5 text-[#2E5813] dark:text-[#B5E48C]" />
            <span>Lookup Food</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('recommendations')}
            className="btn-huly-primary px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Personalized Picks</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Primary Row: Animated Calorie Overview Ring + Hydration Ring */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Calorie Overview Card */}
        <div className="lg:col-span-8 saas-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display font-semibold text-sm sm:text-base text-zinc-900 dark:text-white">
                Calorie Overview
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Calibrated to your {profile.fitnessGoal.toLowerCase()} target
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#2E5813] dark:text-[#D8F3B0] tabular-nums shrink-0">
              <AnimatedNumber value={caloriePct} suffix="%" /> of daily target
            </span>
          </div>

          <div className="flex flex-col md:flex-row items-center gap-4 xl:gap-5 min-w-0">
            {/* Animated Gradient Circular Energy Ring */}
            <AnimatedCircularRing
              percentage={caloriePct}
              size={104}
              strokeWidth={9}
              startColor={overCalories > 0 ? '#F43F5E' : '#B5E48C'}
              endColor={overCalories > 0 ? '#EF4444' : '#7CCB4B'}
            >
              <AnimatedNumber
                value={caloriePct}
                suffix="%"
                className="font-mono text-xl font-bold text-zinc-900 dark:text-white leading-none"
              />
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mt-1">
                {overCalories > 0 ? 'Over' : 'Goal'}
              </span>
            </AnimatedCircularRing>

            <div className="flex-1 w-full min-w-0 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="min-w-0 overflow-hidden p-3.5 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07]">
                <div className="flex items-center justify-between gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="whitespace-nowrap">Daily Target</span>
                  <Target className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                </div>
                <div className="flex items-baseline flex-wrap gap-x-1 mt-1.5 font-mono text-lg xl:text-xl font-bold text-zinc-900 dark:text-white tabular-nums leading-tight">
                  <AnimatedNumber value={targets.calories} />
                  <span className="text-[11px] font-sans font-normal text-zinc-500 dark:text-zinc-400">
                    kcal
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5 tabular-nums truncate">
                  BMR {targets.bmr} · TDEE {targets.tdee}
                </div>
              </div>

              <div className="min-w-0 overflow-hidden p-3.5 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07]">
                <div className="flex items-center justify-between gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                  <span className="whitespace-nowrap">Consumed Today</span>
                  <Flame className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                </div>
                <div className="flex items-baseline flex-wrap gap-x-1 mt-1.5 font-mono text-lg xl:text-xl font-bold text-zinc-900 dark:text-white tabular-nums leading-tight">
                  <AnimatedNumber value={todayTotals.calories} />
                  <span className="text-[11px] font-sans font-normal text-zinc-500 dark:text-zinc-400">
                    kcal
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5 tabular-nums truncate">
                  {todayEntries.length} {todayEntries.length === 1 ? 'entry' : 'entries'} · {todayTotals.fiberG}g fiber
                </div>
              </div>

              <div className="min-w-0 overflow-hidden p-3.5 rounded-xl bg-[#B5E48C]/[0.12] dark:bg-gradient-to-br dark:from-[#B5E48C]/15 dark:to-[#7CCB4B]/10 border border-[#B5E48C]/35">
                <div className="flex items-center justify-between gap-1 text-[11px] text-zinc-600 dark:text-zinc-300">
                  <span className="truncate">{overCalories > 0 ? 'Over Budget' : 'Remaining'}</span>
                  <Utensils className="w-3.5 h-3.5 text-[#2E5813] dark:text-[#B5E48C] shrink-0" />
                </div>
                <div
                  className={`flex items-baseline flex-wrap gap-x-1 mt-1.5 font-mono text-lg xl:text-xl font-bold tabular-nums leading-tight ${
                    overCalories > 0
                      ? 'text-red-500 dark:text-red-400'
                      : 'text-[#2E5813] dark:text-[#D8F3B0]'
                  }`}
                >
                  <AnimatedNumber
                    value={overCalories > 0 ? overCalories : remainingCalories}
                    prefix={overCalories > 0 ? '-' : ''}
                  />
                  <span className="text-[11px] font-sans font-normal text-zinc-500 dark:text-zinc-400">
                    kcal
                  </span>
                </div>
                <div className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1.5 tabular-nums truncate">
                  Protein left:{' '}
                  <AnimatedNumber
                    value={proteinRemainingG}
                    decimals={1}
                    suffix="g"
                    className="font-mono font-semibold text-emerald-500"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="pt-1">
            <AnimatedProgressBar
              percentage={caloriePct}
              heightClass="h-2"
              barClassName={
                overCalories > 0
                  ? 'bg-gradient-to-r from-rose-500 to-red-500 shadow-[0_0_12px_rgba(244,63,94,0.6)]'
                  : 'bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#7CCB4B] shadow-[0_0_12px_rgba(181,228,140,0.5)]'
              }
            />
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
              <span>0 kcal</span>
              <span>
                <AnimatedNumber value={todayTotals.calories} /> / {targets.calories.toLocaleString()} kcal
              </span>
            </div>
          </div>
        </div>

        {/* Interactive Water Intake Tracker with Animated Ring */}
        <div className="lg:col-span-4 saas-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 min-w-0">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-semibold text-sm sm:text-base text-zinc-900 dark:text-white">
                  Hydration
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Daily fluid intake goal
                </p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center shrink-0">
                <Droplets className="w-4 h-4 text-sky-400" />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <AnimatedCircularRing
                  percentage={waterPct}
                  size={80}
                  strokeWidth={7}
                  startColor="#38BDF8"
                  endColor="#3B82F6"
                >
                  <AnimatedNumber
                    value={waterPct}
                    suffix="%"
                    className="font-mono text-sm font-bold text-zinc-900 dark:text-white"
                  />
                </AnimatedCircularRing>

                <div className="min-w-0">
                  <div className="flex items-baseline gap-1 font-mono text-2xl font-bold text-zinc-900 dark:text-white tabular-nums leading-tight">
                    <AnimatedNumber value={todayTotals.waterMl} />
                    <span className="text-xs font-sans font-normal text-zinc-500 dark:text-zinc-400">
                      ml
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums whitespace-nowrap">
                    of {targets.waterMl.toLocaleString()} ml goal
                  </div>
                </div>
              </div>

              <div className="hidden sm:flex lg:hidden flex-col items-end text-right shrink-0 tabular-nums">
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">Remaining</span>
                <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-300 mt-0.5">
                  {Math.max(0, targets.waterMl - todayTotals.waterMl).toLocaleString()} ml
                </span>
              </div>
            </div>

            <div>
              <AnimatedProgressBar
                percentage={waterPct}
                heightClass="h-2"
                barClassName="bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500"
              />
              <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mt-1.5 tabular-nums">
                <span>{Math.round(todayTotals.waterMl / 250)} / {Math.ceil(targets.waterMl / 250)} glasses</span>
                <span className="text-sky-600 dark:text-sky-300 font-medium">
                  {Math.max(0, targets.waterMl - todayTotals.waterMl).toLocaleString()} ml left
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleWater(-250)}
              className="btn-huly-glass p-2.5 rounded-xl min-h-[40px]"
              aria-label="Subtract 250 ml water"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleWater(250)}
              className="flex-1 py-2 px-3 min-h-[40px] rounded-xl bg-sky-500/15 hover:bg-sky-500/25 active:scale-[0.98] border border-sky-400/30 text-sky-700 dark:text-sky-300 text-xs font-semibold transition-all inline-flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>250 ml</span>
            </button>
            <button
              type="button"
              onClick={() => handleWater(500)}
              className="btn-huly-glass py-2 px-3.5 min-h-[40px] rounded-xl text-xs font-medium whitespace-nowrap"
            >
              +500 ml
            </button>
          </div>
        </div>
      </div>

      {/* Compact AI Nutrition Insights Section */}
      <section className="saas-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#B5E48C]/20 border border-[#B5E48C]/35 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#2E5813] dark:text-[#B5E48C]" />
            </div>
            <div>
              <h3 className="font-display font-semibold text-sm sm:text-base text-zinc-900 dark:text-white leading-tight">
                AI Nutrition Insights
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Real-time guidance calibrated to your intake and RDA targets
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('chatbot')}
            className="btn-huly-glass px-3.5 py-1.5 rounded-xl text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-center"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>Ask AI Coach</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {/* 1. Daily Summary */}
          <div className="p-3 rounded-xl bg-[#B5E48C]/[0.08] dark:bg-gradient-to-br dark:from-[#B5E48C]/12 dark:to-[#A3D977]/[0.05] border border-[#B5E48C]/30 flex flex-col justify-between gap-1.5">
            <div className="text-[11px] font-semibold text-[#2E5813] dark:text-[#D8F3B0]">
              Daily Summary
            </div>
            <p className="text-[11.5px] text-zinc-700 dark:text-zinc-200 leading-snug">
              {dailySummaryText}
            </p>
          </div>

          {/* 2. Protein Intake Alert */}
          <div className="p-3 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07] flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                Protein Status
              </span>
              {proteinStatusOk ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <span className="text-[11px] font-mono font-semibold text-emerald-500 tabular-nums">
                  {macroChartData[0].pct}%
                </span>
              )}
            </div>
            <p className="text-[11.5px] text-zinc-700 dark:text-zinc-200 leading-snug">
              {proteinStatusOk ? (
                <>Daily protein target reached ({todayTotals.proteinG}g / {targets.proteinG}g).</>
              ) : (
                <>
                  <strong className="font-mono text-zinc-900 dark:text-white">{proteinRemainingG}g</strong> left ({todayTotals.proteinG}g / {targets.proteinG}g logged). Add a high-protein {profile.dietaryPreference.toLowerCase()} serving.
                </>
              )}
            </p>
          </div>

          {/* 3. Fiber & Nutrient Gap Suggestion */}
          <div className="p-3 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07] flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                Fiber &amp; Micronutrients
              </span>
              {activeGaps.length > 0 && (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              )}
            </div>
            <p className="text-[11.5px] text-zinc-700 dark:text-zinc-200 leading-snug">
              {fiberStatusOk ? (
                <>Fiber on target ({todayTotals.fiberG}g / {targets.fiberG}g). </>
              ) : (
                <>
                  <strong className="font-mono text-zinc-900 dark:text-white">{fiberRemainingG}g</strong> more fiber suggested.{' '}
                </>
              )}
              {activeGaps.length > 0
                ? `Watch gaps: ${activeGaps.slice(0, 3).map((g) => g.label).join(', ')}.`
                : 'No major micronutrient gaps flagged.'}
            </p>
            {activeGaps.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('deficiencies')}
                className="text-[11px] font-semibold text-[#2E5813] dark:text-[#B5E48C] hover:underline self-start"
              >
                Inspect intake gaps →
              </button>
            )}
          </div>

          {/* 4. Smart Meal Recommendation */}
          <div className="p-3 rounded-xl bg-[#B5E48C]/[0.08] dark:bg-gradient-to-br dark:from-[#D8F3B0]/10 dark:to-[#B5E48C]/[0.05] border border-[#B5E48C]/30 flex flex-col justify-between gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#2E5813] dark:text-[#D8F3B0]">
                Smart Meal Pick
              </span>
              {topRecommendation && (
                <span className="text-[11px] font-mono font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
                  {topRecommendation.calories} kcal
                </span>
              )}
            </div>
            {topRecommendation ? (
              <>
                <div>
                  <div className="text-xs font-semibold text-zinc-900 dark:text-white truncate">
                    {topRecommendation.food.name}
                  </div>
                  <div className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-0.5 tabular-nums truncate">
                    {topRecommendation.servingLabel} · P {topRecommendation.proteinG}g · C {topRecommendation.carbsG}g
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleQuickLogRecommendation(topRecommendation)}
                    className="btn-huly-primary px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Log</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('recommendations')}
                    className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white whitespace-nowrap"
                  >
                    More picks
                  </button>
                </div>
              </>
            ) : (
              <p className="text-[11.5px] text-zinc-600 dark:text-zinc-300">
                Explore personalized foods matched to your remaining macros.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Charts Row: Animated Macronutrient Breakdown + Daily Nutrient Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 saas-card rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="mb-2">
            <h3 className="font-display font-semibold text-sm sm:text-base text-zinc-900 dark:text-white">
              Macronutrient Breakdown
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Protein, Carbohydrates, and Healthy Fats against targets
            </p>
          </div>

          {hasMacroData ? (
            <div className="flex-1 flex flex-col justify-between gap-3">
              <div className="relative h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={macroChartData}
                      dataKey="kcal"
                      nameKey="label"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={74}
                      paddingAngle={3}
                      stroke="none"
                      animationDuration={750}
                      animationEasing="ease-out"
                    >
                      {macroChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [`${value ?? 0} kcal`, String(name ?? '')]}
                      contentStyle={tooltipStyle}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center tabular-nums">
                  <AnimatedNumber
                    value={todayTotals.calories}
                    className="font-mono text-lg font-bold text-zinc-900 dark:text-white"
                  />
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">kcal logged</span>
                </div>
              </div>

              <div className="space-y-2 pt-2.5 border-t border-zinc-200/80 dark:border-white/[0.08] tabular-nums">
                {macroChartData.map((m) => (
                  <div key={m.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800 dark:text-zinc-200">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: m.color }}
                        />
                        {m.label}
                      </span>
                      <span className="font-mono text-zinc-500 dark:text-zinc-400">
                        <strong className="text-zinc-900 dark:text-white">
                          <AnimatedNumber value={m.grams} decimals={1} suffix="g" />
                        </strong>{' '}
                        / {m.target}g <span className="text-zinc-500">({m.pct}%)</span>
                      </span>
                    </div>
                    <AnimatedProgressBar
                      percentage={m.pct}
                      heightClass="h-1.5"
                      barClassName={`bg-gradient-to-r ${m.gradient}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <div className="w-10 h-10 rounded-xl bg-[#B5E48C]/15 border border-[#B5E48C]/35 flex items-center justify-center mb-2.5">
                <Camera className="w-4 h-4 text-[#2E5813] dark:text-[#B5E48C]" />
              </div>
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-200 mb-1">
                No meals logged today yet
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3 max-w-[220px]">
                Scan a meal photo or look up a food to see your macro split.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="btn-huly-primary px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Log First Meal</span>
              </button>
            </div>
          )}
        </div>

        {/* Daily Nutrient Progress Bars */}
        <div className="lg:col-span-7 saas-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-semibold text-sm sm:text-base text-zinc-900 dark:text-white">
                Daily Nutrient Progress
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Macros, fiber, and key vitamins &amp; minerals vs. daily RDA
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('deficiencies')}
              className="text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] hover:underline whitespace-nowrap"
            >
              All 8 RDA Targets
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
            {progressBars.map((item) => {
              const pct = Math.min(100, Math.round((item.val / Math.max(1, item.target)) * 100));
              return (
                <div key={item.label}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-zinc-800 dark:text-zinc-200">{item.label}</span>
                    <span className="font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <strong className="text-zinc-900 dark:text-white">
                        <AnimatedNumber value={item.val} decimals={item.unit === 'g' ? 1 : 0} />
                      </strong>{' '}
                      / {item.target} {item.unit} <span className="text-zinc-500">({pct}%)</span>
                    </span>
                  </div>
                  <AnimatedProgressBar
                    percentage={pct}
                    heightClass="h-1.5"
                    barClassName={item.gradient}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact 7-Day Calorie & Protein Trend Chart */}
      <div className="saas-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display font-semibold text-sm sm:text-base text-zinc-900 dark:text-white">
              7-Day Calorie &amp; Protein Trend
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Daily total energy (kcal) and protein intake (g) over the past week
            </p>
          </div>

          <div className="inline-flex p-1 bg-zinc-100/90 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.08] rounded-xl self-start">
            {(
              [
                { id: 'both', label: 'Combined' },
                { id: 'calories', label: 'Calories' },
                { id: 'protein', label: 'Protein' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTrendMode(opt.id)}
                className={`relative px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  trendMode === opt.id
                    ? 'text-[#14200D]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {trendMode === opt.id && (
                  <motion.span
                    layoutId="trend-mode-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_12px_-2px_rgba(181,228,140,0.6)]"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trendData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="hulyCalorieBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D8F3B0" stopOpacity={0.98} />
                  <stop offset="55%" stopColor="#B5E48C" stopOpacity={0.92} />
                  <stop offset="100%" stopColor="#A3D977" stopOpacity={0.8} />
                </linearGradient>
                <linearGradient id="hulyProteinBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#34D399" stopOpacity={0.95} />
                  <stop offset="100%" stopColor="#10B981" stopOpacity={0.68} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 11, fill: axisColor }}
                axisLine={false}
                tickLine={false}
              />
              {(trendMode === 'both' || trendMode === 'calories') && (
                <YAxis
                  yAxisId="kcal"
                  tick={{ fontSize: 11, fill: axisColor }}
                  axisLine={false}
                  tickLine={false}
                />
              )}
              {(trendMode === 'both' || trendMode === 'protein') && (
                <YAxis
                  yAxisId="prot"
                  orientation={trendMode === 'both' ? 'right' : 'left'}
                  tick={{ fontSize: 11, fill: axisColor }}
                  axisLine={false}
                  tickLine={false}
                />
              )}
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: isDark ? 'rgba(181,228,140,0.08)' : 'rgba(181,228,140,0.12)' }} />
              {(trendMode === 'both' || trendMode === 'calories') && (
                <Bar
                  yAxisId="kcal"
                  dataKey="calories"
                  name="Calories (kcal)"
                  fill="url(#hulyCalorieBar)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                  animationDuration={750}
                />
              )}
              {(trendMode === 'both' || trendMode === 'protein') && (
                <Bar
                  yAxisId="prot"
                  dataKey="protein"
                  name="Protein (g)"
                  fill="url(#hulyProteinBar)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={20}
                  animationDuration={750}
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Collapsible Today's Food Log (Shows up to 3 entries with dropdown toggle) */}
      <div className="saas-card saas-card-static rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-zinc-200/80 dark:border-white/[0.08] space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-semibold text-sm sm:text-base text-zinc-900 dark:text-white">
                Today&apos;s Food Log
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {todayEntries.length} verified {todayEntries.length === 1 ? 'entry' : 'entries'} logged today
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] hover:underline whitespace-nowrap self-start sm:self-center"
            >
              Open Full History
            </button>
          </div>

          {todayEntries.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="inline-flex flex-wrap p-1 bg-zinc-100/90 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.08] rounded-xl gap-0.5 self-start">
                {(['All', 'Breakfast', 'Lunch', 'Dinner', 'Snack'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setMealFilter(tab)}
                    className={`relative px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      mealFilter === tab
                        ? 'text-[#14200D]'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                    }`}
                  >
                    {mealFilter === tab && (
                      <motion.span
                        layoutId="dashboard-meal-filter"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_12px_-2px_rgba(181,228,140,0.6)]"
                      />
                    )}
                    <span className="relative z-10">{tab}</span>
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Filter logged items..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.09] text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/20"
                />
              </div>
            </div>
          )}
        </div>

        {todayEntries.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-200 mb-1">
              Your food log for today is empty
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
              Scan a meal photo or search USDA FoodData Central to record your first meal.
            </p>
            <div className="flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('scanner')}
                className="btn-huly-primary px-3.5 py-1.5 rounded-xl text-xs font-semibold"
              >
                Open AI Scanner
              </button>
              <button
                type="button"
                onClick={() => onNavigate('calculator')}
                className="btn-huly-glass px-3.5 py-1.5 rounded-xl text-xs font-semibold"
              >
                Open Calculator
              </button>
            </div>
          </div>
        ) : filteredTodayEntries.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No logged foods match your current filter.
          </div>
        ) : (
          <>
            {/* Desktop Data Table */}
            <div className="hidden md:block">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200/80 dark:border-white/[0.07] bg-zinc-50/70 dark:bg-white/[0.02] text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    <th className="py-2.5 px-5">Food</th>
                    <th className="py-2.5 px-4">Meal</th>
                    <th className="py-2.5 px-4 text-right">Portion</th>
                    <th className="py-2.5 px-4 text-right">Calories</th>
                    <th className="py-2.5 px-4 text-right">P / C / F</th>
                    <th className="py-2.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/60 dark:divide-white/[0.06] text-sm">
                  {visibleTodayEntries.map((entry) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-[#B5E48C]/[0.06] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-2.5 px-5">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100 text-[13px]">
                          {entry.foodName}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {entry.source}
                          {entry.allergenStatus === 'unverified' && (
                            <span className="text-amber-600 dark:text-amber-400">
                              {' '}· Allergen safety unverified
                            </span>
                          )}
                          {entry.allergenStatus === 'warning' && (
                            <span className="text-red-500 dark:text-red-400 font-medium">
                              {' '}· Allergen warning
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-zinc-600 dark:text-zinc-400 whitespace-nowrap">
                        {entry.mealType}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        {entry.grams}g
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[13px] font-semibold text-zinc-900 dark:text-white tabular-nums whitespace-nowrap">
                        {entry.calories} kcal
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        {entry.proteinG}g / {entry.carbsG}g / {entry.fatG}g
                      </td>
                      <td className="py-2.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => setPendingDelete(entry)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                          aria-label={`Remove ${entry.foodName}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
              {visibleTodayEntries.map((entry) => (
                <div key={entry.id} className="px-4 py-3 space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {entry.foodName}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {entry.mealType} · {entry.grams}g · {entry.source}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingDelete(entry)}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-red-500 hover:bg-red-500/10 shrink-0"
                      aria-label={`Remove ${entry.foodName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="font-semibold text-zinc-900 dark:text-white">
                      {entry.calories} kcal
                    </span>
                    <span className="text-zinc-600 dark:text-zinc-400">
                      P {entry.proteinG}g · C {entry.carbsG}g · F {entry.fatG}g
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Expand / Collapse Dropdown Footer */}
            {hasMoreTodayEntries && (
              <div className="border-t border-zinc-200/70 dark:border-white/[0.07] bg-zinc-50/50 dark:bg-white/[0.02]">
                <button
                  type="button"
                  onClick={() => setShowAllTodayLogs((prev) => !prev)}
                  aria-expanded={showAllTodayLogs}
                  className="w-full py-2.5 px-4 min-h-[42px] flex items-center justify-center gap-1.5 text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] hover:bg-[#B5E48C]/10 transition-colors"
                >
                  <span>
                    {showAllTodayLogs
                      ? 'Show less'
                      : `Show all ${filteredTodayEntries.length} entries (${hiddenTodayCount} more)`}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      showAllTodayLogs ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Remove logged food entry?"
        description={
          pendingDelete
            ? `Remove "${pendingDelete.foodName}" (${pendingDelete.calories} kcal) from today's nutrition log?`
            : ''
        }
        confirmLabel="Remove Entry"
        tone="danger"
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteEntry(pendingDelete.id);
            toast({
              title: 'Entry removed',
              description: `${pendingDelete.foodName} was deleted from today's log.`,
              variant: 'info',
            });
          }
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
