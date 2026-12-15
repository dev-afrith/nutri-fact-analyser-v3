import { CURATED_FOODS } from '../data/curatedFoods';
import { DietaryPreference, FoodItem, NutrientsPer100g } from '../types/nutrition';
import { getCachedUsdaFoods, getUsdaApiKey, saveCachedUsdaFood } from './storageService';

const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1';

// USDA FoodData Central Nutrient IDs
const NUTRIENT_IDS = {
  calories: [1008, 2047, 2048],
  proteinG: [1003],
  carbsG: [1005],
  fatG: [1004],
  fiberG: [1079],
  ironMg: [1089],
  calciumMg: [1087],
  vitaminB12Mcg: [1178],
  vitaminDMcg: [1114],
  potassiumMg: [1092],
  vitaminCMg: [1162],
};

interface UsdaFoodNutrient {
  nutrientId?: number;
  nutrient?: { id?: number; number?: string; name?: string; unitName?: string };
  value?: number;
  amount?: number;
}

interface UsdaRawFood {
  fdcId: number;
  description: string;
  brandOwner?: string;
  brandName?: string;
  dataType?: string;
  foodCategory?: string | { description?: string };
  gtinUpc?: string;
  ingredients?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  foodNutrients?: UsdaFoodNutrient[];
}

function extractNutrient(nutrients: UsdaFoodNutrient[] | undefined, ids: number[]): number | null {
  if (!Array.isArray(nutrients)) return null;
  for (const id of ids) {
    const match = nutrients.find(
      (n) => n.nutrientId === id || n.nutrient?.id === id
    );
    if (match) {
      const val = typeof match.value === 'number' ? match.value : match.amount;
      if (typeof val === 'number' && !Number.isNaN(val)) {
        return Math.round(val * 100) / 100;
      }
    }
  }
  return null;
}

function inferDietaryTags(name: string, ingredients: string | null): DietaryPreference[] {
  const text = `${name} ${ingredients || ''}`.toLowerCase();
  const hasMeat = /\b(chicken|beef|pork|lamb|turkey|fish|salmon|tuna|shrimp|prawn|crab|bacon|sausage|meat)\b/.test(text);
  const hasEgg = /\b(egg|eggs|albumin|mayonnaise)\b/.test(text);
  const hasDairy = /\b(milk|cheese|paneer|yogurt|curd|butter|ghee|whey|casein|cream|lactose)\b/.test(text);

  if (hasMeat) return ['Non-Vegetarian'];
  if (hasEgg) return ['Eggetarian', 'Non-Vegetarian'];
  if (hasDairy) return ['Vegetarian', 'Eggetarian', 'Non-Vegetarian'];
  return ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-Vegetarian'];
}

function mapUsdaFoodToItem(raw: UsdaRawFood): FoodItem {
  const nutrients: NutrientsPer100g = {
    calories: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.calories) ?? 0,
    proteinG: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.proteinG) ?? 0,
    carbsG: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.carbsG) ?? 0,
    fatG: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.fatG) ?? 0,
    fiberG: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.fiberG) ?? 0,
    // Strictly preserve null when micronutrient is unrecorded in USDA (display as N/A, never invent!)
    ironMg: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.ironMg),
    calciumMg: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.calciumMg),
    vitaminB12Mcg: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.vitaminB12Mcg),
    vitaminDMcg: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.vitaminDMcg),
    potassiumMg: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.potassiumMg),
    vitaminCMg: extractNutrient(raw.foodNutrients, NUTRIENT_IDS.vitaminCMg),
  };

  const ingredientsText = raw.ingredients && raw.ingredients.trim().length > 0 ? raw.ingredients.trim() : null;
  const category =
    typeof raw.foodCategory === 'string'
      ? raw.foodCategory
      : raw.foodCategory?.description || raw.dataType || 'USDA Food';

  const servings: FoodItem['servings'] = [
    { unit: '100g', label: '100g (USDA Standard)', grams: 100 },
  ];

  if (raw.servingSize && raw.servingSize > 0 && raw.servingSize !== 100) {
    servings.unshift({
      unit: 'serving',
      label: `1 serving (${Math.round(raw.servingSize)}${raw.servingSizeUnit || 'g'})`,
      grams: Math.round(raw.servingSize),
    });
  } else {
    servings.push(
      { unit: 'bowl', label: '1 medium bowl (150g)', grams: 150 },
      { unit: 'cup', label: '1 cup (200g)', grams: 200 },
      { unit: 'piece', label: '1 piece / portion (80g)', grams: 80 }
    );
  }

  return {
    id: `usda-${raw.fdcId}`,
    fdcId: raw.fdcId,
    name: raw.description,
    brand: raw.brandOwner || raw.brandName,
    category,
    source: 'USDA',
    dataType: raw.dataType,
    upc: raw.gtinUpc,
    nutrientsPer100g: nutrients,
    servings,
    dietaryTags: inferDietaryTags(raw.description, ingredientsText),
    ingredientsText,
    knownAllergens: [],
  };
}

