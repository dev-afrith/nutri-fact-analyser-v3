import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Barcode,
  Bookmark,
  Camera,
  CheckCircle2,
  Download,
  Edit3,
  History,
  Plus,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { HulyDotsLoader } from '../motion/AnimatedPrimitives';
import { useToast } from '../ui/ToastProvider';
import { scanPackagedProduct } from '../../services/geminiService';
import { exportProductComparisonPdf } from '../../services/pdfReportService';
import {
  compareProducts,
  emptyProductNutrition,
  productToFoodItem,
} from '../../services/scannerIntelligence';
import {
  deleteSavedComparison,
  getSavedComparisons,
  saveProductComparison,
} from '../../services/storageService';
import { searchFoods } from '../../services/usdaService';
import { compressImageForScan } from '../../utils/imageCompressor';
import {
  ComparisonScaleMode,
  DailyTotals,
  FoodItem,
  MealType,
  NutritionTargets,
  PackagedProductData,
  ProductNutrientKey,
  SavedProductComparison,
  UserProfile,
} from '../../types/nutrition';

interface ProductComparisonScannerProps {
  profile: UserProfile;
  targets: NutritionTargets;
  todayTotals: DailyTotals;
  onLogFood: (
    food: FoodItem,
    grams: number,
    servingLabel: string,
    mealType: MealType,
    allergenStatus: 'safe' | 'warning' | 'unverified'
  ) => void;
}

const EDITABLE_NUTRIENTS: Array<{ key: ProductNutrientKey; label: string; unit: string }> = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'proteinG', label: 'Protein', unit: 'g' },
  { key: 'carbsG', label: 'Carbs', unit: 'g' },
  { key: 'totalSugarG', label: 'Total Sugar', unit: 'g' },
  { key: 'addedSugarG', label: 'Added Sugar', unit: 'g' },
  { key: 'totalFatG', label: 'Total Fat', unit: 'g' },
  { key: 'saturatedFatG', label: 'Sat. Fat', unit: 'g' },
  { key: 'transFatG', label: 'Trans Fat', unit: 'g' },
  { key: 'fiberG', label: 'Dietary Fibre', unit: 'g' },
  { key: 'sodiumMg', label: 'Sodium', unit: 'mg' },
  { key: 'calciumMg', label: 'Calcium', unit: 'mg' },
  { key: 'ironMg', label: 'Iron', unit: 'mg' },
];

function createEmptyManualProduct(slot: 'A' | 'B'): PackagedProductData {
  return {
    id: `manual_${slot}_${Date.now()}`,
    name: `Product ${slot}`,
    brand: '',
    category: 'Packaged Food',
    servingSizeValue: 30,
    servingSizeUnit: 'g',
    netQuantityValue: 100,
    netQuantityUnit: 'g',
    priceInr: null,
    per100: emptyProductNutrition(),
    perServing: null,
    ingredientsText: null,
    potentialAllergens: [],
    isIngredientDataComplete: false,
    source: 'manual',
  };
}

interface ProductSlotCardProps {
  slot: 'A' | 'B';
  product: PackagedProductData | null;
  loading: boolean;
  error: string;
  userAllergies: string[];
  onSetProduct: (p: PackagedProductData | null) => void;
  onSetLoading: (v: boolean) => void;
  onSetError: (msg: string) => void;
}

