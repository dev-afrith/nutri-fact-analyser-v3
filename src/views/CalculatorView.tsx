import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Barcode,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { AnimatedNumber, HulyDotsLoader } from '../components/motion/AnimatedPrimitives';
import { FoodListSkeleton } from '../components/ui/Skeleton';
import { useToast } from '../components/ui/ToastProvider';
import { analyzeAllergenDerivatives } from '../services/geminiService';
import {
  evaluateFoodAllergens,
  generateSmartReplacements,
  round1,
  scaleNutrient,
} from '../services/nutritionEngine';
import { fetchUsdaFoodDetail, searchFoods } from '../services/usdaService';
import {
  AllergenMatch,
  AppView,
  DailyTotals,
  FoodItem,
  MealType,
  NutritionTargets,
  UserProfile,
} from '../types/nutrition';

interface CalculatorViewProps {
  profile: UserProfile;
  targets: NutritionTargets;
  todayTotals: DailyTotals;
  foodPool: FoodItem[];
  onLogFood: (
    food: FoodItem,
    grams: number,
    servingLabel: string,
    mealType: MealType,
    allergenStatus: 'safe' | 'warning' | 'unverified'
  ) => void;
  onInspectReplacement: (food: FoodItem, grams: number) => void;
  onNavigate: (view: AppView) => void;
}

const QUICK_SEARCH_TERMS = ['Dosa', 'Sambar', 'Paneer', 'Ragi', 'Spinach', 'Chicken', 'Banana', 'Egg'];
const SAMPLE_BARCODES = [
  { label: 'Paneer (8901262010016)', code: '8901262010016' },
  { label: 'Low-Fat Milk (0041900076627)', code: '0041900076627' },
  { label: 'Peanut Butter (0051500255162)', code: '0051500255162' },
];

