import { useState } from 'react';
import { motion } from 'motion/react';
import { Calendar, Copy, FileText, Search, Trash2 } from 'lucide-react';
import { AnimatedNumber } from '../components/motion/AnimatedPrimitives';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useToast } from '../components/ui/ToastProvider';
import { summarizeDailyEntries } from '../services/nutritionEngine';
import { getPastIsoDates } from '../services/storageService';
import { LoggedFoodEntry, MealType, NutritionTargets } from '../types/nutrition';

interface HistoryViewProps {
  todayDate: string;
  allLogs: LoggedFoodEntry[];
  waterLogs: Record<string, number>;
  targets: NutritionTargets;
  onDeleteEntry: (entryId: string) => void;
  onDuplicateToToday: (entry: LoggedFoodEntry) => void;
  onOpenWeeklyReport: () => void;
}

const MEAL_ORDER: MealType[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export function HistoryView({
  todayDate,
  allLogs,
  waterLogs,
  targets,
  onDeleteEntry,
  onDuplicateToToday,
  onOpenWeeklyReport,
}: HistoryViewProps) {
  const { toast } = useToast();
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingDelete, setPendingDelete] = useState<LoggedFoodEntry | null>(null);

  const recentDates = getPastIsoDates(7).reverse();

  const dayEntries = allLogs.filter((l) => l.date === selectedDate);
  const filteredEntries = searchTerm.trim()
    ? dayEntries.filter((e) =>
        `${e.foodName} ${e.mealType}`.toLowerCase().includes(searchTerm.trim().toLowerCase())
      )
    : dayEntries;

  const totals = summarizeDailyEntries(dayEntries, waterLogs[selectedDate] || 0);

  const formatDateLabel = (iso: string) => {
    if (iso === todayDate) return 'Today';
    const dt = new Date(`${iso}T12:00:00`);
    return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  };

  const handleDuplicate = (entry: LoggedFoodEntry) => {
    onDuplicateToToday(entry);
    toast({
      title: 'Added to today',
      description: `${entry.foodName} (${entry.calories} kcal) was re-logged for today.`,
      variant: 'success',
    });
  };

  return (
    <div className="space-y-4">
      {/* Date Navigation & Daily Scorecard */}
      <div className="saas-card saas-card-static rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-[#18181B] dark:text-white">
              Daily Food &amp; Hydration History
            </h2>
            <p className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5">
              Inspect past meals, check allergen statuses, or copy any entry into today&apos;s log.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
            <button
              type="button"
              onClick={onOpenWeeklyReport}
              className="btn-huly-primary px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Export Weekly PDF</span>
            </button>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#71717A] dark:text-zinc-400" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] text-xs font-mono text-[#27272A] dark:text-zinc-200 bg-white dark:bg-white/[0.04] focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/20"
              />
            </div>
          </div>
        </div>

        {/* Last 7 Days Quick Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
          {recentDates.map((iso) => {
            const isSelected = iso === selectedDate;
            const kcal = Math.round(
              allLogs.filter((l) => l.date === iso).reduce((s, l) => s + l.calories, 0)
            );
            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelectedDate(iso)}
                className={`relative px-3 py-2.5 rounded-xl border text-left transition-all ${
                  isSelected
                    ? 'border-[#B5E48C]/70 text-[#2E5813] dark:text-[#D8F3B0]'
                    : 'bg-[#FAFAF9] dark:bg-white/[0.02] border-[#E4E4E7] dark:border-white/[0.07] text-[#27272A] dark:text-zinc-300 hover:bg-zinc-100/80 dark:hover:bg-white/[0.05] hover:border-[#B5E48C]/40'
                }`}
              >
                {isSelected && (
                  <motion.div
                    layoutId="historyActiveDate"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-br from-[#D8F3B0]/20 to-[#B5E48C]/20 dark:from-[#B5E48C]/20 dark:to-[#A3D977]/15 shadow-[0_0_20px_-6px_rgba(181,228,140,0.4)] pointer-events-none"
                  />
                )}
                <div className="relative text-xs font-semibold truncate">{formatDateLabel(iso)}</div>
                <div className="relative text-[11px] font-mono text-[#71717A] dark:text-zinc-400 tabular-nums mt-0.5">
                  {kcal} kcal
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Date Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4 border-t border-[#E4E4E7] dark:border-white/[0.08] text-xs tabular-nums">
          <div>
            <div className="text-[#71717A] dark:text-zinc-400">Calories</div>
            <div className="font-mono font-bold text-[#18181B] dark:text-white text-sm mt-0.5">
              <AnimatedNumber value={totals.calories} />{' '}
              <span className="text-[11px] font-normal text-[#71717A] dark:text-zinc-500">
                / {targets.calories}
              </span>
            </div>
          </div>
          <div>
            <div className="text-[#71717A] dark:text-zinc-400">Protein</div>
            <div className="font-mono font-semibold text-[#16A36A] dark:text-emerald-400 text-sm mt-0.5">
              <AnimatedNumber value={totals.proteinG} suffix="g" />
            </div>
          </div>
          <div>
            <div className="text-[#71717A] dark:text-zinc-400">Carbs</div>
            <div className="font-mono font-semibold text-[#269BCB] dark:text-sky-400 text-sm mt-0.5">
              <AnimatedNumber value={totals.carbsG} suffix="g" />
            </div>
          </div>
          <div>
            <div className="text-[#71717A] dark:text-zinc-400">Fat</div>
            <div className="font-mono font-semibold text-[#E9A23B] dark:text-amber-400 text-sm mt-0.5">
              <AnimatedNumber value={totals.fatG} suffix="g" />
            </div>
          </div>
          <div>
            <div className="text-[#71717A] dark:text-zinc-400">Fiber</div>
            <div className="font-mono font-semibold text-[#18181B] dark:text-white text-sm mt-0.5">
              <AnimatedNumber value={totals.fiberG} suffix="g" />
            </div>
          </div>
          <div>
            <div className="text-[#71717A] dark:text-zinc-400">Water</div>
            <div className="font-mono font-semibold text-[#269BCB] dark:text-sky-400 text-sm mt-0.5">
              <AnimatedNumber value={totals.waterMl} suffix=" ml" />
            </div>
          </div>
        </div>
      </div>

      {/* Filter Input */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-[#71717A] dark:text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Filter entries on this date..."
          className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-xs text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/20 transition-all"
        />
      </div>

      {/* Meal-Grouped Logs */}
      {filteredEntries.length === 0 ? (
        <div className="saas-card saas-card-static rounded-2xl p-12 text-center space-y-1.5">
          <div className="text-sm font-semibold text-[#18181B] dark:text-white">
            No food entries recorded
          </div>
          <p className="text-xs text-[#71717A] dark:text-zinc-400">
            Nothing matched for {formatDateLabel(selectedDate)}.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {MEAL_ORDER.map((meal, groupIdx) => {
            const mealItems = filteredEntries.filter((e) => e.mealType === meal);
            if (mealItems.length === 0) return null;
            const mealKcal = Math.round(mealItems.reduce((s, i) => s + i.calories, 0));

            return (
              <motion.div
                key={`${selectedDate}-${meal}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, delay: groupIdx * 0.05 }}
                className="saas-card saas-card-static rounded-2xl overflow-hidden"
              >
                <div className="px-4 py-2.5 bg-[#FAFAF9] dark:bg-white/[0.03] border-b border-[#E4E4E7] dark:border-white/[0.07] flex items-center justify-between">
                  <span className="font-display font-semibold text-sm text-[#18181B] dark:text-white">
                    {meal}
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#2E5813] dark:text-[#D8F3B0] tabular-nums">
                    {mealKcal} kcal
                  </span>
                </div>

                <div className="divide-y divide-[#E4E4E7]/70 dark:divide-white/[0.06]">
                  {mealItems.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#18181B] dark:text-zinc-100">
                          {entry.foodName}
                        </div>
                        <div className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5 tabular-nums">
                          {entry.grams}g · {entry.source}
                          {entry.allergenStatus === 'unverified' && (
                            <span className="text-[#B87518] dark:text-amber-400">
                              {' '}· Allergen safety unverified
                            </span>
                          )}
                          {entry.allergenStatus === 'warning' && (
                            <span className="text-red-600 dark:text-red-400 font-medium">
                              {' '}· Allergen warning
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-5">
                        <div className="font-mono text-xs text-[#52525B] dark:text-zinc-400 tabular-nums text-right">
                          <div className="font-semibold text-[#18181B] dark:text-white">
                            {entry.calories} kcal
                          </div>
                          <div className="text-[11px] text-[#71717A] dark:text-zinc-400">
                            {entry.proteinG}g P · {entry.carbsG}g C · {entry.fatG}g F
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {selectedDate !== todayDate && (
                            <button
                              type="button"
                              onClick={() => handleDuplicate(entry)}
                              title="Log again for today"
                              className="btn-huly-glass px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Today</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPendingDelete(entry)}
                            className="p-1.5 rounded-lg text-[#71717A] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                            aria-label={`Delete ${entry.foodName}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete logged entry?"
        description={
          pendingDelete
            ? `Remove "${pendingDelete.foodName}" (${pendingDelete.calories} kcal) from ${formatDateLabel(selectedDate)}?`
            : ''
        }
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteEntry(pendingDelete.id);
            toast({
              title: 'Entry deleted',
              description: `${pendingDelete.foodName} was removed from your history.`,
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
