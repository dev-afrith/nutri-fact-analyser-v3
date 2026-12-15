import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { HulyDotsLoader } from '../components/motion/AnimatedPrimitives';
import { SkeletonLine } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { MAJOR_ALLERGENS } from '../data/curatedFoods';
import { analyzeAllergenDerivatives } from '../services/geminiService';
import { evaluateFoodAllergens } from '../services/nutritionEngine';
import { AllergenMatch, UserProfile } from '../types/nutrition';

interface AllergyViewProps {
  profile: UserProfile;
  onUpdateAllergies: (allergies: string[]) => void;
}

const SAMPLE_INGREDIENT_TESTS = [
  {
    label: 'Protein Bar (Hidden Milk + Peanuts)',
    foodName: 'Crunchy Chocolate Energy Bar',
    ingredients:
      'Whey protein isolate, roasted arachis oil, calcium caseinate, dark cocoa, soy lecithin, brown rice syrup, natural flavors.',
  },
  {
    label: 'Semolina Upma Mix (Hidden Wheat)',
    foodName: 'Instant Rava Upma Mix',
    ingredients:
      'Roasted semolina (sooji), refined sunflower oil, mustard seeds, split Bengal gram, curry leaves, dehydrated onion, salt.',
  },
  {
    label: 'Unlabeled Street Meal (Missing Data)',
    foodName: 'Takeout Mixed Curry',
    ingredients: '',
  },
];

