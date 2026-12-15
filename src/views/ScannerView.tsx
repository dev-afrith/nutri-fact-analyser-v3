import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Camera,
  ChefHat,
  FileText,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { HulyDotsLoader } from '../components/motion/AnimatedPrimitives';
import { RollingNumber } from '../components/motion/RollingNumber';
import { LiveTypewriterSkeleton } from '../components/scanner/LiveTypewriterSkeleton';
import { ProductComparisonScanner } from '../components/scanner/ProductComparisonScanner';
import { RestaurantMenuScanner } from '../components/scanner/RestaurantMenuScanner';
import { useToast } from '../components/ui/ToastProvider';
import { scanFoodImage } from '../services/geminiService';
import { compressImageForScan } from '../utils/imageCompressor';
import {
  evaluateFoodAllergens,
  generateSmartReplacements,
  round1,
} from '../services/nutritionEngine';
import {
  DailyTotals,
  FoodItem,
  MealType,
  NutritionTargets,
  ScanResponse,
  ScannedFoodItem,
  UserProfile,
} from '../types/nutrition';

interface ScannerViewProps {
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
}

const SAMPLE_THALI_URL = '/src/assets/images/scanner_meal_preview_1797217755536.jpg';

const SCAN_PARTICLES = [
  { left: '16%', top: '76%', dur: '2.8s', delay: '0s', px: '8px' },
  { left: '34%', top: '84%', dur: '3.2s', delay: '0.4s', px: '-10px' },
  { left: '52%', top: '72%', dur: '2.6s', delay: '0.9s', px: '12px' },
  { left: '70%', top: '80%', dur: '3.1s', delay: '0.2s', px: '-8px' },
  { left: '84%', top: '74%', dur: '2.9s', delay: '0.7s', px: '6px' },
  { left: '26%', top: '62%', dur: '3.4s', delay: '1.1s', px: '-12px' },
  { left: '62%', top: '66%', dur: '2.7s', delay: '1.4s', px: '10px' },
];

