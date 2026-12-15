import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowLeftRight,
  Calculator,
  Camera,
  ClipboardList,
  Compass,
  FileText,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { AppView, FoodItem } from '../../types/nutrition';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  foodPool: FoodItem[];
  onQuickLogFood: (food: FoodItem) => void;
  onOpenWeeklyReport: () => void;
}

const VIEW_COMMANDS: Array<{
  view: AppView;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { view: 'dashboard', label: 'Nutrition Dashboard', hint: 'Macros, charts & hydration', icon: LayoutDashboard },
  { view: 'scanner', label: 'AI Food & Label Scanner', hint: 'Scan plate photos or labels', icon: Camera },
  { view: 'calculator', label: 'Nutrition Calculator', hint: 'USDA search & UPC barcode lookup', icon: Calculator },
  { view: 'recommendations', label: 'Personalized Recommendations', hint: 'Foods matched to remaining macros', icon: Compass },
  { view: 'allergies', label: 'Allergy Management', hint: 'Guardrails & derivative analyzer', icon: ShieldAlert },
  { view: 'deficiencies', label: 'Intake Gap Analysis', hint: '8-nutrient RDA tracker', icon: Activity },
  { view: 'replacements', label: 'Smart Food Replacements', hint: 'Side-by-side macro swaps', icon: ArrowLeftRight },
  { view: 'chatbot', label: 'AI Nutrition Coach', hint: 'Context-aware multi-turn chat', icon: MessageSquareText },
  { view: 'history', label: 'Daily Food History', hint: 'Browse & re-log past days', icon: ClipboardList },
  { view: 'settings', label: 'Profile & Settings', hint: 'Goals, appearance & export', icon: Settings },
];

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  foodPool,
  onQuickLogFood,
  onOpenWeeklyReport,
}: CommandPaletteProps) {
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) {
          onClose();
        }
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredViews = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return VIEW_COMMANDS;
    return VIEW_COMMANDS.filter(
      (v) => v.label.toLowerCase().includes(q) || v.hint.toLowerCase().includes(q)
    );
  }, [query]);

  const filteredFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return foodPool.slice(0, 4);
    return foodPool
      .filter((f) => f.name.toLowerCase().includes(q) || f.category.toLowerCase().includes(q))
      .slice(0, 5);
  }, [query, foodPool]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label="Quick navigation and food search"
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
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-xl my-auto rounded-2xl bg-white dark:bg-[#121014]/95 backdrop-blur-xl border border-[#E4E4E7] dark:border-white/[0.1] shadow-[0_24px_72px_-16px_rgba(181,228,140,0.25)] overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-[#E4E4E7] dark:border-white/[0.08] flex items-center gap-3">
              <Search className="w-4 h-4 text-[#2E5813] dark:text-[#B5E48C] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a workspace page or quick-log a food..."
                className="flex-1 bg-transparent text-sm text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] dark:placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-[#71717A] hover:text-[#18181B] dark:hover:text-zinc-100 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06] transition-colors"
                aria-label="Close quick search"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[62vh] overflow-y-auto p-2 space-y-3">
              {filteredViews.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 text-[11px] font-medium text-[#71717A] dark:text-zinc-500">
                    Workspace Pages
                  </div>
                  <div className="space-y-0.5">
                    {filteredViews.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.view}
                          type="button"
                          onClick={() => {
                            onNavigate(item.view);
                            onClose();
                          }}
                          className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[#B5E48C]/15 dark:hover:bg-white/[0.06] transition-colors group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon className="w-4 h-4 text-[#71717A] dark:text-zinc-400 group-hover:text-[#2E5813] dark:group-hover:text-[#B5E48C] transition-colors shrink-0" />
                            <span className="text-sm font-medium text-[#27272A] dark:text-zinc-100 truncate">
                              {item.label}
                            </span>
                          </div>
                          <span className="text-xs text-[#71717A] dark:text-zinc-500 truncate hidden sm:inline">
                            {item.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {filteredFoods.length > 0 && (
                <div>
                  <div className="px-3 py-1.5 text-[11px] font-medium text-[#71717A] dark:text-zinc-500">
                    Quick-Log Foods (1 default serving to today)
                  </div>
                  <div className="space-y-0.5">
                    {filteredFoods.map((food) => {
                      const serving = food.servings[0] || { label: '100g', grams: 100 };
                      const kcal = Math.round((food.nutrientsPer100g.calories * serving.grams) / 100);
                      return (
                        <button
                          key={food.id}
                          type="button"
                          onClick={() => {
                            onQuickLogFood(food);
                            onClose();
                          }}
                          className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[#B5E48C]/15 dark:hover:bg-[#B5E48C]/10 transition-colors group"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#27272A] dark:text-zinc-100 truncate">
                              {food.name}
                            </div>
                            <div className="text-xs text-[#52525B] dark:text-zinc-400">
                              {serving.label} · <span className="font-mono tabular-nums">{kcal} kcal</span>
                            </div>
                          </div>
                          <span className="text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] inline-flex items-center gap-1 shrink-0">
                            <Plus className="w-3.5 h-3.5" />
                            Log
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-1 border-t border-[#E4E4E7] dark:border-white/[0.08] space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWeeklyReport();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[#B5E48C]/15 dark:hover:bg-[#B5E48C]/10 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-[#2E5813] dark:text-[#B5E48C]" />
                    <span className="text-sm font-medium text-[#27272A] dark:text-zinc-100">
                      Export Weekly Clinical Report (PDF)
                    </span>
                  </div>
                  <span className="text-xs text-[#71717A] dark:text-zinc-500">Doctor / Dietitian</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    toggleTheme();
                    onClose();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4 text-[#B5E48C]" />
                    ) : (
                      <Moon className="w-4 h-4 text-[#2E5813]" />
                    )}
                    <span className="text-sm font-medium text-[#27272A] dark:text-zinc-100">
                      Switch to {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                    </span>
                  </div>
                  <span className="text-xs text-[#71717A] dark:text-zinc-500">Appearance</span>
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
