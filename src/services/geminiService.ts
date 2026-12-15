import {
  AllergenMatch,
  ChatMessage,
  DailyTotals,
  NutrientGapItem,
  NutritionTargets,
  PackagedProductData,
  RestaurantMenuScanResult,
  ScanResponse,
  UserProfile,
} from '../types/nutrition';
import {
  getScannerCacheEntry,
  getSecondaryGeminiKey,
  setScannerCacheEntry,
} from './storageService';

let clientRotationCounter = 0;

export function advanceClientRotationHint(): number {
  const current = clientRotationCounter;
  clientRotationCounter = (clientRotationCounter + 1) % 100000;
  return current;
}

export function resetClientRotationHintForTests(): void {
  clientRotationCounter = 0;
}

export function buildHeaders(rotationHint = advanceClientRotationHint()): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-gemini-rotation-hint': String(rotationHint),
  };

  if (typeof localStorage !== 'undefined') {
    const backupKey = getSecondaryGeminiKey();
    if (backupKey) {
      headers['x-gemini-backup-keys'] = backupKey;
      headers['x-gemini-backup-key'] = backupKey.split(/[,\n;]+/)[0]?.trim() || backupKey;
    }
  }

  return headers;
}

export async function parseJsonResponseSafe<T extends Record<string, unknown>>(
  res: Response,
  fallbackError: string
): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();

  if (!trimmed) {
    if (!res.ok) {
      throw new Error(`${fallbackError} (HTTP ${res.status}).`);
    }
    return {} as T;
  }

  if (trimmed.startsWith('<')) {
    if (res.status === 504 || res.status === 408) {
      throw new Error('Analysis timed out on the server. Please tap Analyze again or add an extra backup API key.');
    }
    if (res.status === 413) {
      throw new Error('Image payload was too large for the server. Please try a smaller photo.');
    }
    throw new Error(
      `The server returned an unexpected page (HTTP ${res.status || 502}) instead of JSON. Please try again shortly.`
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(res.ok ? 'Received malformed JSON response from the server.' : `${fallbackError} (HTTP ${res.status}).`);
  }
}

const RETRYABLE_HTTP_STATUSES = new Set([429, 502, 503, 504]);

export interface RotationRetryOptions {
  timeoutMs?: number;
  maxRetries?: number;
  retryDelaysMs?: number[];
  maxTotalElapsedMs?: number;
  fetchImpl?: typeof fetch;
}

export async function fetchWithRotationRetry(
  url: string,
  createInit: (rotationHint: number) => RequestInit,
  options?: RotationRetryOptions
): Promise<Response> {
  const timeoutMs = options?.timeoutMs ?? 28000;
  const maxRetries = options?.maxRetries ?? 2;
  const retryDelaysMs = options?.retryDelaysMs ?? [100, 250];
  const maxTotalElapsedMs = options?.maxTotalElapsedMs ?? 45000;
  const fetchFn = options?.fetchImpl ?? fetch;

  const startedAt = Date.now();
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const rotationHint = advanceClientRotationHint();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const init = createInit(rotationHint);
      const res = await fetchFn(url, { ...init, signal: controller.signal });
      clearTimeout(timer);

      const canRetryStatus =
        RETRYABLE_HTTP_STATUSES.has(res.status) &&
        attempt < maxRetries &&
        Date.now() - startedAt < maxTotalElapsedMs;

      if (!canRetryStatus) {
        return res;
      }

      const delay = retryDelaysMs[attempt] ?? retryDelaysMs[retryDelaysMs.length - 1] ?? 400;
      if (delay > 0) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
      continue;
    } catch (err) {
      clearTimeout(timer);
      const isAbort = err instanceof Error && err.name === 'AbortError';
      lastError = isAbort
        ? new Error('Analysis request took too long and timed out. Please try again.')
        : err;

      if (attempt < maxRetries && Date.now() - startedAt < maxTotalElapsedMs) {
        const delay = retryDelaysMs[attempt] ?? retryDelaysMs[retryDelaysMs.length - 1] ?? 400;
        if (delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
        continue;
      }
      throw lastError;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Unable to reach the Gemini analysis service.');
}

export async function scanFoodImage(params: {
  imageBase64: string;
  mimeType: string;
  mode: 'meal' | 'label';
  userAllergies: string[];
}): Promise<ScanResponse> {
  const res = await fetchWithRotationRetry(
    '/api/gemini/scan',
    (rotationHint) => ({
      method: 'POST',
      headers: buildHeaders(rotationHint),
      body: JSON.stringify(params),
    }),
    { timeoutMs: 30000, maxRetries: 2 }
  );

  const data = await parseJsonResponseSafe<Record<string, unknown>>(res, 'Failed to analyze food image');
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Failed to analyze food image.');
  }

  // Assign stable IDs and normalize allergen/sub-component fields for UI evaluation
  const items = Array.isArray(data.items)
    ? data.items.map((item: Record<string, unknown>, idx: number) => {
        const potentialAllergens = Array.isArray(item.potentialAllergens)
          ? item.potentialAllergens.map(String)
          : Array.isArray(item.detectedAllergens)
            ? item.detectedAllergens.map(String)
            : [];
        const subComponents = Array.isArray(item.subComponents)
          ? item.subComponents.map(String)
          : [];
        const ingredientsText = typeof item.ingredientsText === 'string' ? item.ingredientsText : '';
        return {
          ...item,
          id: `scan-item-${Date.now()}-${idx}`,
          potentialAllergens,
          subComponents,
          ingredientsText,
        };
      })
    : [];

  return {
    ...data,
    items,
  } as ScanResponse;
}

