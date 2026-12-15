import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Camera,
  Check,
  ChefHat,
  FileText,
  Filter,
  IndianRupee,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Utensils,
  Video,
  X,
} from 'lucide-react';
import { HulyDotsLoader } from '../motion/AnimatedPrimitives';
import { useToast } from '../ui/ToastProvider';
import { scanRestaurantMenu } from '../../services/geminiService';
import {
  analyzeMenuDishes,
  enrichMenuDishesWithReferenceData,
  matchManualDishesLocally,
  menuDishToFoodItem,
} from '../../services/scannerIntelligence';
import { compressImageForScan } from '../../utils/imageCompressor';
import {
  DailyTotals,
  FoodItem,
  MealType,
  MenuDietaryClass,
  MenuFilterKey,
  NutritionTargets,
  RestaurantMenuDish,
  RestaurantMenuScanResult,
  UserProfile,
} from '../../types/nutrition';

interface RestaurantMenuScannerProps {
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
}

interface UploadedMenuPage {
  id: string;
  name: string;
  mimeType: string;
  dataBase64: string;
  previewUrl?: string;
}

const MENU_FILTERS: Array<{ key: MenuFilterKey; label: string }> = [
  { key: 'highest_protein', label: 'Highest Protein' },
  { key: 'lowest_calories', label: 'Lowest Calories' },
  { key: 'high_fibre', label: 'High Fibre' },
  { key: 'low_sugar', label: 'Low Sugar' },
  { key: 'low_sodium', label: 'Low Sodium' },
  { key: 'low_fat', label: 'Low Fat' },
  { key: 'muscle_gain', label: 'Muscle Gain' },
  { key: 'weight_management', label: 'Weight Management' },
  { key: 'balanced_meal', label: 'Balanced Meal' },
  { key: 'vegetarian', label: 'Vegetarian' },
  { key: 'budget_friendly', label: 'Budget Friendly' },
  { key: 'best_protein_per_rupee', label: 'Best Protein per ₹' },
];

const LOADING_MESSAGES = [
  'Reading menu...',
  'Identifying food items...',
  'Extracting nutritional values...',
  'Checking dietary preferences...',
  'Generating personalised recommendations...',
];

