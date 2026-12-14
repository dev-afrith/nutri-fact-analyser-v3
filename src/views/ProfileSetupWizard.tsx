import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Plus, UserCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { AnimatedNumber } from '../components/motion/AnimatedPrimitives';
import { CinematicBackdrop } from '../components/motion/CinematicBackdrop';
import { MAJOR_ALLERGENS } from '../data/curatedFoods';
import { calculateNutritionTargets } from '../services/nutritionEngine';
import { DEMO_PROFILE } from '../services/storageService';
import {
  ActivityLevel,
  DietaryPreference,
  FitnessGoal,
  Gender,
  UserProfile,
} from '../types/nutrition';

interface ProfileSetupWizardProps {
  initialProfile?: UserProfile | null;
  onComplete: (profile: UserProfile) => void;
  onLoadDemo: () => void;
}

const FOOD_PREFERENCE_OPTIONS = [
  'South Indian',
  'North Indian',
  'High Protein',
  'Millets & Whole Grains',
  'Leafy Greens',
  'Mediterranean',
  'Quick Meals',
  'Plant-Forward',
];

const ACTIVITY_OPTIONS: Array<{ value: ActivityLevel; label: string; desc: string }> = [
  { value: 'sedentary', label: 'Sedentary', desc: 'Desk work, little to no structured exercise' },
  { value: 'lightly_active', label: 'Lightly Active', desc: 'Light walks or exercise 1–3 days/week' },
  { value: 'moderately_active', label: 'Moderately Active', desc: 'Moderate training or sports 3–5 days/week' },
  { value: 'very_active', label: 'Very Active', desc: 'Intense workouts 6–7 days/week' },
  { value: 'extra_active', label: 'Extra Active', desc: 'Physical job plus daily athletic training' },
];

const FITNESS_GOALS: Array<{ value: FitnessGoal; desc: string }> = [
  { value: 'Weight Loss', desc: 'Calorie deficit with high protein retention' },
  { value: 'Muscle Gain', desc: 'Lean surplus calibrated for recovery' },
  { value: 'Weight Maintenance', desc: 'Balanced intake matched to TDEE' },
  { value: 'General Fitness', desc: 'Micronutrient density & steady energy' },
];

const DIETARY_PREFERENCES: DietaryPreference[] = [
  'Vegetarian',
  'Vegan',
  'Eggetarian',
  'Non-Vegetarian',
];

const STEPS = [
  { num: 1, title: 'Measurements' },
  { num: 2, title: 'Activity & Goal' },
  { num: 3, title: 'Diet & Allergies' },
  { num: 4, title: 'Targets Review' },
];