export function AllergyView({ profile, onUpdateAllergies }: AllergyViewProps) {
  const { toast } = useToast();
  const [customInput, setCustomInput] = useState('');
  const [foodName, setFoodName] = useState('');
  const [ingredientsText, setIngredientsText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<{
    matchedAllergens: AllergenMatch[];
    isIngredientDataComplete: boolean;
    safetySummary: string;
  } | null>(null);

  const toggleAllergy = (name: string) => {
    const exists = profile.allergies.includes(name);
    const next = exists
      ? profile.allergies.filter((a) => a !== name)
      : [...profile.allergies, name];
    onUpdateAllergies(next);
    toast({
      title: exists ? `Removed ${name} guardrail` : `Enabled ${name} guardrail`,
      description: exists
        ? `${name} is no longer excluded from food recommendations.`
        : `Foods containing ${name} or derivatives will be flagged and excluded.`,
      variant: exists ? 'info' : 'warning',
      durationMs: 2600,
    });
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customInput.trim();
    if (!trimmed) return;
    if (!profile.allergies.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      onUpdateAllergies([...profile.allergies, trimmed]);
      toast({
        title: `Added custom allergy: ${trimmed}`,
        variant: 'warning',
      });
    }
    setCustomInput('');
  };

  const deterministicEval =
    foodName.trim() || ingredientsText.trim()
      ? evaluateFoodAllergens(
          {
            name: foodName || 'Custom Food Item',
            ingredientsText: ingredientsText.trim() ? ingredientsText : null,
            knownAllergens: [],
            source: 'Curated',
          },
          profile.allergies,
          aiResult?.matchedAllergens || []
        )
      : null;

  const handleRunAiAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiError('');
    setAiResult(null);

    if (!ingredientsText.trim()) {
      setAiResult({
        matchedAllergens: [],
        isIngredientDataComplete: false,
        safetySummary: 'Allergen safety unverified — ingredient data incomplete',
      });
      return;
    }

    setAnalyzing(true);
    try {
      const res = await analyzeAllergenDerivatives({
        foodName: foodName || 'Food Label',
        ingredientsText,
        userAllergies: profile.allergies,
      });
      setAiResult(res);
      toast({
        title: 'Derivative analysis completed',
        description: res.safetySummary,
        variant: 'info',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze ingredient string.';
      setAiError(msg);
      toast({ title: 'Analysis failed', description: msg, variant: 'error' });
    } finally {
      setAnalyzing(false);
    }
  };

  const customAllergies = profile.allergies.filter(
    (a) => !(MAJOR_ALLERGENS as readonly string[]).includes(a)
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Active Allergies Matrix */}
        <div className="lg:col-span-5 saas-card saas-card-static rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display font-bold text-lg text-[#18181B] dark:text-white">
              Your Active Allergies
            </h2>
            <p className="text-xs text-[#71717A] dark:text-zinc-400 mt-1">
              Toggle any of the 8 major allergens or register custom sensitivities. Rules sync instantly across every view.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {MAJOR_ALLERGENS.map((allergen) => {
              const active = profile.allergies.includes(allergen);
              return (
                <button
                  key={allergen}
                  type="button"
                  onClick={() => toggleAllergy(allergen)}
                  className={`p-3 rounded-xl border text-left text-sm font-medium transition-all flex items-center justify-between active:scale-[0.98] ${
                    active
                      ? 'bg-red-50 dark:bg-red-500/15 border-red-300 dark:border-red-500/50 text-red-900 dark:text-red-200 shadow-[0_0_16px_-6px_rgba(239,68,68,0.45)]'
                      : 'bg-white dark:bg-white/[0.03] border-[#E4E4E7] dark:border-white/[0.08] text-[#27272A] dark:text-zinc-300 hover:bg-[#FAFAF9] dark:hover:bg-white/[0.06] hover:border-[#B5E48C]/40'
                  }`}
                >
                  <span>{allergen}</span>
                  <span
                    className={`text-[11px] font-mono font-semibold ${
                      active ? 'text-red-600 dark:text-red-300' : 'text-[#71717A] dark:text-zinc-500'
                    }`}
                  >
                    {active ? 'Avoid' : 'Off'}
                  </span>
                </button>
              );
            })}
          </div>

          {customAllergies.length > 0 && (
            <div className="pt-3 border-t border-[#E4E4E7] dark:border-white/[0.08]">
              <div className="text-xs font-medium text-[#71717A] dark:text-zinc-400 mb-2">
                Custom Allergies
              </div>
              <div className="flex flex-wrap gap-2">
                {customAllergies.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAllergy(item)}
                    className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-500/15 border border-red-200 dark:border-red-500/40 text-red-800 dark:text-red-200 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-red-100 dark:hover:bg-red-500/25 transition-colors"
                  >
                    <span>{item}</span>
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <form
            onSubmit={handleAddCustom}
            className="pt-3 border-t border-[#E4E4E7] dark:border-white/[0.08] flex gap-2"
          >
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Add custom allergy (e.g. Sesame, Mustard)"
              className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-xs text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/25"
            />
            <button
              type="submit"
              className="btn-huly-glass px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </form>
        </div>

        {/* Ingredient & Hidden Derivative Analyzer */}
        <div className="lg:col-span-7 saas-card saas-card-static rounded-2xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display font-bold text-lg text-[#18181B] dark:text-white">
              Ingredient &amp; Hidden Derivative Analyzer
            </h2>
            <p className="text-xs text-[#71717A] dark:text-zinc-400 mt-1">
              Paste raw ingredient text to detect hidden derivatives (whey/casein → Milk, arachis → Peanuts, semolina → Wheat) via deterministic rules + AI.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="text-[#71717A] dark:text-zinc-400 self-center">Test presets:</span>
            {SAMPLE_INGREDIENT_TESTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setFoodName(sample.foodName);
                  setIngredientsText(sample.ingredients);
                  setAiResult(null);
                  setAiError('');
                }}
                className="btn-huly-glass px-2.5 py-1 rounded-lg text-xs font-medium"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleRunAiAnalysis} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Food or Product Name
              </label>
              <input
                type="text"
                value={foodName}
                onChange={(e) => setFoodName(e.target.value)}
                placeholder="e.g. Protein Bar, Packaged Biscuit, Upma Mix"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/25"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#27272A] dark:text-zinc-300 mb-1">
                Raw Ingredients String (leave blank to verify incomplete-data guardrail)
              </label>
              <textarea
                rows={4}
                value={ingredientsText}
                onChange={(e) => setIngredientsText(e.target.value)}
                placeholder="Paste ingredients verbatim, e.g. Whey protein concentrate, arachis oil, semolina, soy lecithin..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.1] text-sm text-[#18181B] dark:text-zinc-100 placeholder:text-[#71717A] focus:outline-none focus:border-[#B5E48C] focus:ring-2 focus:ring-[#B5E48C]/25"
              />
            </div>

            <button
              type="submit"
              disabled={analyzing}
              className="btn-huly-primary px-5 py-2.5 rounded-xl disabled:opacity-60 text-sm font-semibold inline-flex items-center gap-2.5"
            >
              {analyzing ? <HulyDotsLoader size="sm" /> : <Search className="w-4 h-4" />}
              <span>{analyzing ? 'Scanning Derivatives...' : 'Analyze Allergens & Hidden Derivatives'}</span>
            </button>
          </form>

          {analyzing && (
            <div className="p-4 rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] bg-[#FAFAF9] dark:bg-white/[0.02] space-y-2.5">
              <div className="h-1 w-full rounded-full overflow-hidden bg-[#B5E48C]/20 mb-2">
                <div className="ai-scan-progress-bar h-full w-1/3 rounded-full" />
              </div>
              <SkeletonLine className="h-4 w-2/3" />
              <SkeletonLine className="h-3 w-full" />
              <SkeletonLine className="h-3 w-4/5" />
            </div>
          )}

          {aiError && (
            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-800 dark:text-red-300">
              {aiError}
            </div>
          )}

          {!analyzing && deterministicEval && (
            <motion.div
              initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.28 }}
              className={`p-4 rounded-xl border text-xs space-y-3 ${
                deterministicEval.status === 'warning'
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-500/40 text-red-950 dark:text-red-200'
                  : deterministicEval.status === 'unverified'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {deterministicEval.status === 'safe' ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                ) : (
                  <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold text-sm">{deterministicEval.message}</div>
                  {aiResult?.safetySummary && (
                    <p className="mt-1 opacity-90 leading-relaxed">{aiResult.safetySummary}</p>
                  )}
                </div>
              </div>

              {deterministicEval.matchedUserAllergens.length > 0 && (
                <div className="pt-2.5 border-t border-black/10 dark:border-white/10 space-y-1.5">
                  <div className="font-semibold">Matched User Allergens:</div>
                  {deterministicEval.matchedUserAllergens.map((m, i) => (
                    <div
                      key={i}
                      className="bg-white/80 dark:bg-white/[0.04] rounded-lg p-2.5 border border-red-200/70 dark:border-red-500/30"
                    >
                      <strong>{m.allergen}</strong> via{' '}
                      <span className="font-mono font-semibold">{m.triggerIngredient}</span> — {m.explanation}
                    </div>
                  ))}
                </div>
              )}

              {deterministicEval.otherDetectedAllergens.length > 0 && (
                <div className="pt-2.5 border-t border-black/10 dark:border-white/10 space-y-1">
                  <div className="font-semibold">
                    Other Major Allergens Detected (Not in your profile):
                  </div>
                  <div className="text-[11px] opacity-90">
                    {deterministicEval.otherDetectedAllergens
                      .map((m) => `${m.allergen} (${m.triggerIngredient})`)
                      .join(' · ')}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