export function CalculatorView({
  profile,
  targets,
  todayTotals,
  foodPool,
  onLogFood,
  onInspectReplacement,
}: CalculatorViewProps) {
  const { toast } = useToast();
  const [searchMode, setSearchMode] = useState<'name' | 'barcode'>('name');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoodItem[]>(foodPool);
  const [sourceUsed, setSourceUsed] = useState<string>('Curated & Local Cache');
  const [searchNotice, setSearchNotice] = useState<string>('');
  const [searching, setSearching] = useState(false);

  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(foodPool[0] || null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [grams, setGrams] = useState<number>(foodPool[0]?.servings[0]?.grams || 100);
  const [servingLabel, setServingLabel] = useState<string>(foodPool[0]?.servings[0]?.label || '100g');
  const [mealType, setMealType] = useState<MealType>('Lunch');

  const [aiMatches, setAiMatches] = useState<AllergenMatch[]>([]);
  const [aiSummary, setAiSummary] = useState('');
  const [checkingAllergens, setCheckingAllergens] = useState(false);

  const runSearch = async (searchQuery: string, mode: 'name' | 'barcode') => {
    setSearching(true);
    setSearchNotice('');
    try {
      const res = await searchFoods(searchQuery, { barcodeMode: mode === 'barcode' });
      setResults(res.items);
      setSourceUsed(res.sourceUsed);
      if (res.errorNotice) setSearchNotice(res.errorNotice);
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (!query.trim()) {
      setResults(foodPool);
      setSourceUsed('Curated & Local Cache');
    }
  }, [foodPool, query]);

  const handleSelectFood = async (food: FoodItem) => {
    setSelectedFood(food);
    const defaultServing = food.servings[0] || { unit: '100g', label: '100g', grams: 100 };
    setGrams(defaultServing.grams);
    setServingLabel(defaultServing.label);
    setAiMatches([]);
    setAiSummary('');

    if (food.source === 'USDA' && food.fdcId) {
      setLoadingDetail(true);
      const detail = await fetchUsdaFoodDetail(food.fdcId);
      if (detail) setSelectedFood(detail);
      setLoadingDetail(false);
    }
  };

  const handleRunDeepAllergenCheck = async () => {
    if (!selectedFood || !selectedFood.ingredientsText) return;
    setCheckingAllergens(true);
    try {
      const res = await analyzeAllergenDerivatives({
        foodName: selectedFood.name,
        ingredientsText: selectedFood.ingredientsText,
        userAllergies: profile.allergies,
      });
      setAiMatches(res.matchedAllergens || []);
      setAiSummary(res.safetySummary || '');
      toast({
        title: 'Allergen derivative check complete',
        description: res.safetySummary,
        variant: 'info',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to run Gemini derivative check.';
      setAiSummary(msg);
      toast({ title: 'Derivative check failed', description: msg, variant: 'error' });
    } finally {
      setCheckingAllergens(false);
    }
  };

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query, searchMode);
  };

  const allergenEval = selectedFood
    ? evaluateFoodAllergens(selectedFood, profile.allergies, aiMatches)
    : null;

  const swapAnalysis = selectedFood
    ? generateSmartReplacements(selectedFood, grams || 100, profile, targets, todayTotals, foodPool)
    : null;

  const formatMicro = (val: number | null, unit: string) =>
    val === null ? 'N/A' : `${val} ${unit}`;

  const handleLog = () => {
    if (!selectedFood || !allergenEval) return;
    const finalGrams = Math.max(1, grams);
    onLogFood(selectedFood, finalGrams, servingLabel, mealType, allergenEval.status);
  };

  return (
    <div className="space-y-4">
      {/* Search Bar & Mode Controls */}
      <div className="saas-card rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-zinc-900 dark:text-white">
              USDA FoodData Central &amp; Regional Food Lookup
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Source: {sourceUsed}
            </p>
          </div>

          <div className="inline-flex p-1 bg-zinc-100/90 dark:bg-white/[0.04] border border-zinc-200/80 dark:border-white/[0.08] rounded-xl self-start">
            {(['name', 'barcode'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setSearchMode(mode);
                  setQuery('');
                }}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                  searchMode === mode
                    ? 'text-[#14200D]'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {searchMode === mode && (
                  <motion.span
                    layoutId="calc-search-mode"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_14px_-2px_rgba(181,228,140,0.65)]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  {mode === 'name' ? <Search className="w-3.5 h-3.5" /> : <Barcode className="w-3.5 h-3.5" />}
                  <span>{mode === 'name' ? 'Food Name' : 'UPC Barcode'}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmitSearch} className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                searchMode === 'barcode'
                  ? 'Enter UPC barcode (e.g. 8901262010016 or 0041900076627)...'
                  : 'Search foods (e.g. Dosa, Sambar, Paneer, Spinach, Grilled Chicken, Oats)...'
              }
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0E0C10] border border-zinc-200 dark:border-white/[0.1] text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-[#B5E48C]/30 focus:border-[#B5E48C]"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="btn-huly-primary px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            {searching ? (
              <HulyDotsLoader label="Searching" />
            ) : (
              <>
                <Search className="w-4 h-4" />
                <span>Search</span>
              </>
            )}
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-zinc-500">Quick lookup:</span>
          {searchMode === 'name'
            ? QUICK_SEARCH_TERMS.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setQuery(term);
                    runSearch(term, 'name');
                  }}
                  className="btn-huly-glass px-2.5 py-1 rounded-lg font-medium"
                >
                  {term}
                </button>
              ))
            : SAMPLE_BARCODES.map((b) => (
                <button
                  key={b.code}
                  type="button"
                  onClick={() => {
                    setQuery(b.code);
                    runSearch(b.code, 'barcode');
                  }}
                  className="btn-huly-glass px-2.5 py-1 rounded-lg font-medium font-mono"
                >
                  {b.label}
                </button>
              ))}
        </div>

        {searchNotice && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
            {searchNotice}
          </div>
        )}
      </div>

      {/* Results List + Detail Inspector Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-5 saas-card saas-card-static rounded-2xl overflow-hidden">
          <div className="px-4 py-2.5 border-b border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/75 dark:bg-white/[0.02] flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>Matching Foods ({results.length})</span>
            <span>Per 100g</span>
          </div>

          {searching ? (
            <FoodListSkeleton rows={6} />
          ) : (
            <div className="divide-y divide-zinc-200/60 dark:divide-white/[0.06] max-h-[520px] overflow-y-auto">
              {results.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <div className="text-sm font-medium text-zinc-900 dark:text-zinc-200">
                    No matching foods found
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Try another keyword or clear your search to browse the regional library.
                  </p>
                </div>
              ) : (
                results.map((food) => {
                  const isSelected = selectedFood?.id === food.id;
                  const quickEval = evaluateFoodAllergens(food, profile.allergies);
                  return (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => handleSelectFood(food)}
                      className={`w-full text-left px-5 py-3.5 transition-colors flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'bg-[#B5E48C]/15 border-l-2 border-l-[#B5E48C]'
                          : 'hover:bg-zinc-50 dark:hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-semibold truncate ${
                            isSelected ? 'text-[#2E5813] dark:text-[#B5E48C]' : 'text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {food.name}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                          {food.source} · {food.category}
                          {food.upc ? ` · UPC ${food.upc}` : ''}
                        </div>
                        {quickEval.status === 'warning' && (
                          <div className="text-[11px] font-semibold text-red-500 dark:text-red-400 mt-1">
                            Allergen Warning: {quickEval.matchedUserAllergens.map((m) => m.allergen).join(', ')}
                          </div>
                        )}
                        {quickEval.status === 'unverified' && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                            Allergen safety unverified
                          </div>
                        )}
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                          {Math.round(food.nutrientsPer100g.calories)} kcal
                        </div>
                        <div className="text-[11px] text-emerald-500 font-medium">
                          {food.nutrientsPer100g.proteinG}g P
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right Nutrition Facts Inspector */}
        <div className="lg:col-span-7 space-y-4">
          {!selectedFood || !allergenEval ? (
            <div className="saas-card rounded-2xl p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Select a food item on the left to inspect its full nutrition facts and log a portion.
            </div>
          ) : (
            <>
              <div className="saas-card rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-zinc-200/80 dark:border-white/[0.08]">
                  <div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                      {selectedFood.source}
                      {selectedFood.dataType ? ` · ${selectedFood.dataType}` : ''}
                      {selectedFood.upc ? ` · UPC ${selectedFood.upc}` : ''}
                    </div>
                    <h3 className="font-display font-bold text-xl text-zinc-900 dark:text-white">
                      {selectedFood.name}
                    </h3>
                    {selectedFood.brand && (
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {selectedFood.brand}
                      </div>
                    )}
                  </div>
                  {loadingDetail && (
                    <HulyDotsLoader label="Loading USDA profile" className="text-xs text-[#2E5813] dark:text-[#B5E48C]" />
                  )}
                </div>

                {/* Tactile Serving Preset Buttons */}
                <div className="space-y-3">
                  <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    Select Serving Unit or Custom Weight
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedFood.servings.map((s) => {
                      const active = servingLabel === s.label;
                      return (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => {
                            setServingLabel(s.label);
                            setGrams(s.grams);
                          }}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
                            active
                              ? 'bg-[#B5E48C]/20 border-[#B5E48C]/50 text-[#2E5813] dark:text-[#B5E48C] shadow-[0_0_14px_-4px_rgba(181,228,140,0.4)]'
                              : 'btn-huly-glass'
                          }`}
                        >
                          {s.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Exact Weight (grams)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={3000}
                        value={grams}
                        onChange={(e) => {
                          setGrams(Math.max(0, Number(e.target.value) || 0));
                          setServingLabel('Custom weight');
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0E0C10] border border-zinc-200 dark:border-white/[0.1] text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-[#B5E48C]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                        Log Under Meal
                      </label>
                      <select
                        value={mealType}
                        onChange={(e) => setMealType(e.target.value as MealType)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-white/[0.1] text-sm font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-[#0E0C10]"
                      >
                        <option value="Breakfast">Breakfast</option>
                        <option value="Lunch">Lunch</option>
                        <option value="Dinner">Dinner</option>
                        <option value="Snack">Snack</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Animated Macro Summary Row */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
                  <div className="p-3.5 rounded-xl bg-[#B5E48C]/15 border border-[#B5E48C]/35">
                    <div className="text-xs text-[#2E5813] dark:text-[#B5E48C]">Calories</div>
                    <div className="font-mono text-xl font-bold text-zinc-900 dark:text-white mt-0.5">
                      <AnimatedNumber value={Math.round((selectedFood.nutrientsPer100g.calories * grams) / 100)} />
                    </div>
                    <div className="text-[11px] text-[#2E5813] dark:text-[#B5E48C]">kcal</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07]">
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">Protein</div>
                    <div className="font-mono text-lg font-semibold text-emerald-500 mt-0.5">
                      <AnimatedNumber value={round1((selectedFood.nutrientsPer100g.proteinG * grams) / 100)} decimals={1} suffix="g" />
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07]">
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">Carbs</div>
                    <div className="font-mono text-lg font-semibold text-sky-400 mt-0.5">
                      <AnimatedNumber value={round1((selectedFood.nutrientsPer100g.carbsG * grams) / 100)} decimals={1} suffix="g" />
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07]">
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">Fat</div>
                    <div className="font-mono text-lg font-semibold text-amber-400 mt-0.5">
                      <AnimatedNumber value={round1((selectedFood.nutrientsPer100g.fatG * grams) / 100)} decimals={1} suffix="g" />
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07]">
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">Fiber</div>
                    <div className="font-mono text-lg font-semibold text-zinc-900 dark:text-white mt-0.5">
                      <AnimatedNumber value={round1((selectedFood.nutrientsPer100g.fiberG * grams) / 100)} decimals={1} suffix="g" />
                    </div>
                  </div>
                </div>

                {/* Vitamins & Minerals Table */}
                <div>
                  <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200 mb-2">
                    Micronutrients Scaled to {grams}g · Unrecorded values shown as N/A
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs tabular-nums">
                    {[
                      { label: 'Iron', val: scaleNutrient(selectedFood.nutrientsPer100g.ironMg, grams), unit: 'mg' },
                      { label: 'Calcium', val: scaleNutrient(selectedFood.nutrientsPer100g.calciumMg, grams), unit: 'mg' },
                      { label: 'Vitamin B12', val: scaleNutrient(selectedFood.nutrientsPer100g.vitaminB12Mcg, grams), unit: 'mcg' },
                      { label: 'Vitamin D', val: scaleNutrient(selectedFood.nutrientsPer100g.vitaminDMcg, grams), unit: 'mcg' },
                      { label: 'Potassium', val: scaleNutrient(selectedFood.nutrientsPer100g.potassiumMg, grams), unit: 'mg' },
                      { label: 'Vitamin C', val: scaleNutrient(selectedFood.nutrientsPer100g.vitaminCMg, grams), unit: 'mg' },
                    ].map((m) => (
                      <div
                        key={m.label}
                        className="flex items-center justify-between px-3 py-2.5 rounded-xl border border-zinc-200/80 dark:border-white/[0.07] bg-white/70 dark:bg-white/[0.02]"
                      >
                        <span className="text-zinc-500 dark:text-zinc-400">{m.label}</span>
                        <span
                          className={`font-mono font-semibold ${
                            m.val === null ? 'text-zinc-400 dark:text-zinc-600' : 'text-zinc-900 dark:text-white'
                          }`}
                        >
                          {formatMicro(m.val, m.unit)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Allergen Safety Guardrail Panel */}
                <div
                  className={`p-4 rounded-xl border text-xs space-y-2 ${
                    allergenEval.status === 'warning'
                      ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                      : allergenEval.status === 'unverified'
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                        : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-2">
                      {allergenEval.status === 'safe' ? (
                        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div className="font-semibold">{allergenEval.message}</div>
                        {allergenEval.matchedUserAllergens.length > 0 && (
                          <ul className="mt-1 space-y-0.5">
                            {allergenEval.matchedUserAllergens.map((m, idx) => (
                              <li key={idx}>
                                Trigger: <strong>{m.triggerIngredient}</strong> — {m.explanation}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {selectedFood.ingredientsText && (
                      <button
                        type="button"
                        disabled={checkingAllergens}
                        onClick={handleRunDeepAllergenCheck}
                        className="btn-huly-glass px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 self-start"
                      >
                        {checkingAllergens ? <HulyDotsLoader label="Analyzing" /> : 'AI Derivative Check'}
                      </button>
                    )}
                  </div>

                  {selectedFood.ingredientsText ? (
                    <div className="pt-2 border-t border-black/10 dark:border-white/10 text-[11px] opacity-85">
                      <strong>Ingredients:</strong> {selectedFood.ingredientsText}
                    </div>
                  ) : (
                    <div className="pt-1 text-[11px] opacity-85">
                      No verified ingredient panel is attached to this food. Never assume allergy safety without inspecting the product label.
                    </div>
                  )}

                  {aiSummary && (
                    <div className="pt-2 border-t border-black/10 dark:border-white/10 text-[11px]">
                      <strong>Gemini Analysis:</strong> {aiSummary}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleLog}
                    className="btn-huly-primary px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Log to {mealType}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectReplacement(selectedFood, grams || 100)}
                    className="btn-huly-glass px-4 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Compare Smart Swaps</span>
                  </button>
                </div>
              </div>

              {/* Inline Smart Replacement Callout */}
              {swapAnalysis && swapAnalysis.triggers.length > 0 && swapAnalysis.replacements.length > 0 && (
                <div className="saas-card rounded-2xl border-amber-400/35 p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                          Smart Replacement Recommended
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Triggered by: {swapAnalysis.triggers.join(' · ')}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectReplacement(selectedFood, grams || 100)}
                      className="text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] hover:underline whitespace-nowrap"
                    >
                      All Swaps
                    </button>
                  </div>

                  {(() => {
                    const top = swapAnalysis.replacements[0];
                    return (
                      <div className="p-4 rounded-xl bg-zinc-50/80 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="text-sm font-semibold text-zinc-900 dark:text-white">
                            Try {top.alternative.name} ({top.servingLabel})
                          </div>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                            {top.rationale}
                          </p>
                          <div className="text-xs font-mono text-zinc-700 dark:text-zinc-300 mt-2 tabular-nums">
                            {top.altMacros.calories} kcal · {top.altMacros.proteinG}g P · {top.altMacros.carbsG}g C · {top.altMacros.fatG}g F
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onLogFood(top.alternative, top.grams, top.servingLabel, mealType, 'safe');
                            toast({
                              title: 'Smart swap logged',
                              description: `${top.alternative.name} added to ${mealType}.`,
                              variant: 'success',
                            });
                          }}
                          className="btn-huly-primary px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          Log Swap Instead
                        </button>
                      </div>
                    );
                  })()}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