export interface GeminiAllergenAnalysisResponse {
  matchedAllergens: AllergenMatch[];
  isIngredientDataComplete: boolean;
  safetySummary: string;
}

export async function analyzeAllergenDerivatives(params: {
  foodName: string;
  ingredientsText: string;
  userAllergies: string[];
}): Promise<GeminiAllergenAnalysisResponse> {
  const res = await fetchWithRotationRetry(
    '/api/gemini/allergens',
    (rotationHint) => ({
      method: 'POST',
      headers: buildHeaders(rotationHint),
      body: JSON.stringify(params),
    }),
    { timeoutMs: 22000, maxRetries: 2 }
  );

  const data = await parseJsonResponseSafe<Record<string, unknown>>(
    res,
    'Failed to analyze ingredient allergens'
  );
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Failed to analyze ingredient allergens.');
  }

  return data as unknown as GeminiAllergenAnalysisResponse;
}

export async function sendNutritionChat(params: {
  messages: Array<{ role: ChatMessage['role']; text: string }>;
  profile: UserProfile;
  targets: NutritionTargets;
  todayTotals: DailyTotals;
  nutrientGaps: NutrientGapItem[];
}): Promise<string> {
  const remaining = {
    calories: Math.max(0, params.targets.calories - params.todayTotals.calories),
    proteinG: Math.max(0, Math.round((params.targets.proteinG - params.todayTotals.proteinG) * 10) / 10),
    carbsG: Math.max(0, Math.round((params.targets.carbsG - params.todayTotals.carbsG) * 10) / 10),
    fatG: Math.max(0, Math.round((params.targets.fatG - params.todayTotals.fatG) * 10) / 10),
    fiberG: Math.max(0, Math.round((params.targets.fiberG - params.todayTotals.fiberG) * 10) / 10),
    waterMl: Math.max(0, params.targets.waterMl - params.todayTotals.waterMl),
  };

  const context = {
    profile: {
      name: params.profile.name,
      age: params.profile.age,
      gender: params.profile.gender,
      bmi: params.targets.bmi,
      fitnessGoal: params.profile.fitnessGoal,
      dietaryPreference: params.profile.dietaryPreference,
      foodPreferences: params.profile.foodPreferences,
    },
    allergies: params.profile.allergies,
    dailyTargets: {
      calories: params.targets.calories,
      proteinG: params.targets.proteinG,
      carbsG: params.targets.carbsG,
      fatG: params.targets.fatG,
      fiberG: params.targets.fiberG,
      waterMl: params.targets.waterMl,
    },
    todayConsumed: {
      calories: params.todayTotals.calories,
      proteinG: params.todayTotals.proteinG,
      carbsG: params.todayTotals.carbsG,
      fatG: params.todayTotals.fatG,
      fiberG: params.todayTotals.fiberG,
      waterMl: params.todayTotals.waterMl,
    },
    remainingToday: remaining,
    dietaryIntakeGaps: params.nutrientGaps
      .filter((g) => g.status === 'Dietary Intake Gap')
      .map((g) => `${g.label}: ${g.intake}${g.unit} / ${g.target}${g.unit} (${g.percentOfTarget}%)`),
  };

  const res = await fetchWithRotationRetry(
    '/api/gemini/chat',
    (rotationHint) => ({
      method: 'POST',
      headers: buildHeaders(rotationHint),
      body: JSON.stringify({
        messages: params.messages,
        context,
      }),
    }),
    { timeoutMs: 22000, maxRetries: 2 }
  );

  const data = await parseJsonResponseSafe<Record<string, unknown>>(
    res,
    'Failed to get response from AI Nutrition Coach'
  );
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Failed to get response from AI Nutrition Coach.');
  }

  return (typeof data.reply === 'string' ? data.reply : '') || 'I could not generate a response right now. Please try again.';
}

