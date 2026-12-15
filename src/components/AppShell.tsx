import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  ArrowLeftRight,
  Calculator,
  Camera,
  ChevronsUpDown,
  ClipboardList,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  X,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { AppView, FoodItem, UserProfile } from '../types/nutrition';
import { BrandLogo } from './BrandLogo';
import { AnimatedNumber, AnimatedProgressBar } from './motion/AnimatedPrimitives';
import { CinematicBackdrop } from './motion/CinematicBackdrop';
import { CommandPalette } from './ui/CommandPalette';
import { ConfirmModal } from './ui/ConfirmModal';

interface AppShellProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  profile: UserProfile;
  consumedCalories: number;
  targetCalories: number;
  remainingCalories: number;
  foodPool: FoodItem[];
  onQuickLogFood: (food: FoodItem) => void;
  onOpenWeeklyReport: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

interface NavItem {
  view: AppView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  section: 'Track' | 'Intelligence' | 'Account';
}

const NAV_ITEMS: NavItem[] = [
  { view: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard, section: 'Track' },
  { view: 'scanner', label: 'AI Food Scanner', shortLabel: 'Scan', icon: Camera, section: 'Track' },
  { view: 'calculator', label: 'Nutrition Calculator', shortLabel: 'Lookup', icon: Calculator, section: 'Track' },
  { view: 'history', label: 'Daily Food History', shortLabel: 'History', icon: ClipboardList, section: 'Track' },
  { view: 'recommendations', label: 'Recommendations', shortLabel: 'For You', icon: Compass, section: 'Intelligence' },
  { view: 'allergies', label: 'Allergy Guardrails', shortLabel: 'Allergies', icon: ShieldAlert, section: 'Intelligence' },
  { view: 'deficiencies', label: 'Intake Gap Analysis', shortLabel: 'Gaps', icon: Activity, section: 'Intelligence' },
  { view: 'replacements', label: 'Smart Replacements', shortLabel: 'Swaps', icon: ArrowLeftRight, section: 'Intelligence' },
  { view: 'chatbot', label: 'AI Nutrition Coach', shortLabel: 'Coach', icon: MessageSquareText, section: 'Intelligence' },
  { view: 'settings', label: 'Profile & Settings', shortLabel: 'Settings', icon: Settings, section: 'Account' },
];

const VIEW_TITLES: Record<AppView, string> = {
  landing: 'Welcome',
  login: 'Sign In',
  register: 'Create Account',
  'profile-setup': 'Profile Setup',
  dashboard: 'Nutrition Dashboard',
  scanner: 'AI Food & Label Scanner',
  calculator: 'Nutrition Calculator',
  recommendations: 'Personalized Recommendations',
  allergies: 'Allergy Guardrails',
  deficiencies: 'Intake Gap Analysis',
  replacements: 'Smart Food Replacements',
  chatbot: 'AI Nutrition Coach',
  history: 'Daily Food History',
  settings: 'Profile & Settings',
};

const MOBILE_BOTTOM_VIEWS: AppView[] = ['dashboard', 'calculator', 'scanner', 'recommendations', 'chatbot'];