export function ProfileSetupWizard({
  initialProfile,
  onComplete,
  onLoadDemo,
}: ProfileSetupWizardProps) {
  const [step, setStep] = useState<number>(1);
  const [customAllergy, setCustomAllergy] = useState('');
  const [stepError, setStepError] = useState('');
  const [profile, setProfile] = useState<UserProfile>(
    initialProfile || {
      name: '',
      age: 28,
      gender: 'male',
      heightCm: 172,
      weightKg: 70,
      activityLevel: 'moderately_active',
      fitnessGoal: 'General Fitness',
      dietaryPreference: 'Vegetarian',
      foodPreferences: ['South Indian', 'High Protein'],
      allergies: [],
    }
  );

  const previewTargets = calculateNutritionTargets(profile);

  const toggleAllergy = (item: string) => {
    setProfile((prev) => ({
      ...prev,
      allergies: prev.allergies.includes(item)
        ? prev.allergies.filter((a) => a !== item)
        : [...prev.allergies, item],
    }));
  };

  const addCustomAllergy = () => {
    const trimmed = customAllergy.trim();
    if (!trimmed) return;
    if (!profile.allergies.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setProfile((prev) => ({ ...prev, allergies: [...prev.allergies, trimmed] }));
    }
    setCustomAllergy('');
  };

  const togglePreference = (pref: string) => {
    setProfile((prev) => ({
      ...prev,
      foodPreferences: prev.foodPreferences.includes(pref)
        ? prev.foodPreferences.filter((p) => p !== pref)
        : [...prev.foodPreferences, pref],
    }));
  };

  const handleQuickFillDemo = () => {
    setProfile(DEMO_PROFILE);
    setStepError('');
    setStep(4);
  };

  const handleNext = () => {
    setStepError('');
    if (step === 1) {
      if (!profile.name.trim()) {
        setStepError('Please enter your name to personalize your workspace.');
        return;
      }
      if (profile.age < 13 || profile.age > 110) {
        setStepError('Enter a realistic age between 13 and 110 years.');
        return;
      }
      if (profile.heightCm < 100 || profile.heightCm > 240) {
        setStepError('Enter a height between 100 cm and 240 cm.');
        return;
      }
      if (profile.weightKg < 30 || profile.weightKg > 250) {
        setStepError('Enter a weight between 30 kg and 250 kg.');
        return;
      }
    }
    setStep((s) => Math.min(4, s + 1));
  };

  return (
    <div className="relative min-h-screen bg-[#FAFAF9] dark:bg-[#07080D] flex flex-col overflow-hidden">
      <CinematicBackdrop variant="dashboard" />

      <header className="relative z-10 h-16 px-5 sm:px-8 bg-white/85 dark:bg-[#0B0D14]/75 backdrop-blur-xl border-b border-[#E4E4E7] dark:border-white/[0.07] flex items-center justify-between gap-4">
        <div className="flex items-center">
          <BrandLogo size="sm" />
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleQuickFillDemo}
            className="hidden sm:inline text-xs font-semibold text-orange-600 dark:text-amber-400 hover:underline whitespace-nowrap"
          >
            Quick-Fill Values
          </button>
          <button
            type="button"
            onClick={onLoadDemo}
            className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <UserCheck className="w-3.5 h-3.5 text-orange-500 dark:text-amber-400" />
            <span>Load Demo Profile</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center p-5 sm:p-8">
        <div className="w-full max-w-2xl saas-card saas-card-static rounded-2xl p-6 sm:p-8">
          {/* Visual Horizontal Stepper */}
          <div className="grid grid-cols-4 gap-2 mb-8">
            {STEPS.map((s) => {
              const completed = step > s.num;
              const current = step === s.num;
              return (
                <div key={s.num} className="space-y-2">
                  <div
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      completed || current
                        ? 'bg-gradient-to-r from-amber-400 via-orange-500 to-orange-600 shadow-[0_0_12px_rgba(249,115,22,0.55)]'
                        : 'bg-[#E4E4E7] dark:bg-white/[0.08]'
                    }`}
                  />
                  <div className="flex items-center gap-1.5 text-[11px] font-medium">
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono shrink-0 ${
                        completed
                          ? 'bg-gradient-to-br from-orange-500 to-amber-600 text-white'
                          : current
                            ? 'bg-orange-500/15 dark:bg-orange-500/25 text-orange-600 dark:text-amber-300'
                            : 'bg-[#FAFAF9] dark:bg-white/[0.05] text-[#71717A]'
                      }`}
                    >
                      {completed ? <Check className="w-2.5 h-2.5" /> : s.num}
                    </span>
                    <span
                      className={`truncate ${
                        current
                          ? 'text-[#18181B] dark:text-white font-semibold'
                          : 'text-[#71717A] dark:text-zinc-500'
                      }`}
                    >
                      {s.title}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 10, filter: 'blur(4px)' }}
              animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, x: -10, filter: 'blur(4px)' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <h1 className="font-display font-bold text-2xl text-[#18181B] dark:text-white">
                      Personal measurements
                    </h1>
                    <p className="text-sm text-[#71717A] dark:text-zinc-400 mt-1">
                      Calibrates your BMI, Mifflin-St Jeor BMR/TDEE, and age-specific RDA targets.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={profile.name}
                      onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm text-[#18181B] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1.5">
                        Age (years)
                      </label>
                      <input
                        type="number"
                        min={13}
                        max={110}
                        value={profile.age}
                        onChange={(e) => setProfile({ ...profile, age: Number(e.target.value) || 0 })}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm font-mono tabular-nums text-[#18181B] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1.5">
                        Gender
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {(['male', 'female', 'other'] as Gender[]).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setProfile({ ...profile, gender: g })}
                            className={`py-2.5 rounded-xl border text-xs font-semibold capitalize transition-all ${
                              profile.gender === g
                                ? 'bg-orange-500/15 border-orange-500 text-orange-700 dark:text-amber-200 shadow-[0_0_14px_-4px_rgba(249,115,22,0.45)]'
                                : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] text-[#52525B] dark:text-zinc-300 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {g}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1.5">
                        Height (cm)
                      </label>
                      <input
                        type="number"
                        min={100}
                        max={240}
                        value={profile.heightCm}
                        onChange={(e) =>
                          setProfile({ ...profile, heightCm: Number(e.target.value) || 0 })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm font-mono tabular-nums text-[#18181B] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1.5">
                        Weight (kg)
                      </label>
                      <input
                        type="number"
                        min={30}
                        max={250}
                        value={profile.weightKg}
                        onChange={(e) =>
                          setProfile({ ...profile, weightKg: Number(e.target.value) || 0 })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm font-mono tabular-nums text-[#18181B] dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display font-bold text-2xl text-[#18181B] dark:text-white">
                      Activity level &amp; goal
                    </h1>
                    <p className="text-sm text-[#71717A] dark:text-zinc-400 mt-1">
                      Determines your daily calorie target and protein-to-carbohydrate distribution.
                    </p>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-2">
                      Fitness Goal
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {FITNESS_GOALS.map((goal) => {
                        const active = profile.fitnessGoal === goal.value;
                        return (
                          <button
                            key={goal.value}
                            type="button"
                            onClick={() => setProfile({ ...profile, fitnessGoal: goal.value })}
                            className={`p-3.5 rounded-xl border text-left transition-all ${
                              active
                                ? 'bg-orange-500/15 border-orange-500 shadow-[0_0_16px_-6px_rgba(249,115,22,0.4)]'
                                : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <div className="text-sm font-semibold text-[#18181B] dark:text-white">
                              {goal.value}
                            </div>
                            <div className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5">
                              {goal.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-2">
                      Daily Activity Level
                    </div>
                    <div className="space-y-2">
                      {ACTIVITY_OPTIONS.map((opt) => {
                        const active = profile.activityLevel === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setProfile({ ...profile, activityLevel: opt.value })}
                            className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between transition-all ${
                              active
                                ? 'bg-orange-500/15 border-orange-500 shadow-[0_0_16px_-6px_rgba(249,115,22,0.4)]'
                                : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <div>
                              <div className="text-sm font-semibold text-[#18181B] dark:text-white">
                                {opt.label}
                              </div>
                              <div className="text-xs text-[#71717A] dark:text-zinc-400">
                                {opt.desc}
                              </div>
                            </div>
                            {active && <Check className="w-4 h-4 text-orange-500 dark:text-amber-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display font-bold text-2xl text-[#18181B] dark:text-white">
                      Dietary rules &amp; allergies
                    </h1>
                    <p className="text-sm text-[#71717A] dark:text-zinc-400 mt-1">
                      Allergens are strictly excluded from all recommendations and flagged across scans.
                    </p>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-2">
                      Dietary Preference
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {DIETARY_PREFERENCES.map((diet) => (
                        <button
                          key={diet}
                          type="button"
                          onClick={() => setProfile({ ...profile, dietaryPreference: diet })}
                          className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition-all whitespace-nowrap ${
                            profile.dietaryPreference === diet
                              ? 'bg-orange-500/15 border-orange-500 text-orange-700 dark:text-amber-200 shadow-[0_0_14px_-4px_rgba(249,115,22,0.4)]'
                              : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] text-[#27272A] dark:text-zinc-300 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          {diet}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-2">
                      Food Allergies
                    </div>
                    <div className="flex flex-wrap gap-2 mb-3">
                      {MAJOR_ALLERGENS.map((allergen) => {
                        const active = profile.allergies.includes(allergen);
                        return (
                          <button
                            key={allergen}
                            type="button"
                            onClick={() => toggleAllergy(allergen)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                              active
                                ? 'bg-red-50 dark:bg-red-500/15 border-red-400 dark:border-red-500/60 text-red-800 dark:text-red-200'
                                : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] text-[#27272A] dark:text-zinc-300 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {allergen}
                          </button>
                        );
                      })}
                      {profile.allergies
                        .filter((a) => !(MAJOR_ALLERGENS as readonly string[]).includes(a))
                        .map((custom) => (
                          <button
                            key={custom}
                            type="button"
                            onClick={() => toggleAllergy(custom)}
                            className="px-3 py-1.5 rounded-xl border bg-red-50 dark:bg-red-500/15 border-red-400 dark:border-red-500/60 text-red-800 dark:text-red-200 text-xs font-medium"
                          >
                            {custom} ×
                          </button>
                        ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={customAllergy}
                        onChange={(e) => setCustomAllergy(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCustomAllergy();
                          }
                        }}
                        placeholder="Add custom allergy (e.g. Sesame, Mustard)"
                        className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-xs text-[#18181B] dark:text-zinc-100 focus:outline-none focus:border-orange-500"
                      />
                      <button
                        type="button"
                        onClick={addCustomAllergy}
                        className="btn-huly-glass px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-2">
                      Cuisine &amp; Food Preferences
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {FOOD_PREFERENCE_OPTIONS.map((pref) => {
                        const active = profile.foodPreferences.includes(pref);
                        return (
                          <button
                            key={pref}
                            type="button"
                            onClick={() => togglePreference(pref)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                              active
                                ? 'bg-orange-500/15 border-orange-500 text-orange-700 dark:text-amber-200'
                                : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] text-[#52525B] dark:text-zinc-300 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            {pref}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-6">
                  <div>
                    <h1 className="font-display font-bold text-2xl text-[#18181B] dark:text-white">
                      Your personalized plan is ready, {profile.name || 'Friend'}
                    </h1>
                    <p className="text-sm text-[#71717A] dark:text-zinc-400 mt-1">
                      Calculated via Mifflin-St Jeor equations for {profile.dietaryPreference} · {profile.fitnessGoal}.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-4 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08]">
                      <div className="text-xs text-[#71717A] dark:text-zinc-400">BMI</div>
                      <div className="font-mono text-xl font-bold text-[#18181B] dark:text-white tabular-nums mt-1">
                        <AnimatedNumber value={previewTargets.bmi} decimals={1} />
                      </div>
                      <div className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5">
                        {previewTargets.bmiCategory}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08]">
                      <div className="text-xs text-[#71717A] dark:text-zinc-400">TDEE</div>
                      <div className="font-mono text-xl font-bold text-[#18181B] dark:text-white tabular-nums mt-1">
                        <AnimatedNumber value={previewTargets.tdee} />
                      </div>
                      <div className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5 font-mono">
                        BMR {previewTargets.bmr}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-gradient-to-br from-amber-500/15 to-orange-500/15 border border-orange-500/35">
                      <div className="text-xs font-medium text-orange-600 dark:text-amber-300">Daily Target</div>
                      <div className="font-mono text-xl font-bold text-[#18181B] dark:text-white tabular-nums mt-1">
                        <AnimatedNumber value={previewTargets.calories} />
                      </div>
                      <div className="text-xs text-orange-600 dark:text-amber-300 mt-0.5">kcal / day</div>
                    </div>
                    <div className="p-4 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08]">
                      <div className="text-xs text-[#71717A] dark:text-zinc-400">Hydration</div>
                      <div className="font-mono text-xl font-bold text-[#269BCB] dark:text-sky-400 tabular-nums mt-1">
                        {(previewTargets.waterMl / 1000).toFixed(2)} L
                      </div>
                      <div className="text-xs text-[#71717A] dark:text-zinc-400 mt-0.5 font-mono">
                        {previewTargets.waterMl} ml
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-[#FAFAF9] dark:bg-white/[0.03] border border-[#E4E4E7] dark:border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm tabular-nums">
                    <div>
                      <div className="text-xs text-[#71717A] dark:text-zinc-400">Protein</div>
                      <div className="font-mono font-bold text-[#16A36A] dark:text-emerald-400">
                        <AnimatedNumber value={previewTargets.proteinG} suffix=" g" />
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#71717A] dark:text-zinc-400">Carbohydrates</div>
                      <div className="font-mono font-bold text-[#269BCB] dark:text-sky-400">
                        <AnimatedNumber value={previewTargets.carbsG} suffix=" g" />
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#71717A] dark:text-zinc-400">Healthy Fats</div>
                      <div className="font-mono font-bold text-[#E9A23B] dark:text-amber-400">
                        <AnimatedNumber value={previewTargets.fatG} suffix=" g" />
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#71717A] dark:text-zinc-400">Dietary Fiber</div>
                      <div className="font-mono font-bold text-[#18181B] dark:text-white">
                        <AnimatedNumber value={previewTargets.fiberG} suffix=" g" />
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-[#52525B] dark:text-zinc-400">
                    Active allergy guardrails:{' '}
                    <span className="font-semibold text-[#18181B] dark:text-zinc-100">
                      {profile.allergies.length > 0 ? profile.allergies.join(', ') : 'None configured'}
                    </span>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {stepError && (
            <div className="mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300">
              {stepError}
            </div>
          )}

          {/* Footer Controls */}
          <div className="mt-8 pt-5 border-t border-[#E4E4E7] dark:border-white/[0.08] flex items-center justify-between">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setStepError('');
                  setStep(step - 1);
                }}
                className="btn-huly-glass px-4 py-2 rounded-xl text-sm font-medium inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
            ) : (
              <div />
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="btn-huly-primary px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onComplete(profile)}
                className="btn-huly-primary px-6 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
              >
                <span>Save &amp; Enter Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