const inFlightScans = new Map<string, Promise<unknown>>();

function buildPayloadFingerprint(parts: Array<string | undefined>): string {
  const joined = parts.filter(Boolean).join('|');
  let hash = 2166136261;
  for (let i = 0; i < joined.length; i++) {
    hash ^= joined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fp_${(hash >>> 0).toString(16)}_${joined.length}`;
}

export async function scanRestaurantMenu(params: {
  pages: Array<{ dataBase64: string; mimeType: string }>;
  manualDishes?: string[];
  userAllergies?: string[];
}): Promise<RestaurantMenuScanResult> {
  const cacheKey = `menu_${buildPayloadFingerprint([
    ...params.pages.map((p) => `${p.mimeType}:${p.dataBase64.slice(0, 120)}:${p.dataBase64.length}`),
    ...(params.manualDishes || []),
    ...(params.userAllergies || []),
  ])}`;

  const cached = getScannerCacheEntry<RestaurantMenuScanResult>(cacheKey);
  if (cached) return cached;

  const existing = inFlightScans.get(cacheKey);
  if (existing) {
    return existing as Promise<RestaurantMenuScanResult>;
  }

  const run = (async (): Promise<RestaurantMenuScanResult> => {
    const res = await fetchWithRotationRetry(
      '/api/gemini/scan-menu',
      (rotationHint) => ({
        method: 'POST',
        headers: buildHeaders(rotationHint),
        body: JSON.stringify(params),
      }),
      { timeoutMs: 26000, maxRetries: 2, retryDelaysMs: [100, 250] }
    );

    const data = await parseJsonResponseSafe<Record<string, unknown>>(
      res,
      'Failed to analyze restaurant menu'
    );
    if (!res.ok) {
      throw new Error(
        typeof data.error === 'string'
          ? data.error
          : 'Could not read menu clearly. Try a sharper photo or enter dishes manually.'
      );
    }

    const result = data as unknown as RestaurantMenuScanResult;
    if (Array.isArray(result.dishes) && result.dishes.length > 0) {
      setScannerCacheEntry(cacheKey, result);
    }
    return result;
  })();

  inFlightScans.set(cacheKey, run);
  try {
    return await run;
  } finally {
    inFlightScans.delete(cacheKey);
  }
}

export async function scanPackagedProduct(params: {
  imageBase64?: string;
  mimeType?: string;
  barcode?: string;
  productHint?: string;
  userAllergies?: string[];
}): Promise<PackagedProductData> {
  const cacheKey = `product_${buildPayloadFingerprint([
    params.imageBase64 ? `${params.imageBase64.slice(0, 120)}:${params.imageBase64.length}` : undefined,
    params.barcode,
    params.productHint,
    ...(params.userAllergies || []),
  ])}`;

  const cached = getScannerCacheEntry<PackagedProductData>(cacheKey);
  if (cached) return cached;

  const existing = inFlightScans.get(cacheKey);
  if (existing) {
    return existing as Promise<PackagedProductData>;
  }

  const run = (async (): Promise<PackagedProductData> => {
    const res = await fetchWithRotationRetry(
      '/api/gemini/scan-product',
      (rotationHint) => ({
        method: 'POST',
        headers: buildHeaders(rotationHint),
        body: JSON.stringify(params),
      }),
      { timeoutMs: 24000, maxRetries: 2, retryDelaysMs: [100, 250] }
    );

    const data = await parseJsonResponseSafe<Record<string, unknown>>(
      res,
      'Failed to extract product nutrition label'
    );
    if (!res.ok) {
      throw new Error(
        typeof data.error === 'string'
          ? data.error
          : 'Could not read nutrition label clearly. Try a closer photo or enter details manually.'
      );
    }

    const result = data as unknown as PackagedProductData;
    setScannerCacheEntry(cacheKey, result);
    return result;
  })();

  inFlightScans.set(cacheKey, run);
  try {
    return await run;
  } finally {
    inFlightScans.delete(cacheKey);
  }
}
