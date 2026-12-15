import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  ShieldAlert,
  Stethoscope,
  X,
} from 'lucide-react';
import { HulyDotsLoader } from '../motion/AnimatedPrimitives';
import { useToast } from './ToastProvider';
import {
  computeWeeklyReportStats,
  generateWeeklyNutritionPdf,
} from '../../services/pdfReportService';
import {
  FoodItem,
  LoggedFoodEntry,
  NutritionTargets,
  UserProfile,
} from '../../types/nutrition';

interface WeeklyReportModalProps {
  open: boolean;
  onClose: () => void;
  email: string;
  profile: UserProfile;
  targets: NutritionTargets;
  allLogs: LoggedFoodEntry[];
  waterLogs: Record<string, number>;
  foodPool: FoodItem[];
}

export function WeeklyReportModal({
  open,
  onClose,
  email,
  profile,
  targets,
  allLogs,
  waterLogs,
  foodPool,
}: WeeklyReportModalProps) {
  const { toast } = useToast();
  const [days, setDays] = useState<7 | 14>(7);
  const [includeMealLog, setIncludeMealLog] = useState(true);
  const [includeAllergenFlags, setIncludeAllergenFlags] = useState(true);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const preview = useMemo(
    () => computeWeeklyReportStats(profile, targets, allLogs, waterLogs, foodPool, days),
    [profile, targets, allLogs, waterLogs, foodPool, days]
  );

  const handleDownloadPdf = async () => {
    setGenerating(true);
    try {
      // Allow React to paint the generating indicator before synchronous PDF layout runs
      await new Promise((r) => setTimeout(r, 60));
      const fileName = generateWeeklyNutritionPdf({
        email,
        profile,
        targets,
        allLogs,
        waterLogs,
        foodPool,
        options: {
          days,
          includeMealLog,
          includeAllergenFlags,
          clinicalNotes,
        },
      });
      toast({
        title: 'Clinical PDF report downloaded',
        description: `Saved ${fileName} for your doctor or dietitian visit.`,
        variant: 'success',
      });
      onClose();
    } catch (err) {
      toast({
        title: 'Failed to generate PDF',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setGenerating(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="weekly-report-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#04050A]/75 backdrop-blur-md"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0D101B]/95 backdrop-blur-xl border border-[#E4E4E7] dark:border-white/[0.1] shadow-[0_24px_72px_-16px_rgba(181,228,140,0.3)] overflow-hidden my-auto"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-[#E4E4E7] dark:border-white/[0.08] flex items-center justify-between gap-4 bg-[#FAFAF9] dark:bg-white/[0.03]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#B5E48C]/15 border border-[#B5E48C]/35 flex items-center justify-center shrink-0">
                  <Stethoscope className="w-5 h-5 text-[#2E5813] dark:text-[#B5E48C]" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="weekly-report-modal-title"
                    className="font-display font-bold text-base sm:text-lg text-[#18181B] dark:text-white truncate"
                  >
                    Weekly Clinical Nutrition Report (PDF)
                  </h2>
                  <p className="text-xs text-[#71717A] dark:text-zinc-400 truncate">
                    Formatted for doctor &amp; registered dietitian consultations · {preview.dateRangeLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl text-[#71717A] hover:text-[#18181B] dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-white/[0.06] transition-colors shrink-0"
                aria-label="Close report export modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Timeframe Switcher */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#27272A] dark:text-zinc-200">
                    Reporting Window
                  </div>
                  <div className="text-xs text-[#71717A] dark:text-zinc-400 tabular-nums">
                    {preview.activeDays} of {preview.totalDays} active days · {preview.totalEntries} logged entries
                  </div>
                </div>
                <div className="inline-flex p-1 bg-[#FAFAF9] dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.08] rounded-xl self-start">
                  {([7, 14] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={`relative px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        days === d
                          ? 'text-[#14200D]'
                          : 'text-[#52525B] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                      }`}
                    >
                      {days === d && (
                        <motion.div
                          layoutId="weeklyReportDaysPill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_16px_-4px_rgba(181,228,140,0.6)]"
                        />
                      )}
                      <span className="relative">Last {d} Days</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Summary Preview Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
                <div className="p-3.5 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08]">
                  <div className="text-[11px] text-[#71717A] dark:text-zinc-400">Avg Calories</div>
                  <div className="font-mono font-bold text-base text-[#18181B] dark:text-white mt-0.5">
                    {preview.avgTotals.calories.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-zinc-500 font-mono">
                    / {targets.calories.toLocaleString()} kcal
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08]">
                  <div className="text-[11px] text-[#71717A] dark:text-zinc-400">Avg Protein</div>
                  <div className="font-mono font-bold text-base text-[#16A36A] dark:text-emerald-400 mt-0.5">
                    {preview.avgTotals.proteinG}g
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-zinc-500 font-mono">
                    / {targets.proteinG}g goal
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08]">
                  <div className="text-[11px] text-[#71717A] dark:text-zinc-400">Avg Hydration</div>
                  <div className="font-mono font-bold text-base text-[#269BCB] dark:text-sky-400 mt-0.5">
                    {preview.avgTotals.waterMl.toLocaleString()} ml
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-zinc-500 font-mono">
                    / {targets.waterMl.toLocaleString()} ml
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08]">
                  <div className="text-[11px] text-[#71717A] dark:text-zinc-400">RDA Intake Gaps</div>
                  <div
                    className={`font-mono font-bold text-base mt-0.5 ${
                      preview.gapCount > 0 ? 'text-amber-500 dark:text-amber-400' : 'text-[#16A36A] dark:text-emerald-400'
                    }`}
                  >
                    {preview.gapCount} of 8
                  </div>
                  <div className="text-[11px] text-[#71717A] dark:text-zinc-500">below 70% RDA</div>
                </div>
              </div>

              {/* Included Sections Checklist */}
              <div className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] p-4 space-y-2.5 bg-white dark:bg-white/[0.02]">
                <div className="text-xs font-semibold text-[#18181B] dark:text-zinc-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#2E5813] dark:text-[#B5E48C]" />
                  <span>Included in Your Clinical PDF</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#52525B] dark:text-zinc-400">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>BMI, BMR/TDEE &amp; Active Allergies</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Day-by-Day Calorie, Macro &amp; Water Table</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>8-Nutrient Weekly Average RDA Gaps</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span>Meal Distribution &amp; Top Logged Foods</span>
                  </div>
                </div>
              </div>

              {/* Customization Toggles */}
              <div className="space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeMealLog}
                    onChange={(e) => setIncludeMealLog(e.target.checked)}
                    className="mt-0.5 rounded border-[#E4E4E7] dark:border-zinc-700 accent-[#B5E48C]"
                  />
                  <span className="text-xs text-[#52525B] dark:text-zinc-300">
                    <strong className="font-semibold text-[#18181B] dark:text-white">
                      Include chronological food &amp; meal log
                    </strong>{' '}
                    — attaches every logged item with portion weight, calories, and P/C/F breakdown.
                  </span>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeAllergenFlags}
                    onChange={(e) => setIncludeAllergenFlags(e.target.checked)}
                    className="mt-0.5 rounded border-[#E4E4E7] dark:border-zinc-700 accent-[#B5E48C]"
                  />
                  <span className="text-xs text-[#52525B] dark:text-zinc-300">
                    <strong className="font-semibold text-[#18181B] dark:text-white">
                      Include allergen &amp; verification audit flags
                    </strong>{' '}
                    — highlights allergy warnings and visual-only unverified items for clinician review.
                  </span>
                </label>
              </div>

              {/* Optional Visit Notes */}
              <div>
                <label
                  htmlFor="clinical-visit-notes"
                  className="block text-xs font-semibold text-[#27272A] dark:text-zinc-300 mb-1.5"
                >
                  Notes or Questions for Your Doctor / Dietitian (Optional)
                </label>
                <textarea
                  id="clinical-visit-notes"
                  rows={2}
                  maxLength={400}
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  placeholder="e.g., Asking about plant-based iron absorption, afternoon energy dips, or workout protein timing..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-xs text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/20 resize-none"
                />
              </div>

              {(preview.warningCount > 0 || profile.allergies.length > 0) && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-200">
                  {preview.warningCount > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  <span>
                    {profile.allergies.length > 0 && (
                      <>
                        Active profile allergies (<strong>{profile.allergies.join(', ')}</strong>) will be highlighted on page 1.{' '}
                      </>
                    )}
                    {preview.warningCount > 0 && (
                      <>
                        {preview.warningCount} logged {preview.warningCount === 1 ? 'item' : 'items'} triggered an allergen warning during this period.
                      </>
                    )}
                  </span>
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 border-t border-[#E4E4E7] dark:border-white/[0.08] bg-[#FAFAF9] dark:bg-white/[0.03] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <span className="text-[11px] text-[#71717A] dark:text-zinc-400 text-center sm:text-left">
                Generated locally in your browser · No data leaves your device
              </span>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-huly-glass px-4 py-2.5 rounded-xl text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={generating}
                  onClick={handleDownloadPdf}
                  className="btn-huly-primary px-5 py-2.5 rounded-xl disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  {generating ? (
                    <HulyDotsLoader size="sm" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{generating ? 'Generating PDF...' : 'Download PDF Report'}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