function ProductSlotCard({
  slot,
  product,
  loading,
  error,
  userAllergies,
  onSetProduct,
  onSetLoading,
  onSetError,
}: ProductSlotCardProps) {
  const [barcodeInput, setBarcodeInput] = useState('');
  const [showBarcode, setShowBarcode] = useState(false);
  const [editing, setEditing] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const camRef = useRef<HTMLInputElement | null>(null);

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onSetError('Please upload a valid image (JPG, PNG, or WebP).');
      return;
    }
    onSetError('');
    onSetLoading(true);
    try {
      const compressed = await compressImageForScan(file, 800, 0.78);
      const scanned = await scanPackagedProduct({
        imageBase64: compressed.dataUrl,
        mimeType: compressed.mimeType,
        userAllergies,
      });
      onSetProduct(scanned);
      setEditing(false);
    } catch (err) {
      onSetError(
        err instanceof Error
          ? err.message
          : 'Could not read nutrition label. Try a sharper photo or enter manually.'
      );
    } finally {
      onSetLoading(false);
    }
  };

  const handleBarcodeLookup = async () => {
    const code = barcodeInput.trim();
    if (!code) return;
    onSetError('');
    onSetLoading(true);
    try {
      const usda = await searchFoods(code, { barcodeMode: true });
      const match = usda.items.find((i) => i.upc === code) || usda.items[0];
      if (match) {
        onSetProduct({
          id: `usda_${match.id}`,
          name: match.name,
          brand: match.brand || '',
          category: match.category,
          barcode: code,
          servingSizeValue: match.servings[0]?.grams ?? 100,
          servingSizeUnit: 'g',
          netQuantityValue: null,
          netQuantityUnit: 'g',
          priceInr: null,
          per100: {
            calories: match.nutrientsPer100g.calories,
            proteinG: match.nutrientsPer100g.proteinG,
            carbsG: match.nutrientsPer100g.carbsG,
            totalSugarG: null,
            addedSugarG: null,
            totalFatG: match.nutrientsPer100g.fatG,
            saturatedFatG: null,
            transFatG: null,
            fiberG: match.nutrientsPer100g.fiberG,
            sodiumMg: null,
            calciumMg: match.nutrientsPer100g.calciumMg,
            ironMg: match.nutrientsPer100g.ironMg,
          },
          perServing: null,
          ingredientsText: match.ingredientsText,
          potentialAllergens: match.knownAllergens,
          isIngredientDataComplete: Boolean(match.ingredientsText),
          source: 'usda',
        });
        setShowBarcode(false);
        return;
      }

      const aiFallback = await scanPackagedProduct({
        barcode: code,
        userAllergies,
      });
      onSetProduct(aiFallback);
      setShowBarcode(false);
    } catch (err) {
      onSetError(
        err instanceof Error
          ? err.message
          : 'Barcode lookup failed. Upload the nutrition label photo or enter details manually.'
      );
    } finally {
      onSetLoading(false);
    }
  };

  const updatePer100 = (key: ProductNutrientKey, raw: string) => {
    if (!product) return;
    const val = raw.trim() === '' ? null : Number(raw);
    onSetProduct({
      ...product,
      per100: {
        ...product.per100,
        [key]: val !== null && Number.isFinite(val) && val >= 0 ? val : null,
      },
    });
  };

  return (
    <div className="saas-card saas-card-static rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-[#B5E48C]/25 text-[#2E5813] dark:text-[#D8F3B0]">
          PRODUCT {slot}
        </span>
        {product && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing((e) => !e)}
              className="text-xs font-medium text-[#3E7419] dark:text-[#B5E48C] hover:underline flex items-center gap-1"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{editing ? 'Done Editing' : 'Edit Values'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onSetProduct(null);
                setEditing(false);
              }}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-white flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Replace</span>
            </button>
          </div>
        )}
      </div>

      {/* 4 Input Modes */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={() => fileRef.current?.click()}
          className="btn-huly-primary py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload Label</span>
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => camRef.current?.click()}
          className="btn-huly-glass py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Camera className="w-3.5 h-3.5 text-[#3E7419] dark:text-[#B5E48C]" />
          <span>Scan Camera</span>
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => setShowBarcode((s) => !s)}
          className="btn-huly-glass py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Barcode className="w-3.5 h-3.5 text-[#3E7419] dark:text-[#B5E48C]" />
          <span>Scan Barcode</span>
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => {
            onSetProduct(product || createEmptyManualProduct(slot));
            setEditing(true);
          }}
          className="btn-huly-glass py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <Edit3 className="w-3.5 h-3.5 text-[#3E7419] dark:text-[#B5E48C]" />
          <span>Enter Manually</span>
        </button>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleImageUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          void handleImageUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {showBarcode && (
        <div className="flex gap-2">
          <input
            type="text"
            value={barcodeInput}
            onChange={(e) => setBarcodeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleBarcodeLookup();
              }
            }}
            placeholder="Enter UPC / EAN barcode..."
            className="flex-1 rounded-xl border border-zinc-300 dark:border-white/[0.15] bg-white dark:bg-[#121216] px-3 py-2 text-xs text-[#18181B] dark:text-white"
          />
          <button
            type="button"
            disabled={loading || !barcodeInput.trim()}
            onClick={handleBarcodeLookup}
            className="btn-huly-primary px-3 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
          >
            Lookup
          </button>
        </div>
      )}

      {loading && (
        <div className="py-4 flex items-center justify-center gap-2 text-xs text-[#52525B] dark:text-zinc-300">
          <HulyDotsLoader />
          <span>Extracting nutritional values...</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {product && !loading && (
        <div className="space-y-3 pt-2 border-t border-[#E4E4E7] dark:border-white/[0.08]">
          {!editing ? (
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#18181B] dark:text-white">
                  {product.brand ? `${product.brand} — ${product.name}` : product.name}
                </h3>
                {product.priceInr !== null && (
                  <span className="text-xs font-mono font-semibold text-[#3E7419] dark:text-[#B5E48C]">
                    ₹{product.priceInr}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#71717A] dark:text-zinc-400">
                Serving: {product.servingSizeValue ? `${product.servingSizeValue} ${product.servingSizeUnit}` : 'N/A'} ·
                Net Qty: {product.netQuantityValue ? `${product.netQuantityValue} ${product.netQuantityUnit}` : 'N/A'} ·
                Per 100{product.servingSizeUnit}: {product.per100.calories ?? 'N/A'} kcal, {product.per100.proteinG ?? 'N/A'}g protein
              </p>
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Product Name</label>
                  <input
                    type="text"
                    value={product.name}
                    onChange={(e) => onSetProduct({ ...product, name: e.target.value })}
                    className="w-full rounded-lg border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-2.5 py-1.5 text-xs text-[#18181B] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Brand</label>
                  <input
                    type="text"
                    value={product.brand}
                    onChange={(e) => onSetProduct({ ...product, brand: e.target.value })}
                    className="w-full rounded-lg border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-2.5 py-1.5 text-xs text-[#18181B] dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Serving Size</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      value={product.servingSizeValue ?? ''}
                      placeholder="30"
                      onChange={(e) =>
                        onSetProduct({
                          ...product,
                          servingSizeValue: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-full rounded-lg border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-2 py-1.5 text-xs font-mono text-[#18181B] dark:text-white"
                    />
                    <select
                      value={product.servingSizeUnit}
                      onChange={(e) =>
                        onSetProduct({
                          ...product,
                          servingSizeUnit: e.target.value as 'g' | 'ml',
                        })
                      }
                      className="rounded-lg border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-1.5 py-1.5 text-xs text-[#18181B] dark:text-white"
                    >
                      <option value="g">g</option>
                      <option value="ml">ml</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-500 mb-1">Net Qty &amp; Price (₹)</label>
                  <div className="flex gap-1">
                    <input
                      type="number"
                      value={product.netQuantityValue ?? ''}
                      placeholder="Net g/ml"
                      onChange={(e) =>
                        onSetProduct({
                          ...product,
                          netQuantityValue: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-1/2 rounded-lg border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-2 py-1.5 text-xs font-mono text-[#18181B] dark:text-white"
                    />
                    <input
                      type="number"
                      value={product.priceInr ?? ''}
                      placeholder="₹ Price"
                      onChange={(e) =>
                        onSetProduct({
                          ...product,
                          priceInr: e.target.value === '' ? null : Number(e.target.value),
                        })
                      }
                      className="w-1/2 rounded-lg border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-2 py-1.5 text-xs font-mono text-[#18181B] dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {EDITABLE_NUTRIENTS.map((n) => (
                  <div key={n.key}>
                    <label className="block text-[10px] text-zinc-500 mb-0.5">
                      {n.label} ({n.unit}/100)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={product.per100[n.key] ?? ''}
                      placeholder="N/A"
                      onChange={(e) => updatePer100(n.key, e.target.value)}
                      className="w-full rounded-lg border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-2 py-1 text-xs font-mono text-[#18181B] dark:text-white"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[10px] text-zinc-500 mb-0.5">
                  Ingredients (leave blank if unavailable)
                </label>
                <textarea
                  rows={2}
                  value={product.ingredientsText ?? ''}
                  onChange={(e) =>
                    onSetProduct({
                      ...product,
                      ingredientsText: e.target.value.trim() || null,
                      isIngredientDataComplete: Boolean(e.target.value.trim()),
                    })
                  }
                  className="w-full rounded-lg border border-[#E4E4E7] dark:border-white/[0.12] bg-white dark:bg-[#121216] px-2.5 py-1.5 text-xs text-[#18181B] dark:text-white"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function ProductComparisonScanner({
  profile,
  targets,
  todayTotals,
  onLogFood,
}: ProductComparisonScannerProps) {
  const { toast } = useToast();
  const [productA, setProductA] = useState<PackagedProductData | null>(null);
  const [productB, setProductB] = useState<PackagedProductData | null>(null);
  const [loadingA, setLoadingA] = useState(false);
  const [loadingB, setLoadingB] = useState(false);
  const [errorA, setErrorA] = useState('');
  const [errorB, setErrorB] = useState('');
  const [scaleMode, setScaleMode] = useState<ComparisonScaleMode>('per_100');
  const [showHistory, setShowHistory] = useState(false);
  const [showAllVerdicts, setShowAllVerdicts] = useState(false);
  const [showFullTable, setShowFullTable] = useState(false);
  const [savedComparisons, setSavedComparisons] = useState<SavedProductComparison[]>(() =>
    getSavedComparisons()
  );

  const analysis = useMemo(() => {
    if (!productA || !productB) return null;
    return compareProducts(productA, productB, scaleMode, profile, targets, todayTotals);
  }, [productA, productB, scaleMode, profile, targets, todayTotals]);

  const handleSaveComparison = () => {
    if (!productA || !productB || !analysis) return;
    const saved = saveProductComparison({
      id: `cmp_${Date.now()}`,
      createdAt: new Date().toISOString(),
      productA,
      productB,
      recommendedWinner: analysis.recommendedWinner,
      headline: analysis.headline,
    });
    setSavedComparisons(saved);
    toast({
      title: 'Comparison saved',
      description: `${productA.name} vs ${productB.name} added to your comparison history.`,
      variant: 'success',
    });
  };

  const handleDownloadPdf = () => {
    if (!productA || !productB || !analysis) return;
    const file = exportProductComparisonPdf({ profile, productA, productB, analysis });
    toast({
      title: 'PDF downloaded',
      description: `Saved ${file}`,
      variant: 'success',
    });
  };

  const handleLogProduct = (product: PackagedProductData, warnings: string[]) => {
    const food = productToFoodItem(product);
    const grams = product.servingSizeValue && product.servingSizeValue > 0 ? product.servingSizeValue : 100;
    const hasAllergy = warnings.some((w) => w.startsWith('Allergen alert'));
    onLogFood(
      food,
      grams,
      `1 serving (${grams}${product.servingSizeUnit})`,
      'Snack',
      hasAllergy ? 'warning' : product.isIngredientDataComplete ? 'safe' : 'unverified'
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#71717A] dark:text-zinc-400">
          Scan or enter two packaged products (biscuits, protein powders, cereals, milk, juices, noodles, etc.) to compare normalized nutrition.
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <History className="w-3.5 h-3.5 text-[#3E7419] dark:text-[#B5E48C]" />
            <span>View Previous Comparisons ({savedComparisons.length})</span>
          </button>
          {(productA || productB) && (
            <button
              type="button"
              onClick={() => {
                setProductA(null);
                setProductB(null);
                setErrorA('');
                setErrorB('');
              }}
              className="btn-huly-glass px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Compare Again</span>
            </button>
          )}
        </div>
      </div>

      {/* Previous Comparisons Drawer */}
      <AnimatePresence>
      {showHistory && (
        <motion.div
          initial={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: -6, filter: 'blur(2px)' }}
          transition={{ duration: 0.22 }}
          className="saas-card saas-card-static rounded-2xl p-4 space-y-3"
        >
          <h3 className="font-display font-bold text-sm text-[#18181B] dark:text-white">
            Previous Product Comparisons
          </h3>
          {savedComparisons.length === 0 ? (
            <p className="text-xs text-zinc-500">No saved comparisons yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {savedComparisons.map((cmp) => (
                <div
                  key={cmp.id}
                  className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] p-3 flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setProductA(cmp.productA);
                      setProductB(cmp.productB);
                      setShowHistory(false);
                    }}
                    className="text-left flex-1"
                  >
                    <p className="text-xs font-semibold text-[#18181B] dark:text-white">
                      {cmp.productA.name} vs {cmp.productB.name}
                    </p>
                    <p className="text-[11px] text-[#3E7419] dark:text-[#B5E48C]">
                      {cmp.headline}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSavedComparisons(deleteSavedComparison(cmp.id))}
                    className="p-1.5 text-zinc-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}
      </AnimatePresence>

      {/* Two Equal Upload Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ProductSlotCard
          slot="A"
          product={productA}
          loading={loadingA}
          error={errorA}
          userAllergies={profile.allergies}
          onSetProduct={setProductA}
          onSetLoading={setLoadingA}
          onSetError={setErrorA}
        />
        <ProductSlotCard
          slot="B"
          product={productB}
          loading={loadingB}
          error={errorB}
          userAllergies={profile.allergies}
          onSetProduct={setProductB}
          onSetLoading={setLoadingB}
          onSetError={setErrorB}
        />
      </div>

      {/* Side-by-Side Comparison + AI Recommendation */}
      {productA && productB && analysis && (
        <motion.div
          initial={{ opacity: 0, y: 14, filter: 'blur(4px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.32 }}
          className="space-y-6"
        >
          {/* "Which Product Is Better for You?" Card */}
          <div className="saas-card saas-card-static rounded-2xl p-6 space-y-5 border-[#B5E48C]/50 shadow-[0_0_28px_-10px_rgba(181,228,140,0.3)]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3E7419] dark:text-[#B5E48C]">
                  <Sparkles className="w-4 h-4" />
                  <span>Which Product Is Better for You?</span>
                </div>
                <h2 className="font-display font-bold text-xl text-[#18181B] dark:text-white">
                  {analysis.headline}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveComparison}
                  className="btn-huly-glass px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                >
                  <Bookmark className="w-3.5 h-3.5 text-[#3E7419] dark:text-[#B5E48C]" />
                  <span>Save Comparison</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="btn-huly-primary px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Comparison PDF</span>
                </button>
              </div>
            </div>

            {(analysis.unequalServingWarning || analysis.unitCompatibilityWarning) && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                {analysis.unitCompatibilityWarning && <p>{analysis.unitCompatibilityWarning}</p>}
                {analysis.unequalServingWarning && <p>{analysis.unequalServingWarning}</p>}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {analysis.whyWinner.length > 0 && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 space-y-2">
                  <h3 className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Why {analysis.recommendedWinner === 'B' ? productB.name : productA.name}?
                  </h3>
                  <ul className="space-y-1 text-xs text-emerald-900 dark:text-emerald-200">
                    {analysis.whyWinner.map((w) => (
                      <li key={w} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.considerations.length > 0 && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-4 space-y-2">
                  <h3 className="text-xs font-bold text-amber-800 dark:text-amber-300">
                    Consider before purchasing
                  </h3>
                  <ul className="space-y-1 text-xs text-amber-900 dark:text-amber-200">
                    {analysis.considerations.map((c) => (
                      <li key={c} className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[#FAF9F7] dark:bg-white/[0.04] border border-[#E4E4E7] dark:border-white/[0.08] p-4">
              <p className="text-xs font-semibold text-[#71717A] dark:text-zinc-400 mb-1">
                Final Recommendation
              </p>
              <p className="text-sm text-[#18181B] dark:text-zinc-100">
                {analysis.finalRecommendation}
              </p>
            </div>

            {/* Category Verdicts (compact top 3 by default) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#71717A] dark:text-zinc-400">
                  Category Breakdown
                </span>
                {analysis.categoryVerdicts.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllVerdicts((s) => !s)}
                    className="text-xs font-semibold text-[#3E7419] dark:text-[#B5E48C] hover:underline"
                  >
                    {showAllVerdicts
                      ? 'Show fewer'
                      : `View all ${analysis.categoryVerdicts.length} categories`}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(showAllVerdicts
                  ? analysis.categoryVerdicts
                  : analysis.categoryVerdicts.slice(0, 3)
                ).map((v) => (
                  <div
                    key={v.key}
                    className="rounded-xl border border-[#E4E4E7] dark:border-white/[0.08] px-3.5 py-2.5 bg-white dark:bg-white/[0.02]"
                  >
                    <p className="text-[11px] text-[#71717A] dark:text-zinc-400">{v.label}</p>
                    <p className="text-xs font-bold text-[#18181B] dark:text-white mt-0.5">
                      {v.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Add to Food Log for either product */}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleLogProduct(productA, analysis.allergenWarningsA)}
                className="btn-huly-glass px-3.5 py-2 rounded-xl text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add {productA.name} to Food Log</span>
              </button>
              <button
                type="button"
                onClick={() => handleLogProduct(productB, analysis.allergenWarningsB)}
                className="btn-huly-glass px-3.5 py-2 rounded-xl text-xs font-semibold text-[#2E5813] dark:text-[#B5E48C] flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add {productB.name} to Food Log</span>
              </button>
            </div>
          </div>

          {/* Side-by-Side Nutrition Comparison Table */}
          <div className="saas-card saas-card-static rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#3E7419] dark:text-[#B5E48C]" />
                <h3 className="font-display font-bold text-base text-[#18181B] dark:text-white">
                  Side-by-Side Nutrition Comparison
                </h3>
              </div>

              {/* Scale Toggle */}
              <div className="inline-flex rounded-xl border border-[#E4E4E7] dark:border-white/[0.1] p-1 bg-[#F4F4F5] dark:bg-white/[0.04]">
                {(
                  [
                    { key: 'per_100', label: 'Per 100 g / 100 ml' },
                    { key: 'per_serving', label: 'Per Serving' },
                    { key: 'entire_package', label: 'Entire Package' },
                  ] as const
                ).map((tab) => {
                  const active = scaleMode === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setScaleMode(tab.key)}
                      className={`relative px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'text-[#14200D]'
                          : 'text-[#71717A] dark:text-zinc-400 hover:text-[#18181B] dark:hover:text-white'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="compare-scale-pill"
                          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#D8F3B0] via-[#B5E48C] to-[#A3D977] shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E4E4E7] dark:border-white/[0.1] text-[#71717A] dark:text-zinc-400">
                    <th className="py-2.5 pr-4">Nutrient</th>
                    <th className="py-2.5 pr-4 text-[#18181B] dark:text-white">
                      Product A ({productA.name})
                    </th>
                    <th className="py-2.5 pr-4 text-[#18181B] dark:text-white">
                      Product B ({productB.name})
                    </th>
                    <th className="py-2.5">Difference (B − A)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4E4E7]/70 dark:divide-white/[0.06]">
                  {(showFullTable
                    ? analysis.rows
                    : analysis.rows.filter((r) =>
                        [
                          'calories',
                          'proteinG',
                          'carbsG',
                          'totalSugarG',
                          'totalFatG',
                          'fiberG',
                          'sodiumMg',
                        ].includes(r.key)
                      )
                  ).map((row) => {
                    const maxVal = Math.max(row.valueA ?? 0, row.valueB ?? 0, 1);
                    const pctA = row.valueA !== null ? Math.min(100, (row.valueA / maxVal) * 100) : 0;
                    const pctB = row.valueB !== null ? Math.min(100, (row.valueB / maxVal) * 100) : 0;
                    return (
                      <tr key={row.key}>
                        <td className="py-2.5 pr-4 font-medium text-[#3F3F46] dark:text-zinc-200">
                          {row.label}
                        </td>
                        <td className="py-2.5 pr-4 min-w-[130px]">
                          <div className="flex items-center justify-between gap-2 font-mono">
                            <span
                              className={
                                row.winner === 'A'
                                  ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                  : 'text-[#18181B] dark:text-zinc-200'
                              }
                            >
                              {row.valueA === null ? 'N/A' : `${row.valueA} ${row.unit}`}
                            </span>
                          </div>
                          {row.valueA !== null && (
                            <div className="mt-1 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${pctA}%` }}
                                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                                className={`h-full rounded-full ${
                                  row.winner === 'A'
                                    ? 'bg-emerald-500'
                                    : 'bg-zinc-400 dark:bg-zinc-500'
                                }`}
                              />
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 min-w-[130px]">
                          <div className="flex items-center justify-between gap-2 font-mono">
                            <span
                              className={
                                row.winner === 'B'
                                  ? 'font-bold text-emerald-700 dark:text-emerald-400'
                                  : 'text-[#18181B] dark:text-zinc-200'
                              }
                            >
                              {row.valueB === null ? 'N/A' : `${row.valueB} ${row.unit}`}
                            </span>
                          </div>
                          {row.valueB !== null && (
                            <div className="mt-1 h-1.5 w-full rounded-full bg-zinc-200 dark:bg-white/[0.08] overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${pctB}%` }}
                                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                                className={`h-full rounded-full ${
                                  row.winner === 'B'
                                    ? 'bg-emerald-500'
                                    : 'bg-zinc-400 dark:bg-zinc-500'
                                }`}
                              />
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 font-mono">
                          {row.difference === null ? (
                            <span className="text-zinc-400">N/A</span>
                          ) : (
                            <span
                              className={
                                row.winner === 'tie' || row.higherIsBetter === null
                                  ? 'text-zinc-500 dark:text-zinc-400'
                                  : row.winner === 'B'
                                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                    : 'text-amber-700 dark:text-amber-300 font-semibold'
                              }
                            >
                              {row.difference > 0 ? `+${row.difference}` : row.difference} {row.unit}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {/* Metadata Rows */}
                  {showFullTable && (
                  <>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-[#3F3F46] dark:text-zinc-200">
                      Serving Size
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#18181B] dark:text-zinc-200">
                      {productA.servingSizeValue
                        ? `${productA.servingSizeValue} ${productA.servingSizeUnit}`
                        : 'N/A'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#18181B] dark:text-zinc-200">
                      {productB.servingSizeValue
                        ? `${productB.servingSizeValue} ${productB.servingSizeUnit}`
                        : 'N/A'}
                    </td>
                    <td className="py-2.5 text-zinc-500 dark:text-zinc-400">—</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-[#3F3F46] dark:text-zinc-200">
                      Net Quantity
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#18181B] dark:text-zinc-200">
                      {productA.netQuantityValue
                        ? `${productA.netQuantityValue} ${productA.netQuantityUnit}`
                        : 'N/A'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#18181B] dark:text-zinc-200">
                      {productB.netQuantityValue
                        ? `${productB.netQuantityValue} ${productB.netQuantityUnit}`
                        : 'N/A'}
                    </td>
                    <td className="py-2.5 text-zinc-500 dark:text-zinc-400">—</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-[#3F3F46] dark:text-zinc-200">
                      Product Price
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#18181B] dark:text-zinc-200">
                      {productA.priceInr !== null ? `₹${productA.priceInr}` : 'N/A'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[#18181B] dark:text-zinc-200">
                      {productB.priceInr !== null ? `₹${productB.priceInr}` : 'N/A'}
                    </td>
                    <td className="py-2.5 font-mono text-[#18181B] dark:text-zinc-200">
                      {productA.priceInr !== null && productB.priceInr !== null
                        ? `₹${Math.round((productB.priceInr - productA.priceInr) * 10) / 10}`
                        : 'N/A'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-[#3F3F46] dark:text-zinc-200">
                      Ingredients
                    </td>
                    <td className="py-2.5 pr-4 text-[11px] text-zinc-600 dark:text-zinc-300 max-w-[220px]">
                      {productA.ingredientsText || 'N/A'}
                    </td>
                    <td className="py-2.5 pr-4 text-[11px] text-zinc-600 dark:text-zinc-300 max-w-[220px]">
                      {productB.ingredientsText || 'N/A'}
                    </td>
                    <td className="py-2.5 text-zinc-500">—</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 font-medium text-[#3F3F46] dark:text-zinc-200">
                      Potential Allergens
                    </td>
                    <td className="py-2.5 pr-4 text-[11px] text-red-700 dark:text-red-300">
                      {analysis.allergenWarningsA.length > 0 ? (
                        <span className="inline-flex items-start gap-1">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{analysis.allergenWarningsA.join(' · ')}</span>
                        </span>
                      ) : (
                        'None detected'
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-[11px] text-red-700 dark:text-red-300">
                      {analysis.allergenWarningsB.length > 0 ? (
                        <span className="inline-flex items-start gap-1">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{analysis.allergenWarningsB.join(' · ')}</span>
                        </span>
                      ) : (
                        'None detected'
                      )}
                    </td>
                    <td className="py-2.5 text-zinc-500">—</td>
                  </tr>
                  </>
                  )}
                </tbody>
              </table>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowFullTable((s) => !s)}
                className="btn-huly-glass w-full py-2 rounded-xl text-xs font-semibold text-[#3E7419] dark:text-[#B5E48C]"
              >
                {showFullTable
                  ? 'Show compact nutrition summary'
                  : 'Show full breakdown (Sat. Fat, Trans Fat, Minerals, Ingredients & Allergens)'}
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}
