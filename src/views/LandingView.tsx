import { motion } from 'motion/react';
import { Activity, ArrowRight, Camera, Flame, Moon, PieChart, Sparkles, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { AppView } from '../types/nutrition';
import { BrandLogo } from '../components/BrandLogo';
import { CinematicBackdrop } from '../components/motion/CinematicBackdrop';

interface LandingViewProps {
  onNavigate: (view: AppView) => void;
  onLoadDemo: () => void;
}

export function LandingView({ onNavigate, onLoadDemo }: LandingViewProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#0C0A0E] text-zinc-900 dark:text-zinc-100 flex flex-col selection:bg-orange-400/25 selection:text-orange-950 dark:selection:text-white">
      {/* Apple-Style Frosted Top Bar */}
      <header className="sticky top-0 z-30 bg-white/70 dark:bg-[#0C0A0E]/70 backdrop-blur-2xl border-b border-black/[0.04] dark:border-white/[0.08]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="flex items-center hover:opacity-90 transition-opacity"
            aria-label="NutriFact Analyzer Home"
          >
            <BrandLogo size="md" />
          </a>

          <div className="flex items-center gap-2.5 sm:gap-4">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="text-xs sm:text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition-colors px-2 py-1"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="btn-huly-glass p-2 rounded-xl"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-300" />
              ) : (
                <Moon className="w-4 h-4 text-orange-400" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="btn-huly-primary px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shadow-sm"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Main Minimal Apple Canvas */}
      <main id="top" className="flex-1 flex flex-col justify-center relative overflow-hidden py-12 sm:py-20 lg:py-24">
        <CinematicBackdrop variant="hero" />

        <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 w-full">
          {/* Minimal Apple Hero Headline */}
          <div className="max-w-3xl mx-auto text-center space-y-5">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 dark:bg-orange-400/10 border border-orange-400/20 text-orange-700 dark:text-amber-300 text-xs font-medium"
            >
              <Sparkles className="w-3.5 h-3.5 text-orange-500 dark:text-amber-300" />
              <span>Smart Nutrition &amp; Macro Intelligence</span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="font-display font-extrabold text-3xl sm:text-5xl lg:text-6xl text-zinc-950 dark:text-white tracking-tight leading-[1.08]"
            >
              Nutrition clarity,{' '}
              <span className="bg-gradient-to-r from-orange-500 via-amber-400 to-coral-accent dark:from-amber-300 dark:via-orange-300 dark:to-orange-400 bg-clip-text text-transparent">
                simplified.
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="text-base sm:text-lg text-zinc-600 dark:text-zinc-400 max-w-xl mx-auto leading-relaxed"
            >
              Instant camera meal recognition, USDA FoodData Central lookups, and personalized nutrition coaching in a calm, focused workspace.
            </motion.p>

            {/* Quick Action CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="pt-2 flex flex-wrap items-center justify-center gap-3.5"
            >
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="btn-huly-primary px-6 py-3.5 rounded-2xl text-sm font-semibold inline-flex items-center gap-2.5 shadow-md"
              >
                <Camera className="w-4 h-4" />
                <span>Scan Your Meal</span>
              </button>

              <button
                type="button"
                onClick={onLoadDemo}
                className="btn-huly-glass px-5 py-3.5 rounded-2xl text-sm font-semibold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-2"
              >
                <span>Explore Demo Profile</span>
                <ArrowRight className="w-4 h-4 text-orange-500 dark:text-amber-400" />
              </button>
            </motion.div>
          </div>

          {/* 3 Live Stat Preview Cards (Apple Frosted Glass) */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="mt-14 sm:mt-16 grid grid-cols-1 md:grid-cols-3 gap-5"
          >
            {/* Stat Card 1: Caloric Pacing */}
            <div className="ios-glass p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-2xl bg-orange-500/10 border border-orange-400/20 flex items-center justify-center mb-4">
                  <Flame className="w-5 h-5 text-orange-500 dark:text-amber-300" />
                </div>
                <div className="text-xs font-semibold text-orange-600 dark:text-amber-400 uppercase tracking-wider">
                  Caloric Pacing
                </div>
                <div className="text-2xl sm:text-3xl font-display font-bold text-zinc-900 dark:text-white mt-1 tabular-nums">
                  2,150 <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">kcal/day</span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
                  Calculated dynamically from Mifflin-St Jeor TDEE with real-time remaining budget updates.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-black/[0.04] dark:border-white/[0.06] flex items-center justify-between text-xs">
                <span className="text-zinc-500">Remaining Today</span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-white">650 kcal</span>
              </div>
            </div>

            {/* Stat Card 2: Macro Balance */}
            <div className="ios-glass p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-400/20 flex items-center justify-center mb-4">
                  <PieChart className="w-5 h-5 text-amber-500 dark:text-amber-300" />
                </div>
                <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                  Balanced Macros
                </div>
                <div className="text-2xl sm:text-3xl font-display font-bold text-zinc-900 dark:text-white mt-1 tabular-nums">
                  140g <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Protein</span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
                  Tailored protein, carb, and healthy fat splits aligned to muscle gain, loss, or endurance.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-black/[0.04] dark:border-white/[0.06] flex items-center justify-between text-xs">
                <span className="text-zinc-500">P / C / F Ratio</span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-white">30% · 45% · 25%</span>
              </div>
            </div>

            {/* Stat Card 3: Intake Gaps */}
            <div className="ios-glass p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-400/20 flex items-center justify-center mb-4">
                  <Activity className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
                </div>
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                  Intake Gap Analysis
                </div>
                <div className="text-2xl sm:text-3xl font-display font-bold text-zinc-900 dark:text-white mt-1 tabular-nums">
                  8 <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Nutrients</span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-2 leading-relaxed">
                  Monitors Iron, Calcium, B12, Vitamin D, Fiber, and more against age- and gender-specific RDA.
                </p>
              </div>
              <div className="mt-5 pt-4 border-t border-black/[0.04] dark:border-white/[0.06] flex items-center justify-between text-xs">
                <span className="text-zinc-500">Recommendations</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">Whole Food Swaps</span>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      {/* Minimal Apple Clean Footer */}
      <footer className="bg-white/60 dark:bg-[#0C0A0E]/60 border-t border-black/[0.04] dark:border-white/[0.06] py-6">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500 dark:text-zinc-400">
          <BrandLogo size="sm" />
          <div className="text-center sm:text-left text-[11px]">
            Personalized dietary intelligence and educational meal tracking.
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-huly-glass px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 text-[11px]"
          >
            {theme === 'dark' ? (
              <Sun className="w-3 h-3 text-amber-300" />
            ) : (
              <Moon className="w-3 h-3 text-orange-400" />
            )}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