export function RestaurantMenuScanner({
  profile,
  targets,
  todayTotals,
  foodPool,
  onLogFood,
}: RestaurantMenuScannerProps) {
  const { toast } = useToast();
  const [pages, setPages] = useState<UploadedMenuPage[]>([]);
  const [manualInput, setManualInput] = useState('');
  const [manualDishes, setManualDishes] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState(0);
  const [error, setError] = useState('');
  const [scanResult, setScanResult] = useState<RestaurantMenuScanResult | null>(null);
  const [dishes, setDishes] = useState<RestaurantMenuDish[]>([]);

  const [selectedFilters, setSelectedFilters] = useState<MenuFilterKey[]>(() =>
    profile.fitnessGoal === 'Muscle Gain'
      ? ['muscle_gain']
      : profile.fitnessGoal === 'Weight Loss'
        ? ['weight_management']
        : ['balanced_meal']
  );
  const [budgetInput, setBudgetInput] = useState<string>('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [mealType, setMealType] = useState<MealType>('Lunch');
  const [showAllFilters, setShowAllFilters] = useState(false);
  const [showAllRecs, setShowAllRecs] = useState(false);
  const [showAllDishes, setShowAllDishes] = useState(false);
  const [editDishesMode, setEditDishesMode] = useState(false);
  const [confirmDish, setConfirmDish] = useState<{
    dish: RestaurantMenuDish;
    multiplier: number;
  } | null>(null);

  const [webcamActive, setWebcamActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileCamInputRef = useRef<HTMLInputElement | null>(null);

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebcamActive(false);
  };

  useEffect(() => {
    return () => stopWebcam();
  }, []);

  useEffect(() => {
    if (!loading) return;
    setLoadingStep(0);
    const id = setInterval(() => {
      setLoadingStep((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 1800);
    return () => clearInterval(id);
  }, [loading]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');

    const added: UploadedMenuPage[] = [];
    for (const file of Array.from(fileList)) {
      if (file.type === 'application/pdf') {
        if (file.size > 3.8 * 1024 * 1024) {
          setError('Menu PDF is larger than 3.8 MB. Please upload a smaller PDF or screenshots of pages.');
          continue;
        }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read PDF file.'));
          reader.readAsDataURL(file);
        });
        added.push({
          id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: 'application/pdf',
          dataBase64: dataUrl,
        });
      } else if (file.type.startsWith('image/')) {
        try {
          const compressed = await compressImageForScan(file, 800, 0.78);
          added.push({
            id: `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            mimeType: compressed.mimeType,
            dataBase64: compressed.dataUrl,
            previewUrl: compressed.dataUrl,
          });
        } catch {
          setError(`Could not process image "${file.name}". Please try another photo.`);
        }
      } else {
        setError(`Unsupported file "${file.name}". Upload menu images (JPG/PNG/WebP) or a PDF.`);
      }
    }

    if (added.length > 0) {
      setPages((prev) => [...prev, ...added].slice(0, 6));
    }
  };

  const startWebcam = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setWebcamActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      setError('Camera permission denied or unavailable. Please upload menu photos or use mobile camera.');
    }
  };

  const captureWebcamFrame = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const w = Math.min(960, video.videoWidth || 800);
    const h = Math.round(((video.videoHeight || 600) * w) / (video.videoWidth || 800));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      setPages((prev) =>
        [
          ...prev,
          {
            id: `cam_${Date.now()}`,
            name: `Camera Menu Page ${prev.length + 1}`,
            mimeType: 'image/jpeg',
            dataBase64: dataUrl,
            previewUrl: dataUrl,
          },
        ].slice(0, 6)
      );
      stopWebcam();
    }
  };

  const addManualDishName = () => {
    const cleaned = manualInput.trim();
    if (!cleaned) return;
    const parts = cleaned
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    setManualDishes((prev) => Array.from(new Set([...prev, ...parts])).slice(0, 20));
    setManualInput('');
  };

  const handleAnalyzeMenu = async () => {
    const pendingManual = manualInput
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const combinedManual = Array.from(new Set([...manualDishes, ...pendingManual])).slice(0, 20);
    if (pendingManual.length > 0) {
      setManualDishes(combinedManual);
      setManualInput('');
    }
    if (pages.length === 0 && combinedManual.length === 0) {
      setError('Upload at least one menu photo/PDF or add dish names manually first.');
      return;
    }
    setError('');
    if (pages.length === 0 && combinedManual.length > 0) {
      const local = matchManualDishesLocally(combinedManual, foodPool);
      if (local.unmatched.length === 0) {
        setScanResult({
          cuisineSummary: 'Regional & Curated Database',
          summary: `Matched ${local.matched.length} dishes instantly from your nutrition database.`,
          confidenceScore: 0.92,
          disclaimer:
            'Nutrition values are from the local curated/USDA reference database for standard portions. Enter menu prices if you want budget filtering.',
          dishes: local.matched,
        });
        setDishes(local.matched);
        setCompareIds(local.matched.slice(0, 2).map((d) => d.id));
        toast({
          title: `Instant match (${local.matched.length} dishes)`,
          description: 'Loaded from local nutrition reference without waiting for AI.',
          variant: 'success',
        });
        return;
      }
    }

    setLoading(true);
    try {
      const res = await scanRestaurantMenu({
        pages: pages.map((p) => ({ dataBase64: p.dataBase64, mimeType: p.mimeType })),
        manualDishes: combinedManual,
        userAllergies: profile.allergies,
      });
      const enriched = enrichMenuDishesWithReferenceData(res.dishes || [], foodPool);
      setScanResult(res);
      setDishes(enriched);
      setCompareIds(enriched.slice(0, 2).map((d) => d.id));
      toast({
        title: `Menu scanned (${enriched.length} dishes)`,
        description: res.summary,
        variant: 'success',
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not read menu clearly. Please retry with a sharper photo or add dishes manually.'
      );
    } finally {
      setLoading(false);
    }
  };

  const resetMenuScan = () => {
    setPages([]);
    setManualDishes([]);
    setScanResult(null);
    setDishes([]);
    setCompareIds([]);
    setError('');
  };

  const toggleFilter = (key: MenuFilterKey) => {
    setSelectedFilters((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const maxBudgetInr = useMemo(() => {
    const n = Number(budgetInput);
    return budgetInput.trim() !== '' && Number.isFinite(n) && n > 0 ? n : null;
  }, [budgetInput]);

  const analysis = useMemo(
    () =>
      analyzeMenuDishes(dishes, profile, targets, todayTotals, {
        filters: selectedFilters,
        maxBudgetInr,
      }),
    [dishes, profile, targets, todayTotals, selectedFilters, maxBudgetInr]
  );

  const comparedDishes = useMemo(
    () => dishes.filter((d) => compareIds.includes(d.id)),
    [dishes, compareIds]
  );

  const updateDishField = <K extends keyof RestaurantMenuDish>(
    id: string,
    field: K,
    value: RestaurantMenuDish[K]
  ) => {
    setDishes((prev) => prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)));
  };

  const handleConfirmLogDish = () => {
    if (!confirmDish) return;
    const { dish, multiplier } = confirmDish;
    const food = menuDishToFoodItem(dish);
    const grams = Math.round((dish.servingGrams || 250) * multiplier);
    const label =
      multiplier === 1
        ? dish.servingSizeLabel || `1 serving (${grams}g)`
        : `${multiplier}x ${dish.servingSizeLabel || 'serving'} (${grams}g)`;
    const hasConflict = analysis.filtered.find((f) => f.dish.id === dish.id)?.hasUserAllergyConflict;
    onLogFood(
      food,
      grams,
      label,
      mealType,
      hasConflict ? 'warning' : dish.isIngredientDataComplete ? 'safe' : 'unverified'
    );
    setConfirmDish(null);
  };

  const remainingCals = Math.max(0, targets.calories - todayTotals.calories);

  return (
    <div className="space-y-6">
      {/* Upload & Input Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="saas-card saas-card-static rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-base text-[#18181B] dark:text-white flex items-center gap-2">
                <ChefHat className="w-4 h-4 text-[#3E7419] dark:text-[#B5E48C]" />
                <span>Upload Restaurant Menu</span>
              </h2>
              {pages.length > 0 && (
                <button
                  type="button"
                  onClick={resetMenuScan}
                  className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Scan Again</span>
                </button>
              )}
            </div>

            <p className="text-xs text-[#71717A] dark:text-zinc-400">
              Upload single or multiple menu photos, a restaurant PDF, or capture with your camera. Supports Indian, South Indian, North Indian &amp; international menus.
            </p>

            {/* Webcam view */}
            {webcamActive ? (
              <div className="space-y-2">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full rounded-xl bg-black aspect-[4/3] object-cover"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={captureWebcamFrame}
                    className="btn-huly-primary flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capture Page</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopWebcam}
                    className="btn-huly-glass py-2.5 px-4 rounded-xl text-xs font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-huly-primary py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Images / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => mobileCamInputRef.current?.click()}
                  className="btn-huly-glass py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Camera className="w-3.5 h-3.5 text-[#3E7419] dark:text-[#B5E48C]" />
                  <span>Camera</span>
                </button>
                <button
                  type="button"
                  onClick={startWebcam}
                  className="btn-huly-glass py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Video className="w-3.5 h-3.5 text-[#3E7419] dark:text-[#B5E48C]" />
                  <span>Webcam</span>
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={mobileCamInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />

            {/* Uploaded Pages Preview */}
            {pages.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-medium text-[#52525B] dark:text-zinc-300">
                  <span>Menu Pages ({pages.length}/6)</span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[#3E7419] dark:text-[#B5E48C] hover:underline"
                  >
                    + Add page
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {pages.map((page) => (
                    <div
                      key={page.id}
                      className="relative rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] bg-[#F4F4F5] dark:bg-white/[0.04] overflow-hidden aspect-[4/3] flex items-center justify-center p-1"
                    >
                      {page.previewUrl ? (
                        <img
                          src={page.previewUrl}
                          alt={page.name}
                          className="w-full h-full object-cover rounded-lg"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-center px-1">
                          <FileText className="w-5 h-5 text-[#3E7419] dark:text-[#B5E48C]" />
                          <span className="text-[10px] text-zinc-600 dark:text-zinc-300 line-clamp-2">
                            {page.name}
                          </span>
                        </div>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${page.name}`}
                        onClick={() => setPages((prev) => prev.filter((p) => p.id !== page.id))}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-red-600"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Manual Dish Entry */}
            <div className="pt-2 border-t border-[#E4E4E7] dark:border-white/[0.08] space-y-2">
              <label className="block text-xs font-semibold text-[#18181B] dark:text-zinc-200">
                Or Enter / Add Dishes Manually
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addManualDishName();
                    }
                  }}
                  placeholder="e.g. Plain Dosa, Masala Dosa, Paneer Tikka"
                  className="flex-1 rounded-xl border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-3 py-2 text-xs text-[#18181B] dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-[#B5E48C]/50"
                />
                <button
                  type="button"
                  onClick={addManualDishName}
                  className="btn-huly-glass px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
              {manualDishes.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {manualDishes.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[#B5E48C]/20 text-[#2E5813] dark:text-[#D8F3B0] border border-[#B5E48C]/40"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() => setManualDishes((prev) => prev.filter((x) => x !== d))}
                        className="hover:text-red-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={handleAnalyzeMenu}
                  className="underline font-semibold shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={loading || (pages.length === 0 && manualDishes.length === 0 && manualInput.trim().length === 0)}
              onClick={handleAnalyzeMenu}
              className="btn-huly-primary w-full py-3 px-4 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <HulyDotsLoader />
                  <span>{LOADING_MESSAGES[loadingStep]}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Analyze Menu &amp; Find Best Choices</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Right: Goal Filters, Budget & "What's the Best Choice for You?" */}
        <div className="lg:col-span-7 space-y-4">
          <div className="saas-card saas-card-static rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg text-[#18181B] dark:text-white">
                  What&apos;s the Best Choice for You?
                </h2>
                <p className="text-xs text-[#71717A] dark:text-zinc-400">
                  Tailored to {profile.dietaryPreference} · {profile.fitnessGoal} · ~{remainingCals} kcal remaining today
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-[#52525B] dark:text-zinc-300">
                  Max Budget (₹):
                </label>
                <div className="relative w-28">
                  <IndianRupee className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min={0}
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    placeholder="e.g. 150"
                    className="w-full rounded-xl border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] pl-7 pr-2.5 py-1.5 text-xs text-[#18181B] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#B5E48C]/50"
                  />
                </div>
              </div>
            </div>

            {/* Budget Quick Presets */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-zinc-500 dark:text-zinc-400 mr-1">Quick budget:</span>
              {['100', '150', '250', '500'].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBudgetInput(budgetInput === amt ? '' : amt)}
                  className={`px-2.5 py-1 rounded-full border text-xs font-medium transition-colors ${
                    budgetInput === amt
                      ? 'bg-[#B5E48C]/25 border-[#3E7419] dark:border-[#B5E48C] text-[#14200D] dark:text-[#D8F3B0]'
                      : 'border-[#E4E4E7] dark:border-white/[0.1] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  ≤ ₹{amt}
                </button>
              ))}
              {budgetInput && (
                <button
                  type="button"
                  onClick={() => setBudgetInput('')}
                  className="text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-white ml-1"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Selectable Filters (compact by default, expandable) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#52525B] dark:text-zinc-300">
                  <Filter className="w-3.5 h-3.5 text-[#3E7419] dark:text-[#B5E48C]" />
                  <span>Priorities</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllFilters((s) => !s)}
                  className="text-[11px] font-semibold text-[#3E7419] dark:text-[#B5E48C] hover:underline"
                >
                  {showAllFilters ? 'Show fewer' : `All ${MENU_FILTERS.length} filters`}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(showAllFilters ? MENU_FILTERS : MENU_FILTERS.slice(0, 5)).map((f) => {
                  const active = selectedFilters.includes(f.key);
                  return (
                    <motion.button
                      key={f.key}
                      type="button"
                      whileTap={{ scale: 0.95 }}
                      onClick={() => toggleFilter(f.key)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                        active
                          ? 'bg-[#3E7419] dark:bg-[#B5E48C] text-white dark:text-[#09090C] border-transparent shadow-[0_2px_10px_-2px_rgba(181,228,140,0.45)]'
                          : 'bg-[#F4F4F5] dark:bg-white/[0.04] border-[#E4E4E7] dark:border-white/[0.1] text-[#3F3F46] dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {f.label}
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {dishes.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E4E4E7] dark:border-white/[0.12] p-6 text-center space-y-1.5">
                <Utensils className="w-6 h-6 mx-auto text-[#3E7419] dark:text-[#B5E48C]" />
                <p className="text-sm font-medium text-[#18181B] dark:text-white">
                  Scan a menu to unlock personalized dish picks
                </p>
                <p className="text-xs text-[#71717A] dark:text-zinc-400">
                  We only recommend dishes actually present on your uploaded menu.
                </p>
              </div>
            ) : (
              <>
                {analysis.budgetExcludedCount > 0 && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
                    Filtered out {analysis.budgetExcludedCount} dish(es) above ₹{maxBudgetInr}.
                  </p>
                )}

                {analysis.recommendations.length === 0 ? (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
                    No extracted dishes matched all active filters &amp; budget. Try increasing your budget or clearing a filter.
                  </div>
                ) : (
                  <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {(showAllRecs
                      ? analysis.recommendations
                      : analysis.recommendations.slice(0, 2)
                    ).map((rec, idx) => (
                      <motion.div
                        key={rec.categoryKey}
                        initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }}
                        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                        transition={{ duration: 0.28, delay: idx * 0.05 }}
                        className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] bg-[#FAF9F7] dark:bg-white/[0.03] hover:border-[#B5E48C]/50 hover:-translate-y-0.5 transition-all p-4 flex flex-col justify-between gap-3 shadow-sm"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#B5E48C]/25 text-[#2E5813] dark:text-[#D8F3B0]">
                              <span>{rec.badge}</span>
                              <span>{rec.title}</span>
                            </span>
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-200/80 dark:bg-white/[0.08] text-zinc-700 dark:text-zinc-300">
                              {rec.dish.nutritionSource === 'restaurant_verified'
                                ? 'Verified'
                                : 'Estimated'}
                            </span>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="font-display font-bold text-sm text-[#18181B] dark:text-white">
                              {rec.dish.name}
                            </h3>
                            {rec.dish.priceInr !== null && (
                              <span className="text-xs font-mono font-semibold text-[#3E7419] dark:text-[#B5E48C]">
                                ₹{rec.dish.priceInr}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2 text-[11px] font-mono text-[#52525B] dark:text-zinc-300">
                            <span>{rec.dish.calories ?? 'N/A'} kcal</span>
                            <span>·</span>
                            <span>{rec.dish.proteinG ?? 'N/A'}g protein</span>
                            <span>·</span>
                            <span>{rec.dish.servingSizeLabel}</span>
                          </div>

                          <p className="text-xs text-[#3F3F46] dark:text-zinc-300">{rec.reason}</p>

                          {rec.tradeOffs.length > 0 && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300">
                              Trade-off: {rec.tradeOffs[0]}
                            </p>
                          )}

                          {rec.allergenWarnings.length > 0 && (
                            <p className="text-[11px] text-red-700 dark:text-red-300 flex items-start gap-1">
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{rec.allergenWarnings[0]}</span>
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setConfirmDish({ dish: rec.dish, multiplier: 1 })}
                          className="btn-huly-glass w-full py-2 px-3 rounded-lg text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add to Food Log</span>
                        </button>
                      </motion.div>
                    ))}
                  </div>
                  {analysis.recommendations.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setShowAllRecs((s) => !s)}
                      className="btn-huly-glass w-full py-2 rounded-xl text-xs font-semibold text-[#3E7419] dark:text-[#B5E48C]"
                    >
                      {showAllRecs
                        ? 'Show top 2 picks'
                        : `View all ${analysis.recommendations.length} personalized picks`}
                    </button>
                  )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Extracted Menu Items (Editable) + Side-by-Side Dish Comparison */}
      {dishes.length > 0 && (
        <div className="space-y-6">
          <div className="saas-card saas-card-static rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-base text-[#18181B] dark:text-white">
                  Extracted Menu Items ({analysis.filtered.length} shown of {dishes.length})
                </h3>
                <p className="text-xs text-[#71717A] dark:text-zinc-400">
                  {scanResult?.disclaimer}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAllDishes(true);
                    setEditDishesMode((e) => !e);
                  }}
                  className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-semibold"
                >
                  {editDishesMode ? 'Done Editing' : 'Edit Dishes'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllDishes((s) => !s)}
                  className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-semibold text-[#3E7419] dark:text-[#B5E48C]"
                >
                  {showAllDishes ? 'Collapse Table' : 'Show Full Menu Table'}
                </button>
              </div>
            </div>

            {showAllDishes && (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E4E4E7] dark:border-white/[0.1] text-[#71717A] dark:text-zinc-400">
                    <th className="py-2 pr-2">Compare</th>
                    <th className="py-2 pr-3">Dish</th>
                    <th className="py-2 pr-3">Diet</th>
                    <th className="py-2 pr-3">Price (₹)</th>
                    <th className="py-2 pr-3">Serving (g)</th>
                    <th className="py-2 pr-3">Calories</th>
                    <th className="py-2 pr-3">Protein (g)</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]/70 dark:divide-white/[0.06]">
                  {analysis.filtered.map(({ dish, hasUserAllergyConflict }) => {
                    const checked = compareIds.includes(dish.id);
                    return (
                      <tr key={dish.id} className="hover:bg-zinc-50 dark:hover:bg-white/[0.02]">
                        <td className="py-2.5 pr-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCompareIds((prev) =>
                                prev.includes(dish.id)
                                  ? prev.filter((id) => id !== dish.id)
                                  : [...prev, dish.id]
                              )
                            }
                            className="rounded border-zinc-300 dark:border-zinc-600 accent-[#3E7419]"
                          />
                        </td>
                        <td className="py-2.5 pr-3 min-w-[170px]">
                          {editDishesMode ? (
                            <input
                              type="text"
                              value={dish.name}
                              onChange={(e) => updateDishField(dish.id, 'name', e.target.value)}
                              className="w-full rounded-lg border border-zinc-300 dark:border-white/[0.15] bg-white dark:bg-[#121216] px-2 py-1 font-semibold text-[#18181B] dark:text-white"
                            />
                          ) : (
                            <span className="font-semibold text-[#18181B] dark:text-white block">
                              {dish.name}
                            </span>
                          )}
                          {hasUserAllergyConflict && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-red-600 dark:text-red-400 font-medium">
                              <AlertTriangle className="w-3 h-3" /> Allergy warning
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          {editDishesMode ? (
                            <select
                              value={dish.dietaryClass}
                              onChange={(e) =>
                                updateDishField(
                                  dish.id,
                                  'dietaryClass',
                                  e.target.value as MenuDietaryClass
                                )
                              }
                              className="rounded-lg border border-zinc-300 dark:border-white/[0.15] bg-white dark:bg-[#121216] px-1.5 py-1 text-[11px] text-[#18181B] dark:text-zinc-200"
                            >
                              <option value="Vegetarian">Veg</option>
                              <option value="Eggetarian">Egg</option>
                              <option value="Non-Vegetarian">Non-Veg</option>
                              <option value="Unknown">Unknown</option>
                            </select>
                          ) : (
                            <span className="text-[11px] text-[#52525B] dark:text-zinc-300">
                              {dish.dietaryClass === 'Vegetarian'
                                ? 'Veg'
                                : dish.dietaryClass === 'Eggetarian'
                                  ? 'Egg'
                                  : dish.dietaryClass === 'Non-Vegetarian'
                                    ? 'Non-Veg'
                                    : 'Unknown'}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 w-20 font-mono text-[#18181B] dark:text-zinc-200">
                          {editDishesMode ? (
                            <input
                              type="number"
                              value={dish.priceInr ?? ''}
                              placeholder="N/A"
                              onChange={(e) =>
                                updateDishField(
                                  dish.id,
                                  'priceInr',
                                  e.target.value === '' ? null : Number(e.target.value)
                                )
                              }
                              className="w-16 rounded-lg border border-zinc-300 dark:border-white/[0.15] bg-white dark:bg-[#121216] px-2 py-1 text-xs font-mono text-[#18181B] dark:text-white"
                            />
                          ) : dish.priceInr !== null ? (
                            `₹${dish.priceInr}`
                          ) : (
                            'N/A'
                          )}
                        </td>
                        <td className="py-2.5 pr-3 w-20 font-mono text-[#18181B] dark:text-zinc-200">
                          {editDishesMode ? (
                            <input
                              type="number"
                              value={dish.servingGrams}
                              onChange={(e) =>
                                updateDishField(
                                  dish.id,
                                  'servingGrams',
                                  Math.max(10, Number(e.target.value) || 100)
                                )
                              }
                              className="w-16 rounded-lg border border-zinc-300 dark:border-white/[0.15] bg-white dark:bg-[#121216] px-2 py-1 text-xs font-mono text-[#18181B] dark:text-white"
                            />
                          ) : (
                            `${dish.servingGrams}g`
                          )}
                        </td>
                        <td className="py-2.5 pr-3 w-20 font-mono text-[#18181B] dark:text-zinc-200">
                          {editDishesMode ? (
                            <input
                              type="number"
                              value={dish.calories ?? ''}
                              placeholder="N/A"
                              onChange={(e) =>
                                updateDishField(
                                  dish.id,
                                  'calories',
                                  e.target.value === '' ? null : Number(e.target.value)
                                )
                              }
                              className="w-16 rounded-lg border border-zinc-300 dark:border-white/[0.15] bg-white dark:bg-[#121216] px-2 py-1 text-xs font-mono text-[#18181B] dark:text-white"
                            />
                          ) : dish.calories !== null ? (
                            `${dish.calories}`
                          ) : (
                            'N/A'
                          )}
                        </td>
                        <td className="py-2.5 pr-3 w-20 font-mono text-[#18181B] dark:text-zinc-200">
                          {editDishesMode ? (
                            <input
                              type="number"
                              value={dish.proteinG ?? ''}
                              placeholder="N/A"
                              onChange={(e) =>
                                updateDishField(
                                  dish.id,
                                  'proteinG',
                                  e.target.value === '' ? null : Number(e.target.value)
                                )
                              }
                              className="w-16 rounded-lg border border-zinc-300 dark:border-white/[0.15] bg-white dark:bg-[#121216] px-2 py-1 text-xs font-mono text-[#18181B] dark:text-white"
                            />
                          ) : dish.proteinG !== null ? (
                            `${dish.proteinG}g`
                          ) : (
                            'N/A'
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300">
                            {dish.nutritionSource === 'restaurant_verified' ? 'Verified' : 'Estimated'}
                          </span>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDish({ dish, multiplier: 1 })}
                            className="px-2.5 py-1 rounded-lg bg-[#B5E48C]/20 text-[#2E5813] dark:text-[#D8F3B0] font-semibold hover:bg-[#B5E48C]/35"
                          >
                            + Log
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${dish.name}`}
                            onClick={() => setDishes((prev) => prev.filter((d) => d.id !== dish.id))}
                            className="p-1 text-zinc-400 hover:text-red-500"
                          >
                            <Trash2 className="w-3.5 h-3.5 inline" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </div>

          {/* Side-by-Side Dish Comparison */}
          {comparedDishes.length >= 2 && (
            <div className="saas-card saas-card-static rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#3E7419] dark:text-[#B5E48C]" />
                <h3 className="font-display font-bold text-base text-[#18181B] dark:text-white">
                  Side-by-Side Dish Comparison ({comparedDishes.length} selected)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E4E7] dark:border-white/[0.1] text-[#71717A] dark:text-zinc-400">
                      <th className="py-2 pr-4">Metric</th>
                      {comparedDishes.map((d) => (
                        <th key={d.id} className="py-2 pr-4 font-semibold text-[#18181B] dark:text-white">
                          {d.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E4E7]/70 dark:divide-white/[0.06]">
                    {[
                      { label: 'Price (₹)', get: (d: RestaurantMenuDish) => (d.priceInr !== null ? `₹${d.priceInr}` : 'N/A') },
                      { label: 'Serving Size', get: (d: RestaurantMenuDish) => `${d.servingSizeLabel} (${d.servingGrams}g)` },
                      { label: 'Calories', get: (d: RestaurantMenuDish) => (d.calories !== null ? `${d.calories} kcal` : 'N/A') },
                      { label: 'Protein', get: (d: RestaurantMenuDish) => (d.proteinG !== null ? `${d.proteinG} g` : 'N/A') },
                      { label: 'Carbs', get: (d: RestaurantMenuDish) => (d.carbsG !== null ? `${d.carbsG} g` : 'N/A') },
                      { label: 'Total Fat', get: (d: RestaurantMenuDish) => (d.fatG !== null ? `${d.fatG} g` : 'N/A') },
                      { label: 'Fibre', get: (d: RestaurantMenuDish) => (d.fiberG !== null ? `${d.fiberG} g` : 'N/A') },
                      { label: 'Sugar', get: (d: RestaurantMenuDish) => (d.sugarG !== null ? `${d.sugarG} g` : 'N/A') },
                      { label: 'Sodium', get: (d: RestaurantMenuDish) => (d.sodiumMg !== null ? `${d.sodiumMg} mg` : 'N/A') },
                      {
                        label: 'Potential Allergens',
                        get: (d: RestaurantMenuDish) =>
                          d.potentialAllergens.length > 0 ? d.potentialAllergens.join(', ') : 'Unverified (check with staff)',
                      },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="py-2 pr-4 font-medium text-[#52525B] dark:text-zinc-300">
                          {row.label}
                        </td>
                        {comparedDishes.map((d) => (
                          <td key={d.id} className="py-2 pr-4 font-mono text-[#18181B] dark:text-zinc-100">
                            {row.get(d)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Serving Size Confirmation Modal for Add to Food Log */}
      <AnimatePresence>
      {confirmDish && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="saas-card saas-card-static rounded-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#18181B] dark:text-white">
                Confirm Serving Size
              </h3>
              <button
                type="button"
                onClick={() => setConfirmDish(null)}
                className="text-zinc-400 hover:text-zinc-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#52525B] dark:text-zinc-300">
              Logging <strong>{confirmDish.dish.name}</strong> ({confirmDish.dish.servingSizeLabel}, ~{confirmDish.dish.servingGrams}g per serving).
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Portion Multiplier
                </label>
                <select
                  value={confirmDish.multiplier}
                  onChange={(e) =>
                    setConfirmDish({ ...confirmDish, multiplier: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-3 py-2 text-xs text-[#18181B] dark:text-white"
                >
                  <option value={0.5}>0.5x (Half serving)</option>
                  <option value={1}>1x (Standard serving)</option>
                  <option value={1.5}>1.5x (Large serving)</option>
                  <option value={2}>2x (Double serving)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500 mb-1">
                  Meal Type
                </label>
                <select
                  value={mealType}
                  onChange={(e) => setMealType(e.target.value as MealType)}
                  className="w-full rounded-xl border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-3 py-2 text-xs text-[#18181B] dark:text-white"
                >
                  <option value="Breakfast">Breakfast</option>
                  <option value="Lunch">Lunch</option>
                  <option value="Dinner">Dinner</option>
                  <option value="Snack">Snack</option>
                </select>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                onClick={() => setConfirmDish(null)}
                className="btn-huly-glass px-4 py-2 rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLogDish}
                className="btn-huly-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Add to Food Log</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