export function getEffectiveUsdaKey(): string {
  const stored = getUsdaApiKey();
  if (stored && stored.trim().length > 0) return stored.trim();
  const envKey = (import.meta.env.VITE_USDA_API_KEY as string | undefined) || '';
  return envKey.trim();
}

export interface FoodSearchResponse {
  items: FoodItem[];
  sourceUsed: 'USDA + Curated' | 'Curated & Local Cache';
  errorNotice?: string;
}

export async function searchFoods(
  query: string,
  options: { barcodeMode?: boolean } = {}
): Promise<FoodSearchResponse> {
  const trimmed = query.trim();
  const cached = getCachedUsdaFoods();
  const allLocal = [...CURATED_FOODS, ...cached];

  if (!trimmed) {
    return {
      items: CURATED_FOODS,
      sourceUsed: 'Curated & Local Cache',
    };
  }

  const lower = trimmed.toLowerCase();
  const localMatches = allLocal.filter((f) => {
    if (options.barcodeMode) {
      return Boolean(f.upc && f.upc.includes(trimmed));
    }
    return (
      f.name.toLowerCase().includes(lower) ||
      f.category.toLowerCase().includes(lower) ||
      (f.brand && f.brand.toLowerCase().includes(lower)) ||
      (f.upc && f.upc.includes(trimmed))
    );
  });

  const apiKey = getEffectiveUsdaKey();
  if (!apiKey) {
    return {
      items: localMatches,
      sourceUsed: 'Curated & Local Cache',
    };
  }

  try {
    const dataTypes = options.barcodeMode
      ? ['Branded']
      : ['Foundation', 'SR Legacy', 'Branded'];

    const url = new URL(`${USDA_BASE_URL}/foods/search`);
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('query', trimmed);
    url.searchParams.set('pageSize', '15');
    for (const dt of dataTypes) {
      url.searchParams.append('dataType', dt);
    }

    const res = await fetch(url.toString());
    if (!res.ok) {
      const errText = res.status === 403 ? 'USDA API key was rejected (403). Showing local dataset.' : `USDA API returned ${res.status}. Showing local dataset.`;
      return {
        items: localMatches,
        sourceUsed: 'Curated & Local Cache',
        errorNotice: errText,
      };
    }

    const rawText = await res.text();
    if (rawText.trimStart().startsWith('<')) {
      return {
        items: localMatches,
        sourceUsed: 'Curated & Local Cache',
        errorNotice: 'USDA FoodData Central returned a temporary HTML error page. Showing curated and cached foods.',
      };
    }
    const data = JSON.parse(rawText || '{}') as { foods?: UsdaRawFood[] };
    const usdaItems = (data.foods || []).map(mapUsdaFoodToItem);

    // Cache USDA results locally
    for (const item of usdaItems.slice(0, 8)) {
      saveCachedUsdaFood(item);
    }

    const mergedIds = new Set<string>();
    const combined: FoodItem[] = [];
    for (const item of [...localMatches, ...usdaItems]) {
      if (!mergedIds.has(item.id)) {
        mergedIds.add(item.id);
        combined.push(item);
      }
    }

    return {
      items: combined,
      sourceUsed: 'USDA + Curated',
    };
  } catch {
    return {
      items: localMatches,
      sourceUsed: 'Curated & Local Cache',
      errorNotice: 'Could not reach USDA FoodData Central. Showing curated and cached foods.',
    };
  }
}

export async function fetchUsdaFoodDetail(fdcId: number): Promise<FoodItem | null> {
  const apiKey = getEffectiveUsdaKey();
  if (!apiKey) return null;

  try {
    const res = await fetch(`${USDA_BASE_URL}/food/${fdcId}?api_key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return null;
    const rawText = await res.text();
    if (!rawText || rawText.trimStart().startsWith('<')) return null;
    const raw = JSON.parse(rawText) as UsdaRawFood;
    const mapped = mapUsdaFoodToItem(raw);
    saveCachedUsdaFood(mapped);
    return mapped;
  } catch {
    return null;
  }
}

export async function testUsdaApiKey(apiKey: string): Promise<{ ok: boolean; message: string }> {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { ok: false, message: 'Please enter a USDA FoodData Central API key first.' };
  }
  try {
    const res = await fetch(
      `${USDA_BASE_URL}/foods/search?api_key=${encodeURIComponent(trimmed)}&query=banana&pageSize=1&dataType=Foundation`
    );
    if (res.ok) {
      return { ok: true, message: 'Connected to USDA FoodData Central successfully.' };
    }
    if (res.status === 403 || res.status === 401) {
      return { ok: false, message: 'Invalid USDA API key. Verify your key from fdc.nal.usda.gov.' };
    }
    return { ok: false, message: `USDA API returned HTTP ${res.status}.` };
  } catch {
    return { ok: false, message: 'Network error while testing USDA FoodData Central connection.' };
  }
}