export function ScannerView({
  profile,
  targets,
  todayTotals,
  foodPool,
  onLogFood,
  onInspectReplacement,
}: ScannerViewProps) {
  const { toast } = useToast();
  const [scanMode, setScanMode] = useState<'meal' | 'label' | 'menu' | 'compare'>('meal');
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [scanResult, setScanResult] = useState<ScanResponse | null>(null);
  const [editableItems, setEditableItems] = useState<ScannedFoodItem[]>([]);
  const [mealType, setMealType] = useState<MealType>('Lunch');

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
    return () => {
      stopWebcam();
    };
  }, []);

  const readImageFile = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    setError('');
    try {
      const targetDim = scanMode === 'label' ? 960 : 640;
      const targetQual = scanMode === 'label' ? 0.82 : 0.76;
      const compressed = await compressImageForScan(file, targetDim, targetQual);
      setImagePreview(compressed.dataUrl);
      setImageMime(compressed.mimeType);
      setScanResult(null);
      setEditableItems([]);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImagePreview(reader.result);
          setImageMime(file.type || 'image/jpeg');
          setScanResult(null);
          setEditableItems([]);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const startWebcam = async () => {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setWebcamActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setError('Camera permission denied or webcam unavailable. Upload a photo or use mobile camera capture instead.');
    }
  };

  const captureWebcamFrame = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1024;
    canvas.height = video.videoHeight || 768;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setImagePreview(dataUrl);
    setImageMime('image/jpeg');
    setScanResult(null);
    setEditableItems([]);
    stopWebcam();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) readImageFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) readImageFile(file);
  };

  const loadSampleThaliPhoto = async () => {
    setError('');
    try {
      const res = await fetch(SAMPLE_THALI_URL);
      const blob = await res.blob();
      const compressed = await compressImageForScan(blob, 640, 0.76);
      setScanMode('meal');
      setImagePreview(compressed.dataUrl);
      setImageMime(compressed.mimeType);
      setScanResult(null);
      setEditableItems([]);
    } catch {
      setError('Could not load sample meal image.');
    }
  };

  const handleAnalyze = async () => {
    if (!imagePreview) return;
    setLoading(true);
    setError('');
    try {
      let readyPayload = imagePreview;
      let readyMime = imageMime;
      // Avoid redundant re-encoding when image is already a compact compressed JPEG
      const alreadyCompactJpeg =
        readyPayload.startsWith('data:image/jpeg') && readyPayload.length < 300_000;
      if (!alreadyCompactJpeg) {
        try {
          const targetDim = scanMode === 'label' ? 960 : 640;
          const targetQual = scanMode === 'label' ? 0.82 : 0.76;
          const compressed = await compressImageForScan(imagePreview, targetDim, targetQual);
          readyPayload = compressed.dataUrl;
          readyMime = compressed.mimeType;
        } catch {
          // fallback to existing imagePreview
        }
      }

      const result = await scanFoodImage({
        imageBase64: readyPayload,
        mimeType: readyMime,
        mode: scanMode === 'label' ? 'label' : 'meal',
        userAllergies: profile.allergies,
      });
      setScanResult(result);
      setEditableItems(result.items);

      const flaggedWarnings = result.items
        .map((item) => {
          const evalRes = evaluateFoodAllergens(
            scannedItemToFoodItem(item, result.rawLabelText),
            profile.allergies
          );
          return evalRes.status === 'warning'
            ? {
                food: item.name,
                allergens: Array.from(
                  new Set(evalRes.matchedUserAllergens.map((m) => m.allergen))
                ),
              }
            : null;
        })
        .filter((x): x is { food: string; allergens: string[] } => x !== null);

      if (flaggedWarnings.length > 0) {
        const summaryText = flaggedWarnings
          .map((w) => `${w.food} (${w.allergens.join(', ')})`)
          .join(' · ');
        toast({
          title: 'Allergy Warning Detected!',
          description: `Matched your saved allergies: ${summaryText}`,
          variant: 'error',
          durationMs: 7000,
        });
      } else {
        toast({
          title: `Recognized ${result.items.length} ${result.items.length === 1 ? 'item' : 'items'}`,
          description: 'Review and adjust gram weights before confirming.',
          variant: 'success',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze image.';
      setError(msg);
      toast({ title: 'Scan failed', description: msg, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const updateItemField = (
    id: string,
    field: 'name' | 'estimatedGrams',
    value: string | number
  ) => {
    setEditableItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const removeItem = (id: string) => {
    setEditableItems((prev) => prev.filter((item) => item.id !== id));
  };

  const scannedItemToFoodItem = (
    item: ScannedFoodItem,
    rawLabelTextFallback?: string
  ): FoodItem & { isIngredientDataComplete: boolean } => {
    const combinedIngredients = [item.ingredientsText, rawLabelTextFallback ?? scanResult?.rawLabelText]
      .filter((s): s is string => Boolean(s && s.trim()))
      .join(' ')
      .trim();

    return {
      id: item.id,
      name: item.name,
      category: scanMode === 'label' ? 'Packaged Label Scan' : 'Scanned Meal',
      source: 'AI Scan',
      nutrientsPer100g: {
        calories: item.caloriesPer100g,
        proteinG: item.proteinPer100g,
        carbsG: item.carbsPer100g,
        fatG: item.fatPer100g,
        fiberG: item.fiberPer100g,
        ironMg: item.ironPer100g,
        calciumMg: item.calciumPer100g,
        vitaminB12Mcg: item.vitaminB12Per100g,
        vitaminDMcg: item.vitaminDPer100g,
        potassiumMg: item.potassiumPer100g,
        vitaminCMg: item.vitaminCPer100g,
      },
      servings: [
        { unit: 'serving', label: `${item.estimatedGrams}g (${item.servingUnit})`, grams: item.estimatedGrams },
      ],
      dietaryTags: [profile.dietaryPreference],
      ingredientsText: combinedIngredients || null,
      knownAllergens: item.potentialAllergens || [],
      subComponents: item.subComponents || [],
      isIngredientDataComplete: item.isIngredientDataComplete,
    };
  };

  const handleLogAllItems = () => {
    if (editableItems.length === 0) return;
    let totalKcal = 0;
    const warnedNames: string[] = [];
    for (const item of editableItems) {
      const food = scannedItemToFoodItem(item);
      const evalRes = evaluateFoodAllergens(food, profile.allergies);
      if (evalRes.status === 'warning') {
        warnedNames.push(item.name);
      }
      const g = Math.max(1, item.estimatedGrams);
      totalKcal += Math.round((item.caloriesPer100g * g) / 100);
      onLogFood(food, g, `${g}g (${item.servingUnit})`, mealType, evalRes.status);
    }
    toast({
      title:
        warnedNames.length > 0
          ? `Logged ${editableItems.length} items with allergy alert`
          : `Logged ${editableItems.length} ${editableItems.length === 1 ? 'item' : 'items'} to ${mealType}`,
      description:
        warnedNames.length > 0
          ? `Warning: ${warnedNames.join(', ')} matched your profile allergies (${totalKcal} kcal).`
          : `Added ${totalKcal} kcal to today's daily intake.`,
      variant: warnedNames.length > 0 ? 'warning' : 'success',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Animated Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-xl text-zinc-900 dark:text-white tracking-tight">
            AI Food Image &amp; Nutrition Label Scanner
          </h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
            Detects regional dishes (Dosa, Sambar, Dal, Paneer, Ragi) and packaged Nutrition Facts panels.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 p-1 bg-white/80 dark:bg-white/[0.04] backdrop-blur-md border border-zinc-200/80 dark:border-white/[0.08] rounded-xl self-start max-w-full">
          {(
            [
              { key: 'meal', label: 'Meal Photo', Icon: ImageIcon },
              { key: 'label', label: 'Nutrition Label', Icon: FileText },
              { key: 'menu', label: 'Restaurant Menu', Icon: ChefHat },
              { key: 'compare', label: 'Compare Products', Icon: Scale },
            ] as const
          ).map(({ key, label, Icon }) => {
            const active = scanMode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  if (key === 'menu' || key === 'compare') {
                    stopWebcam();
                  }
                  setScanMode(key);
                }}
                className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                  active
                    ? 'text-[#14200D]'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="scanner-mode-pill"
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-[0_0_16px_-2px_rgba(181,228,140,0.6)]"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {scanMode === 'menu' && (
          <motion.div
            key="tab-menu"
            initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
            transition={{ duration: 0.22 }}
          >
            <RestaurantMenuScanner
              profile={profile}
              targets={targets}
              todayTotals={todayTotals}
              foodPool={foodPool}
              onLogFood={onLogFood}
            />
          </motion.div>
        )}

        {scanMode === 'compare' && (
          <motion.div
            key="tab-compare"
            initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
            transition={{ duration: 0.22 }}
          >
            <ProductComparisonScanner
              profile={profile}
              targets={targets}
              todayTotals={todayTotals}
              onLogFood={onLogFood}
            />
          </motion.div>
        )}

        {(scanMode === 'meal' || scanMode === 'label') && (
          <motion.div
            key="tab-meal-label"
            initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
            transition={{ duration: 0.22 }}
          >
      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Futuristic Capture Studio */}
        <div className="lg:col-span-5 saas-card rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <input
              ref={mobileCamInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFileChange}
              className="hidden"
            />

            {webcamActive ? (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] border border-[#B5E48C]/35 shadow-[0_0_32px_-8px_rgba(181,228,140,0.45)]">
                  <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                  {/* Live Viewfinder HUD Corners */}
                  <div className="pointer-events-none absolute inset-4">
                    <span className="ai-scan-corner absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-[#B5E48C] rounded-tl-lg" />
                    <span className="ai-scan-corner absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-[#B5E48C] rounded-tr-lg" />
                    <span className="ai-scan-corner absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-[#B5E48C] rounded-bl-lg" />
                    <span className="ai-scan-corner absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-[#B5E48C] rounded-br-lg" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={captureWebcamFrame}
                    className="btn-huly-primary flex-1 py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capture Frame</span>
                  </button>
                  <button
                    type="button"
                    onClick={stopWebcam}
                    className="btn-huly-glass px-4 py-2.5 rounded-xl text-sm font-medium"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : imagePreview ? (
              <div className="space-y-4">
                {/* SIGNATURE FUTURISTIC AI SCANNER FRAME */}
                <div
                  className={`relative p-[2px] rounded-2xl overflow-hidden transition-shadow duration-500 ${
                    loading
                      ? 'shadow-[0_0_45px_-6px_rgba(56,189,248,0.75),0_0_24px_-4px_rgba(139,92,246,0.65)]'
                      : 'shadow-[0_0_28px_-10px_rgba(99,102,241,0.5)]'
                  }`}
                >
                  {/* Animated Orbiting Conic Glowing Border */}
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute -inset-[100%] ${
                      loading ? 'ai-scan-orbit opacity-100' : 'opacity-55'
                    }`}
                    style={{
                      background: loading
                        ? 'conic-gradient(from 0deg, transparent 0deg, #38BDF8 65deg, #6366F1 135deg, #A855F7 200deg, transparent 275deg, #60A5FA 340deg)'
                        : 'linear-gradient(135deg, rgba(56,189,248,0.55), rgba(99,102,241,0.45), rgba(168,85,247,0.5))',
                    }}
                  />

                  <div className="relative rounded-[14px] overflow-hidden bg-[#07080D] aspect-[4/3]">
                    <img
                      src={imagePreview}
                      alt="Selected meal or nutrition label preview"
                      className={`w-full h-full object-cover transition-all duration-500 ${
                        loading ? 'brightness-[0.82] contrast-[1.06] scale-[1.02]' : ''
                      }`}
                    />

                    {/* Subtle Futuristic Grid Overlay While Scanning */}
                    {loading && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-30"
                        style={{
                          backgroundImage:
                            'linear-gradient(rgba(56,189,248,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(56,189,248,0.35) 1px, transparent 1px)',
                          backgroundSize: '28px 28px',
                        }}
                      />
                    )}

                    {/* Illuminated Corner Brackets */}
                    <div className="pointer-events-none absolute inset-3">
                      <span
                        className={`absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 rounded-tl-lg transition-colors ${
                          loading ? 'ai-scan-corner border-[#D8F3B0]' : 'border-[#B5E48C]/75'
                        }`}
                      />
                      <span
                        className={`absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 rounded-tr-lg transition-colors ${
                          loading ? 'ai-scan-corner border-[#D8F3B0]' : 'border-[#B5E48C]/75'
                        }`}
                      />
                      <span
                        className={`absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 rounded-bl-lg transition-colors ${
                          loading ? 'ai-scan-corner border-[#B5E48C]' : 'border-[#A3D977]/75'
                        }`}
                      />
                      <span
                        className={`absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 rounded-br-lg transition-colors ${
                          loading ? 'ai-scan-corner border-[#B5E48C]' : 'border-[#A3D977]/75'
                        }`}
                      />
                    </div>

                    {/* Moving Pistachio Green Scanning Laser Beam */}
                    {loading && (
                      <div
                        aria-hidden="true"
                        className="ai-scan-beam pointer-events-none absolute inset-x-0 h-20 -translate-y-1/2"
                      >
                        {/* Ambient Trailing Light Curtain */}
                        <div
                          className="absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(180deg, rgba(181,228,140,0) 0%, rgba(216,243,176,0.28) 42%, rgba(181,228,140,0.5) 50%, rgba(163,217,119,0.18) 65%, rgba(163,217,119,0) 100%)',
                          }}
                        />
                        {/* Razor-Sharp Glowing Laser Line */}
                        <div className="absolute top-1/2 inset-x-0 h-[2px] -translate-y-1/2 bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_16px_3px_rgba(181,228,140,0.95),0_0_28px_6px_rgba(216,243,176,0.8)]" />
                      </div>
                    )}

                    {/* Floating Scanning Data Particles */}
                    {loading &&
                      SCAN_PARTICLES.map((p, idx) => (
                        <span
                          key={idx}
                          aria-hidden="true"
                          className="huly-particle pointer-events-none absolute w-1.5 h-1.5 rounded-full bg-[#D8F3B0] shadow-[0_0_10px_rgba(181,228,140,1)]"
                          style={
                            {
                              left: p.left,
                              top: p.top,
                              '--dur': p.dur,
                              '--delay': p.delay,
                              '--px': p.px,
                            } as React.CSSProperties
                          }
                        />
                      ))}

                    {/* Futuristic AI Processing HUD Indicator */}
                    <AnimatePresence>
                      {loading && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 8 }}
                          className="absolute inset-x-3 bottom-3 rounded-xl bg-[#0E0C10]/85 backdrop-blur-md border border-[#B5E48C]/35 px-3.5 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.65)]"
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#D8F3B0]">
                            <span className="inline-flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-[#B5E48C]" />
                              <span>AI Vision Scanning</span>
                            </span>
                            <HulyDotsLoader size="sm" />
                          </div>
                          <div className="mt-2 w-full h-1 rounded-full bg-white/10 overflow-hidden relative">
                            <div className="ai-scan-progress-bar absolute inset-y-0 w-2/5 rounded-full bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977]" />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Clear Button */}
                    {!loading && (
                      <button
                        type="button"
                        onClick={() => {
                          setImagePreview(null);
                          setScanResult(null);
                          setEditableItems([]);
                        }}
                        className="absolute top-3 right-3 p-1.5 rounded-lg bg-black/65 backdrop-blur-md border border-white/15 text-white hover:bg-black/85 transition-colors"
                        aria-label="Clear image"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleAnalyze}
                  className="btn-huly-primary w-full py-3 px-4 rounded-xl disabled:opacity-75 text-sm font-semibold flex items-center justify-center gap-2"
                >
                  {loading ? (
                    <HulyDotsLoader label="Analyzing with Gemini Vision" />
                  ) : (
                    <>
                      <RefreshCw className="w-4 h-4" />
                      <span>Analyze {scanMode === 'label' ? 'Nutrition Label' : 'Meal Photo'}</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-2xl p-7 text-center transition-all duration-200 ${
                  dragActive
                    ? 'border-[#B5E48C] bg-[#B5E48C]/15 shadow-[0_0_32px_-8px_rgba(181,228,140,0.45)]'
                    : 'border-zinc-300/80 dark:border-white/[0.12] bg-zinc-50/70 dark:bg-white/[0.02] hover:border-[#B5E48C]/50'
                }`}
              >
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D8F3B0]/25 via-[#B5E48C]/25 to-[#A3D977]/25 border border-[#B5E48C]/35 shadow-[0_0_24px_-6px_rgba(181,228,140,0.4)] flex items-center justify-center mx-auto mb-3.5">
                  <Camera className="w-5 h-5 text-[#2E5813] dark:text-[#B5E48C]" />
                </div>
                <div className="text-sm font-semibold text-zinc-900 dark:text-white mb-1">
                  Drop a {scanMode === 'label' ? 'packaged label' : 'meal photo'} or capture live
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-5 max-w-xs mx-auto">
                  Overhead daylight photos give the clearest sub-component and gram-weight estimates.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-huly-primary py-2.5 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload Image</span>
                  </button>
                  <button
                    type="button"
                    onClick={startWebcam}
                    className="btn-huly-glass py-2.5 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Video className="w-3.5 h-3.5 text-[#2E5813] dark:text-[#B5E48C]" />
                    <span>Live Webcam</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => mobileCamInputRef.current?.click()}
                    className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white underline underline-offset-2"
                  >
                    Mobile Camera
                  </button>
                  <span className="text-zinc-300 dark:text-zinc-700">·</span>
                  <button
                    type="button"
                    onClick={loadSampleThaliPhoto}
                    className="text-[#2E5813] dark:text-[#B5E48C] font-semibold hover:underline"
                  >
                    Try Sample Thali Photo
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Right Review & Edit Panel */}
        <div className="lg:col-span-7 saas-card rounded-2xl p-6">
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div
                key="typewriter-skeleton"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <LiveTypewriterSkeleton />
              </motion.div>
            ) : !scanResult ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="py-16 flex flex-col items-center justify-center text-center max-w-md mx-auto"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#B5E48C]/15 border border-[#B5E48C]/35 flex items-center justify-center mb-3.5">
                  <ImageIcon className="w-5 h-5 text-[#2E5813] dark:text-[#B5E48C]" />
                </div>
                <div className="text-sm font-semibold text-zinc-900 dark:text-white mb-1.5">
                  Ready for structured nutrition extraction
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Upload a meal photo, open your live camera, or select{' '}
                  <strong className="text-zinc-900 dark:text-zinc-200">Try Sample Thali Photo</strong>. Every recognized dish can be edited by name and gram weight before logging.
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="results"
                initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-5"
              >
                {/* Header & Confirm Row */}
                <div className="pb-4 border-b border-zinc-200/80 dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                      {scanResult.scanType === 'label' ? 'Nutrition Label Scan' : 'Meal Photo Recognition'} · Confidence{' '}
                      <span className="font-mono font-semibold text-[#2E5813] dark:text-[#D8F3B0] tabular-nums">
                        {Math.round(scanResult.confidenceScore)}%
                      </span>
                    </div>
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {scanResult.summary}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={mealType}
                      onChange={(e) => setMealType(e.target.value as MealType)}
                      aria-label="Meal category"
                      className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-white/[0.12] text-xs font-medium text-zinc-800 dark:text-zinc-200 bg-white dark:bg-[#0D101B]"
                    >
                      <option value="Breakfast">Breakfast</option>
                      <option value="Lunch">Lunch</option>
                      <option value="Dinner">Dinner</option>
                      <option value="Snack">Snack</option>
                    </select>
                    <button
                      type="button"
                      disabled={editableItems.length === 0}
                      onClick={handleLogAllItems}
                      className="btn-huly-primary px-4 py-2 rounded-xl disabled:opacity-40 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Confirm &amp; Log All</span>
                    </button>
                  </div>
                </div>

                {/* Top-Level Allergy Warning Banner */}
                {(() => {
                  const activeWarnings = editableItems
                    .map((item) => {
                      const ev = evaluateFoodAllergens(
                        scannedItemToFoodItem(item),
                        profile.allergies
                      );
                      return ev.status === 'warning'
                        ? {
                            foodName: item.name,
                            allergens: Array.from(
                              new Set(ev.matchedUserAllergens.map((m) => m.allergen))
                            ),
                          }
                        : null;
                    })
                    .filter((x): x is { foodName: string; allergens: string[] } => x !== null);

                  if (activeWarnings.length === 0) return null;
                  return (
                    <div
                      role="alert"
                      data-testid="scanner-allergy-banner"
                      className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/45 text-red-700 dark:text-red-200 flex items-start gap-3"
                    >
                      <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                      <div className="text-xs space-y-1">
                        <div className="font-semibold text-sm text-red-800 dark:text-red-100">
                          Allergy Alert: Avoid or Swap Flagged Item{activeWarnings.length > 1 ? 's' : ''}
                        </div>
                        <p className="leading-relaxed">
                          {activeWarnings
                            .map((w) => `${w.foodName} triggers your ${w.allergens.join(', ')} allergy`)
                            .join(' · ')}
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {/* Detected Editable Cards with Smooth Stagger */}
                <div className="space-y-4">
                  {editableItems.map((item, idx) => {
                    const foodObj = scannedItemToFoodItem(item);
                    const evalRes = evaluateFoodAllergens(foodObj, profile.allergies);
                    const grams = Math.max(0, Number(item.estimatedGrams) || 0);
                    const kcal = Math.round((item.caloriesPer100g * grams) / 100);
                    const prot = round1((item.proteinPer100g * grams) / 100);
                    const carbs = round1((item.carbsPer100g * grams) / 100);
                    const fat = round1((item.fatPer100g * grams) / 100);
                    const fiber = round1((item.fiberPer100g * grams) / 100);

                    const swapCheck = generateSmartReplacements(
                      foodObj,
                      grams || 100,
                      profile,
                      targets,
                      todayTotals,
                      foodPool
                    );
                    const needsSwap = swapCheck.triggers.length > 0 && swapCheck.replacements.length > 0;

                    return (
                      <motion.div
                        key={item.id}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.06, duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        className={`p-4 rounded-xl border transition-colors space-y-3 ${
                          evalRes.status === 'warning'
                            ? 'border-red-500/60 bg-red-500/[0.05] dark:bg-red-950/25'
                            : 'border-zinc-200/80 dark:border-white/[0.08] bg-zinc-50/70 dark:bg-white/[0.03] hover:border-[#B5E48C]/40'
                        }`}
                      >
                        {evalRes.status === 'warning' && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-500/15 border border-red-500/40 text-[11px] font-semibold text-red-700 dark:text-red-300">
                            <AlertTriangle className="w-3.5 h-3.5 text-red-500" />
                            <span>
                              Allergy Warning:{' '}
                              {Array.from(
                                new Set(evalRes.matchedUserAllergens.map((m) => m.allergen))
                              ).join(', ')}
                            </span>
                          </div>
                        )}
                        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                          <div className="flex-1">
                            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                              Food Name (Editable)
                            </label>
                            <input
                              type="text"
                              value={item.name}
                              onChange={(e) => updateItemField(item.id, 'name', e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E0C10] border border-zinc-200 dark:border-white/[0.1] text-sm font-medium text-zinc-900 dark:text-white focus:outline-none focus:border-[#B5E48C]"
                            />
                          </div>
                          <div className="w-full sm:w-32">
                            <label className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                              Portion (g)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={2000}
                              value={item.estimatedGrams}
                              onChange={(e) =>
                                updateItemField(item.id, 'estimatedGrams', Number(e.target.value) || 0)
                              }
                              className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#0E0C10] border border-zinc-200 dark:border-white/[0.1] text-sm font-mono tabular-nums text-zinc-900 dark:text-white focus:outline-none focus:border-[#B5E48C]"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            className="p-2 rounded-lg text-zinc-500 hover:text-red-500 hover:bg-red-500/10 self-end transition-colors"
                            aria-label="Remove item"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-xs tabular-nums">
                          <div className="bg-[#B5E48C]/15 rounded-lg border border-[#B5E48C]/35 p-2">
                            <div className="text-[#2E5813] dark:text-[#D8F3B0] text-[11px]">Calories</div>
                            <div className="font-mono font-semibold text-zinc-900 dark:text-white">
                              <RollingNumber value={kcal} suffix=" kcal" />
                            </div>
                          </div>
                          <div className="bg-white dark:bg-[#090B14]/80 rounded-lg border border-zinc-200/80 dark:border-white/[0.07] p-2">
                            <div className="text-zinc-500 dark:text-zinc-400 text-[11px]">Protein</div>
                            <div className="font-mono font-semibold text-emerald-500">
                              <RollingNumber value={prot} decimals={1} suffix="g" />
                            </div>
                          </div>
                          <div className="bg-white dark:bg-[#090B14]/80 rounded-lg border border-zinc-200/80 dark:border-white/[0.07] p-2">
                            <div className="text-zinc-500 dark:text-zinc-400 text-[11px]">Carbs</div>
                            <div className="font-mono font-semibold text-sky-400">
                              <RollingNumber value={carbs} decimals={1} suffix="g" />
                            </div>
                          </div>
                          <div className="bg-white dark:bg-[#090B14]/80 rounded-lg border border-zinc-200/80 dark:border-white/[0.07] p-2">
                            <div className="text-zinc-500 dark:text-zinc-400 text-[11px]">Fat</div>
                            <div className="font-mono font-semibold text-amber-400">
                              <RollingNumber value={fat} decimals={1} suffix="g" />
                            </div>
                          </div>
                          <div className="bg-white dark:bg-[#090B14]/80 rounded-lg border border-zinc-200/80 dark:border-white/[0.07] p-2">
                            <div className="text-zinc-500 dark:text-zinc-400 text-[11px]">Fiber</div>
                            <div className="font-mono font-semibold text-zinc-900 dark:text-white">
                              <RollingNumber value={fiber} decimals={1} suffix="g" />
                            </div>
                          </div>
                        </div>

                        {item.subComponents && item.subComponents.length > 0 && (
                          <div className="text-xs text-zinc-600 dark:text-zinc-400">
                            <span className="font-medium text-zinc-900 dark:text-zinc-200">
                              Sub-components:
                            </span>{' '}
                            {item.subComponents.join(' · ')}
                          </div>
                        )}

                        <div
                          className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                            evalRes.status === 'warning'
                              ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
                              : evalRes.status === 'unverified'
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-200'
                                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-semibold">{evalRes.message}</div>
                            {item.potentialAllergens && item.potentialAllergens.length > 0 && (
                              <div className="text-[11px] opacity-85 mt-0.5">
                                Visual potential allergens noted: {item.potentialAllergens.join(', ')}
                              </div>
                            )}
                          </div>
                        </div>

                        {needsSwap && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                            <span className="text-zinc-600 dark:text-zinc-400">
                              Smart swap available ({swapCheck.triggers[0]})
                            </span>
                            <button
                              type="button"
                              onClick={() => onInspectReplacement(foodObj, grams || 100)}
                              className="font-semibold text-[#2E5813] dark:text-[#B5E48C] hover:underline inline-flex items-center gap-1"
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                              <span>View Safe Alternatives</span>
                            </button>
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>

                {scanResult.rawLabelText && (
                  <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-white/[0.03] border border-zinc-200/80 dark:border-white/[0.07] text-xs text-zinc-600 dark:text-zinc-400">
                    <div className="font-semibold text-zinc-900 dark:text-zinc-200 mb-1">
                      Extracted Label Ingredients
                    </div>
                    <p>{scanResult.rawLabelText}</p>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
