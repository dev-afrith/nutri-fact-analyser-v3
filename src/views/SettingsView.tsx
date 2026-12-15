import React, { useState } from 'react';
import {
  Download,
  FileText,
  KeyRound,
  LogOut,
  Moon,
  Save,
  Sun,
  UserCheck,
  Zap,
} from 'lucide-react';
import { AnimatedNumber } from '../components/motion/AnimatedPrimitives';
import { useTheme } from '../context/ThemeContext';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { useToast } from '../components/ui/ToastProvider';
import { calculateNutritionTargets } from '../services/nutritionEngine';
import { getSecondaryGeminiKey, setSecondaryGeminiKey } from '../services/storageService';
import {
  ActivityLevel,
  DietaryPreference,
  FitnessGoal,
  Gender,
  LoggedFoodEntry,
  UserProfile,
} from '../types/nutrition';

interface SettingsViewProps {
  email: string;
  profile: UserProfile;
  allLogs: LoggedFoodEntry[];
  onSaveProfile: (profile: UserProfile) => void;
  onLoadDemo: () => void;
  onOpenWeeklyReport: () => void;
  onSignOut: () => void;
}

export function SettingsView({
  email,
  profile,
  allLogs,
  onSaveProfile,
  onLoadDemo,
  onOpenWeeklyReport,
  onSignOut,
}: SettingsViewProps) {
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [formError, setFormError] = useState('');
  const [confirmAction, setConfirmAction] = useState<'demo' | 'signout' | null>(null);

  const liveTargets = calculateNutritionTargets(draft);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!draft.name.trim()) {
      setFormError('Full name is required.');
      return;
    }
    if (draft.age < 13 || draft.age > 110 || draft.heightCm < 100 || draft.weightKg < 30) {
      setFormError('Please enter valid age, height (cm), and weight (kg) measurements.');
      return;
    }
    onSaveProfile(draft);
    toast({
      title: 'Profile & targets updated',
      description: `Daily target is now ${liveTargets.calories} kcal (${liveTargets.proteinG}g protein).`,
      variant: 'success',
    });
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      email,
      profile: draft,
      targets: liveTargets,
      logs: allLogs,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nutrition-fact-analyzer-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      title: 'Export downloaded',
      description: 'Saved your profile, targets, and complete food history as JSON.',
      variant: 'info',
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Profile & Metabolic Targets Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 saas-card saas-card-static rounded-2xl p-4 sm:p-5 space-y-4"
        >
          <div>
            <h2 className="font-display font-bold text-lg text-[#18181B] dark:text-white">
              Personal Profile &amp; Metabolic Targets
            </h2>
            <p className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5">
              Signed in as {email} · Changes automatically recalculate BMI, BMR/TDEE, and RDA targets.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm text-[#18181B] dark:text-zinc-100 focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Age (years)
              </label>
              <input
                type="number"
                min={13}
                max={110}
                value={draft.age}
                onChange={(e) => setDraft({ ...draft, age: Number(e.target.value) || 0 })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm font-mono tabular-nums text-[#18181B] dark:text-white focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Gender
              </label>
              <select
                value={draft.gender}
                onChange={(e) => setDraft({ ...draft, gender: e.target.value as Gender })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] text-sm bg-white dark:bg-[#0E0C10] text-[#18181B] dark:text-zinc-100 focus:outline-none focus:border-[#B5E48C]"
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Height (cm)
              </label>
              <input
                type="number"
                min={100}
                max={240}
                value={draft.heightCm}
                onChange={(e) => setDraft({ ...draft, heightCm: Number(e.target.value) || 0 })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm font-mono tabular-nums text-[#18181B] dark:text-white focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Weight (kg)
              </label>
              <input
                type="number"
                min={30}
                max={250}
                value={draft.weightKg}
                onChange={(e) => setDraft({ ...draft, weightKg: Number(e.target.value) || 0 })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm font-mono tabular-nums text-[#18181B] dark:text-white focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Activity Level
              </label>
              <select
                value={draft.activityLevel}
                onChange={(e) =>
                  setDraft({ ...draft, activityLevel: e.target.value as ActivityLevel })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] text-sm bg-white dark:bg-[#0E0C10] text-[#18181B] dark:text-zinc-100 focus:outline-none focus:border-[#B5E48C]"
              >
                <option value="sedentary">Sedentary</option>
                <option value="lightly_active">Lightly Active</option>
                <option value="moderately_active">Moderately Active</option>
                <option value="very_active">Very Active</option>
                <option value="extra_active">Extra Active</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Fitness Goal
              </label>
              <select
                value={draft.fitnessGoal}
                onChange={(e) => setDraft({ ...draft, fitnessGoal: e.target.value as FitnessGoal })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] text-sm bg-white dark:bg-[#0E0C10] text-[#18181B] dark:text-zinc-100 focus:outline-none focus:border-[#B5E48C]"
              >
                <option value="Weight Loss">Weight Loss</option>
                <option value="Muscle Gain">Muscle Gain</option>
                <option value="Weight Maintenance">Weight Maintenance</option>
                <option value="General Fitness">General Fitness</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Dietary Preference
              </label>
              <select
                value={draft.dietaryPreference}
                onChange={(e) =>
                  setDraft({ ...draft, dietaryPreference: e.target.value as DietaryPreference })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] text-sm bg-white dark:bg-[#0E0C10] text-[#18181B] dark:text-zinc-100 focus:outline-none focus:border-[#B5E48C]"
              >
                <option value="Vegetarian">Vegetarian</option>
                <option value="Vegan">Vegan</option>
                <option value="Eggetarian">Eggetarian</option>
                <option value="Non-Vegetarian">Non-Vegetarian</option>
              </select>
            </div>
          </div>

          {/* Live Calculated Targets Preview */}
          <div className="p-4 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
            <div>
              <div className="text-[#71717A] dark:text-zinc-400">BMI</div>
              <div className="font-mono font-bold text-[#18181B] dark:text-white mt-0.5">
                <AnimatedNumber value={liveTargets.bmi} decimals={1} /> ({liveTargets.bmiCategory})
              </div>
            </div>
            <div>
              <div className="text-[#71717A] dark:text-zinc-400">BMR / TDEE</div>
              <div className="font-mono font-bold text-[#18181B] dark:text-white mt-0.5">
                <AnimatedNumber value={liveTargets.bmr} /> / <AnimatedNumber value={liveTargets.tdee} />
              </div>
            </div>
            <div>
              <div className="text-[#71717A] dark:text-zinc-400">Daily Target</div>
              <div className="font-mono font-bold text-[#2E5813] dark:text-[#B5E48C] mt-0.5">
                <AnimatedNumber value={liveTargets.calories} suffix=" kcal" />
              </div>
            </div>
            <div>
              <div className="text-[#71717A] dark:text-zinc-400">P / C / F</div>
              <div className="font-mono font-bold text-[#18181B] dark:text-white mt-0.5">
                <AnimatedNumber value={liveTargets.proteinG} />/<AnimatedNumber value={liveTargets.carbsG} />/<AnimatedNumber value={liveTargets.fatG} />g
              </div>
            </div>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-800 dark:text-red-300">
              {formError}
            </div>
          )}

          <button
            type="submit"
            className="btn-huly-primary px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>Save Profile &amp; Recalculate</span>
          </button>
        </form>

        {/* Right Column: Appearance & Account */}
        <div className="lg:col-span-5 space-y-4">
          {/* Appearance Switcher */}
          <div className="saas-card saas-card-static rounded-2xl p-4 sm:p-5 space-y-3">
            <div>
              <h3 className="font-display font-bold text-base text-[#18181B] dark:text-white">
                Appearance
              </h3>
              <p className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5">
                Choose your preferred workspace theme.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                  theme === 'light'
                    ? 'bg-[#B5E48C]/20 border-[#B5E48C] text-[#14200D] shadow-[0_0_16px_-6px_rgba(181,228,140,0.45)]'
                    : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] text-[#27272A] dark:text-zinc-300 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Sun className="w-4 h-4 text-[#2E5813]" />
                <span>Light Mode</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                  theme === 'dark'
                    ? 'bg-[#B5E48C]/20 border-[#B5E48C]/70 text-[#14200D] dark:text-[#D8F3B0] shadow-[0_0_20px_-6px_rgba(181,228,140,0.45)]'
                    : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] text-[#27272A] dark:text-zinc-300 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06]'
                }`}
              >
                <Moon className="w-4 h-4 text-[#B5E48C]" />
                <span>Dark Mode</span>
              </button>
            </div>
          </div>

          {/* Account & Data Management */}
          <div className="saas-card saas-card-static rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div>
              <h3 className="font-display font-bold text-base text-[#18181B] dark:text-white">
                Account &amp; Local Data
              </h3>
              <p className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5">
                All logs, profiles, allergies, and cached USDA records persist in browser storage.
              </p>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onOpenWeeklyReport}
                className="btn-huly-primary w-full px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
              >
                <FileText className="w-4 h-4" />
                <span>Export Weekly Clinical Report (PDF)</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="btn-huly-glass w-full px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 text-[#2E5813] dark:text-[#B5E48C]" />
                <span>Export Nutrition History (JSON)</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('demo')}
                className="btn-huly-glass w-full px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 border-[#B5E48C]/30 text-[#2E5813] dark:text-[#B5E48C]"
              >
                <UserCheck className="w-4 h-4 text-[#2E5813] dark:text-[#B5E48C]" />
                <span>Reset / Load Demo Profile</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('signout')}
                className="w-full px-4 py-2.5 rounded-xl border border-red-200 dark:border-red-500/30 hover:bg-red-50 dark:hover:bg-red-500/10 text-red-700 dark:text-red-400 text-xs font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmAction === 'demo'}
        title="Load Demo Profile?"
        description="This switches to the pre-populated Aarav Sharma demo account with 7 days of regional meal history."
        confirmLabel="Load Demo Profile"
        onConfirm={() => {
          setConfirmAction(null);
          onLoadDemo();
        }}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmModal
        open={confirmAction === 'signout'}
        title="Sign out of Nutrition Analyzer?"
        description="Your local profile and daily food logs will remain saved in this browser."
        confirmLabel="Sign Out"
        tone="danger"
        onConfirm={() => {
          setConfirmAction(null);
          onSignOut();
        }}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