export function AppShell({
  activeView,
  onNavigate,
  profile,
  consumedCalories,
  targetCalories,
  remainingCalories,
  foodPool,
  onQuickLogFood,
  onOpenWeeklyReport,
  onSignOut,
  children,
}: AppShellProps) {
  const { theme, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [profileMenuOpen]);

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setDrawerOpen(false);
    setProfileMenuOpen(false);
  };

  const initials = profile.name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const dailyPct = Math.min(100, Math.round((consumedCalories / Math.max(1, targetCalories)) * 100));

  const renderSidebarLinks = (layoutPrefix: string) => {
    const sections: Array<NavItem['section']> = ['Track', 'Intelligence', 'Account'];
    return (
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Navigation">
        {sections.map((section) => {
          const items = NAV_ITEMS.filter((i) => i.section === section);
          return (
            <div key={section}>
              <div className="px-3 mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-500">
                {section}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeView === item.view;
                  return (
                    <button
                      key={item.view}
                      type="button"
                      onClick={() => handleSelect(item.view)}
                      className={`group relative w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13.5px] font-medium transition-colors duration-200 whitespace-nowrap ${
                        isActive
                          ? 'text-[#1D3E0C] dark:text-[#D8F3B0]'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={`${layoutPrefix}-active-pill`}
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute inset-0 rounded-xl bg-[#B5E48C]/15 dark:bg-gradient-to-r dark:from-[#B5E48C]/20 dark:via-[#D8F3B0]/15 dark:to-[#A3D977]/15 border border-[#B5E48C]/35 dark:border-[#B5E48C]/30 shadow-[0_0_20px_-6px_rgba(181,228,140,0.4)]"
                        />
                      )}
                      {isActive && (
                        <motion.span
                          layoutId={`${layoutPrefix}-active-bar`}
                          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-gradient-to-b from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_10px_rgba(181,228,140,0.85)]"
                        />
                      )}
                      {!isActive && (
                        <span className="absolute inset-0 rounded-xl bg-zinc-900/[0.04] dark:bg-white/[0.04] opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
                      )}
                      <Icon
                        className={`relative z-10 w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 ${
                          isActive
                            ? 'text-[#2E5813] dark:text-[#B5E48C] drop-shadow-[0_0_6px_rgba(181,228,140,0.65)]'
                            : 'text-zinc-500 dark:text-zinc-500 group-hover:text-[#2E5813] dark:group-hover:text-[#D8F3B0]'
                        }`}
                      />
                      <span className="relative z-10 truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    );
  };

  return (
    <div className="relative min-h-screen bg-[#FAF9F6] dark:bg-[#09090C] text-zinc-900 dark:text-zinc-100 flex">
      {/* Dynamic Ambient Background Lighting */}
      <CinematicBackdrop variant="dashboard" />

      {/* Desktop Fixed Glass Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[264px] lg:fixed lg:inset-y-0 bg-white/85 dark:bg-[#0E0C10]/80 backdrop-blur-2xl border-r border-zinc-200/80 dark:border-white/[0.08] z-30">
        {/* Brand Header */}
        <div className="h-16 px-5 flex items-center border-b border-zinc-200/80 dark:border-white/[0.07] shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B5E48C]/50 hover:opacity-90 active:scale-[0.98] transition-all"
            aria-label="Go to Dashboard"
          >
            <BrandLogo size="md" />
          </button>
        </div>

        {/* Sidebar Quick Jump Button */}
        <div className="px-3 pt-3">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="btn-huly-glass w-full px-3 py-2 rounded-xl text-xs text-zinc-600 dark:text-zinc-400 flex items-center justify-between"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="w-3.5 h-3.5 text-[#2E5813] dark:text-[#B5E48C]" />
              <span>Quick jump or log...</span>
            </span>
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-white/[0.07] text-zinc-600 dark:text-zinc-400">
              ⌘K
            </span>
          </button>
        </div>

        {renderSidebarLinks('desktop-nav')}

        {/* Daily Budget Mini-Summary & Profile Dropdown */}
        <div className="p-3 border-t border-zinc-200/80 dark:border-white/[0.07] space-y-2.5">
          <div className="px-3 py-2.5 rounded-xl bg-zinc-50/90 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07]">
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mb-1.5 tabular-nums">
              <span>Daily energy</span>
              <span className="font-mono font-medium text-zinc-900 dark:text-zinc-200">
                <AnimatedNumber value={consumedCalories} /> / {targetCalories}
              </span>
            </div>
            <AnimatedProgressBar
              percentage={dailyPct}
              heightClass="h-1.5"
              barClassName="bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_10px_rgba(181,228,140,0.6)]"
            />
          </div>

          <div className="relative" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-zinc-100/80 dark:hover:bg-white/[0.05] transition-colors flex items-center justify-between gap-2.5 text-left"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#D8F3B0]/25 via-[#B5E48C]/25 to-[#A3D977]/25 border border-[#B5E48C]/40 text-[#14200D] dark:text-[#D8F3B0] font-display font-bold text-xs flex items-center justify-center shrink-0">
                  {initials || 'NA'}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {profile.name}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    {profile.dietaryPreference} · {profile.fitnessGoal}
                  </div>
                </div>
              </div>
              <ChevronsUpDown className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
            </button>

            <AnimatePresence>
              {profileMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute bottom-full left-0 right-0 mb-2 rounded-xl bg-white/95 dark:bg-[#141114]/95 backdrop-blur-xl border border-zinc-200 dark:border-white/[0.1] shadow-2xl p-1.5 z-40"
                >
                  <button
                    type="button"
                    onClick={() => handleSelect('settings')}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-[#B5E48C]/15 flex items-center gap-2 transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
                    <span>Profile &amp; Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleTheme();
                      setProfileMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-[#B5E48C]/15 flex items-center gap-2 transition-colors"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5 text-[#B5E48C]" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-[#2E5813]" />
                    )}
                    <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                  </button>
                  <div className="my-1 border-t border-zinc-200 dark:border-white/[0.08]" />
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setConfirmSignOut(true);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-2 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </aside>

      {/* Mobile Slide-Over Glass Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-black/65 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="relative w-72 max-w-[85vw] bg-white/95 dark:bg-[#0B0D16]/95 backdrop-blur-2xl h-full flex flex-col shadow-2xl z-10 border-r border-zinc-200 dark:border-white/[0.08]"
            >
              <div className="h-14 px-4 flex items-center justify-between border-b border-zinc-200 dark:border-white/[0.07]">
                <button
                  type="button"
                  onClick={() => handleSelect('dashboard')}
                  className="flex items-center rounded-xl focus:outline-none hover:opacity-90 transition-opacity"
                  aria-label="Go to Dashboard"
                >
                  <BrandLogo size="sm" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/[0.06]"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderSidebarLinks('mobile-drawer')}
              <div className="p-4 border-t border-zinc-200 dark:border-white/[0.07] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="btn-huly-glass px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-3.5 h-3.5 text-[#B5E48C]" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-[#2E5813]" />
                  )}
                  <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    setConfirmSignOut(true);
                  }}
                  className="px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-xl transition-colors whitespace-nowrap"
                >
                  Sign Out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 lg:pl-[264px] flex flex-col min-w-0">
        {/* Top Glass Navigation Bar */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white/80 dark:bg-[#09080E]/75 backdrop-blur-xl border-b border-zinc-200/80 dark:border-white/[0.08] px-4 lg:px-8 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Left: Hamburger Menu (mobile/tablet) or Remaining Budget (desktop) */}
          <div className="flex items-center justify-self-start min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-xl text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06] transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden lg:flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-[#B5E48C] shadow-[0_0_8px_rgba(181,228,140,0.9)]" />
              <span>Remaining</span>
              <span aria-hidden="true">·</span>
              <AnimatedNumber
                value={remainingCalories}
                suffix=" kcal"
                className="font-mono font-semibold text-zinc-900 dark:text-white"
              />
            </div>
          </div>

          {/* Center: Page Title */}
          <h1 className="justify-self-center font-display font-semibold text-zinc-900 dark:text-white text-[15px] sm:text-base tracking-tight truncate max-w-full px-1">
            {VIEW_TITLES[activeView]}
          </h1>

          {/* Right: Theme Toggle & Search */}
          <div className="flex items-center justify-self-end gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              className="btn-huly-glass hidden sm:flex p-2 rounded-xl"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-[#B5E48C]" />
              ) : (
                <Moon className="w-4 h-4 text-[#2E5813]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="btn-huly-glass p-2 rounded-xl"
              aria-label="Quick search"
              title="Quick search (⌘K)"
            >
              <Search className="w-4 h-4 text-zinc-700 dark:text-zinc-200" />
            </button>
          </div>
        </header>

        {/* Animated Cinematic Page Viewport (Fade + Upward Glide + Subtle Blur-to-Clear) */}
        <main className="flex-1 p-3.5 sm:p-5 lg:p-6 pb-20 lg:pb-10 max-w-[1320px] w-full mx-auto">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 12, filter: 'blur(5px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile Glass Bottom Navigation Bar (Preserving Exact 5-Item Centered Scan Order) */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 h-[62px] bg-white/90 dark:bg-[#0B0D16]/90 backdrop-blur-2xl border-t border-zinc-200/80 dark:border-white/[0.08] shadow-[0_-6px_28px_-8px_rgba(0,0,0,0.28)] z-30 grid grid-cols-5 items-center px-1.5"
        aria-label="Mobile Navigation"
      >
        {MOBILE_BOTTOM_VIEWS.map((view) => {
          const item = NAV_ITEMS.find((n) => n.view === view)!;
          const Icon = item.icon;
          const isActive = activeView === view;
          const isCenterScan = view === 'scanner';

          if (isCenterScan) {
            return (
              <div key={view} className="flex items-center justify-center">
                <button
                  type="button"
                  onClick={() => handleSelect(view)}
                  aria-label="Scan Meal"
                  className={`btn-scan-dock w-[72px] h-11 min-h-[44px] rounded-full flex items-center justify-center gap-1.5 text-[12px] font-bold ${
                    isActive
                      ? 'ring-2 ring-[#D8F3B0] ring-offset-2 ring-offset-white dark:ring-offset-[#0B0D16]'
                      : ''
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0 text-[#14200D]" />
                  <span className="whitespace-nowrap leading-none text-[#14200D]">{item.shortLabel}</span>
                </button>
              </div>
            );
          }

          return (
            <button
              key={view}
              type="button"
              onClick={() => handleSelect(view)}
              className={`relative w-full flex flex-col items-center justify-center h-11 min-h-[44px] rounded-xl text-[11px] font-medium transition-colors ${
                isActive
                  ? 'text-[#2E5813] dark:text-[#B5E48C] font-semibold'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-bottom-glow"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="absolute -top-1 w-6 h-0.5 rounded-full bg-gradient-to-r from-[#D8F3B0] to-[#7CCB4B] shadow-[0_0_8px_rgba(181,228,140,0.9)]"
                />
              )}
              <Icon className="w-[18px] h-[18px] mb-0.5 shrink-0" />
              <span className="whitespace-nowrap truncate max-w-full px-0.5">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Command Palette & Sign Out Modal */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={handleSelect}
        foodPool={foodPool}
        onQuickLogFood={onQuickLogFood}
        onOpenWeeklyReport={onOpenWeeklyReport}
      />

      <ConfirmModal
        open={confirmSignOut}
        title="Sign out of NutriFact Analyzer?"
        description="Your profile, daily food logs, allergies, and settings remain safely saved on this device when you sign back in."
        confirmLabel="Sign Out"
        tone="danger"
        onConfirm={() => {
          setConfirmSignOut(false);
          onSignOut();
        }}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  );
}
