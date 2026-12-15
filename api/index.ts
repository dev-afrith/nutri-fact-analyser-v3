import 'dotenv/config';
import express from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { collectGeminiKeys, GeminiKeyPool } from './_lib/geminiKeyPool.ts';

const DEFAULT_PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const FAST_MODEL = process.env.GEMINI_FAST_MODEL || 'gemini-3.5-flash-lite';

const geminiKeyPool = new GeminiKeyPool({
  restWindowMs: 1500,
  baseCooldownMs: 12000,
  maxCooldownMs: 60000,
});

interface RequestKeyRouting {
  headerKeys: string[];
  rotationHint: number;
}

function extractRequestKeyRouting(req: express.Request): RequestKeyRouting {
  const headerKeys: string[] = [];
  const candidates = [
    req.headers['x-gemini-backup-keys'],
    req.headers['x-gemini-backup-key'],
    req.headers['x-gemini-key'],
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      headerKeys.push(val);
    } else if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string' && item.trim()) {
          headerKeys.push(item);
        }
      }
    }
  }

  const rawHint = req.headers['x-gemini-rotation-hint'];
  const parsedHint =
    typeof rawHint === 'string' && /^\d+$/.test(rawHint.trim())
      ? Number.parseInt(rawHint.trim(), 10)
      : 0;

  return {
    headerKeys,
    rotationHint: Number.isFinite(parsedHint) ? parsedHint : 0,
  };
}

const geminiClients = new Map<string, GoogleGenAI>();

function getGeminiClient(apiKey: string): GoogleGenAI {
  let client = geminiClients.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    geminiClients.set(apiKey, client);
  }
  return client;
}

function getThinkingConfigForModel(model: string) {
  if (model === FAST_MODEL) {
    return undefined;
  }
  return { thinkingLevel: ThinkingLevel.LOW };
}

async function executeWithGeminiResilience<T>(
  routing: RequestKeyRouting,
  primaryModel: string,
  operation: (ai: GoogleGenAI, model: string, signal: AbortSignal) => Promise<T>,
  attemptTimeoutMs = 24000
): Promise<T> {
  const keys = collectGeminiKeys(process.env, routing.headerKeys);
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }

  const fallbackModel = primaryModel !== FAST_MODEL ? FAST_MODEL : DEFAULT_PRIMARY_MODEL;
  const attempts = geminiKeyPool.buildAttemptPlan(
    keys,
    primaryModel,
    fallbackModel,
    routing.rotationHint,
    Date.now(),
    4
  );

  let lastError: unknown = null;

  for (let i = 0; i < attempts.length; i++) {
    const { model: currentModel, key: selectedKey, keyIndex } = attempts[i];
    geminiKeyPool.markAttemptStarted(selectedKey, keyIndex, keys.length, Date.now());

    // Fail over quickly to the next rotated key when multiple keys are available
    const effectiveTimeoutMs =
      keys.length >= 2 && i === 0
        ? Math.min(attemptTimeoutMs, 9500)
        : keys.length >= 2 && i < attempts.length - 1
          ? Math.min(attemptTimeoutMs, 13000)
          : attemptTimeoutMs;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);
    try {
      const client = getGeminiClient(selectedKey);
      const result = await operation(client, currentModel, controller.signal);
      geminiKeyPool.markAttemptSucceeded(selectedKey, Date.now());
      return result;
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTimeout = err instanceof Error && err.name === 'AbortError';
      const isAuthFailure =
        msg.includes('403') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID');
      const isRecoverable =
        isTimeout ||
        msg.includes('502') ||
        msg.includes('503') ||
        msg.includes('504') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('high demand') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('overloaded') ||
        msg.includes('timed out') ||
        msg.includes('ECONNRESET') ||
        msg.includes('fetch failed');

      if (isRecoverable || (isAuthFailure && i < attempts.length - 1)) {
        geminiKeyPool.markAttemptFailed(selectedKey, true, Date.now());
        if (keys.length === 1 && i < attempts.length - 1) {
          await new Promise((r) => setTimeout(r, 150));
        }
        continue;
      }

      geminiKeyPool.markAttemptFailed(selectedKey, false, Date.now());
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      message:
        'Gemini API key is missing on the server. Please configure GEMINI_API_KEY in your environment variables.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'Gemini API authentication failed. Please verify your configured GEMINI_API_KEY environment variables.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Gemini API rate limit reached across configured keys. Add another backup key (GEMINI_API_KEY_2 / GEMINI_API_KEY_3) or retry shortly.',
    };
  }
  if (raw.includes('503') || raw.includes('504') || raw.includes('UNAVAILABLE') || raw.includes('high demand') || raw.includes('timed out')) {
    return {
      status: 503,
      message:
        'Gemini is experiencing temporary high demand or slow response. Please tap Analyze again or add extra backup API keys in environment variables.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to process request with Gemini API.',
  };
}

const app = express();
app.use(express.json({ limit: '20mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  const keys = collectGeminiKeys(process.env);
  const poolStats = geminiKeyPool.getStats(keys, Date.now());
  res.json({
    ok: true,
    primaryModel: DEFAULT_PRIMARY_MODEL,
    fastModel: FAST_MODEL,
    ...poolStats,
  });
});

const MEAL_SCAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    scanType: { type: Type.STRING },
    summary: { type: Type.STRING },
    confidenceScore: { type: Type.NUMBER },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          estimatedGrams: { type: Type.NUMBER },
          servingUnit: { type: Type.STRING },
          caloriesPer100g: { type: Type.NUMBER },
          proteinPer100g: { type: Type.NUMBER },
          carbsPer100g: { type: Type.NUMBER },
          fatPer100g: { type: Type.NUMBER },
          fiberPer100g: { type: Type.NUMBER },
          detectedAllergens: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          subComponents: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          ingredientsText: { type: Type.STRING },
        },
        required: [
          'name',
          'estimatedGrams',
          'servingUnit',
          'caloriesPer100g',
          'proteinPer100g',
          'carbsPer100g',
          'fatPer100g',
          'fiberPer100g',
          'detectedAllergens',
          'subComponents',
          'ingredientsText',
        ],
      },
    },
  },
  required: ['scanType', 'summary', 'confidenceScore', 'items'],
};

const LABEL_SCAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    scanType: { type: Type.STRING },
    summary: { type: Type.STRING },
    confidenceScore: { type: Type.NUMBER },
    rawLabelText: { type: Type.STRING },
    disclaimer: { type: Type.STRING },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          estimatedGrams: { type: Type.NUMBER },
          servingUnit: { type: Type.STRING },
          caloriesPer100g: { type: Type.NUMBER },
          proteinPer100g: { type: Type.NUMBER },
          carbsPer100g: { type: Type.NUMBER },
          fatPer100g: { type: Type.NUMBER },
          fiberPer100g: { type: Type.NUMBER },
          ironPer100g: { type: Type.NUMBER },
          calciumPer100g: { type: Type.NUMBER },
          vitaminDPer100g: { type: Type.NUMBER },
          potassiumPer100g: { type: Type.NUMBER },
          vitaminCPer100g: { type: Type.NUMBER },
          vitaminB12Per100g: { type: Type.NUMBER },
          detectedAllergens: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          subComponents: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          ingredientsText: { type: Type.STRING },
          isIngredientDataComplete: { type: Type.BOOLEAN },
        },
        required: [
          'name',
          'estimatedGrams',
          'servingUnit',
          'caloriesPer100g',
          'proteinPer100g',
          'carbsPer100g',
          'fatPer100g',
          'fiberPer100g',
          'detectedAllergens',
          'subComponents',
          'ingredientsText',
          'isIngredientDataComplete',
        ],
      },
    },
  },
  required: ['scanType', 'summary', 'confidenceScore', 'items'],
};

// 1. AI Food Image & Nutrition Label Scanner
app.post('/api/gemini/scan', async (req, res) => {
  try {
    const { imageBase64, mimeType, mode = 'meal', userAllergies = [] } = req.body ?? {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Image data is required.' });
      return;
    }

    const keyRouting = extractRequestKeyRouting(req);
    const safeMime =
      typeof mimeType === 'string' && mimeType.startsWith('image/')
        ? mimeType
        : 'image/jpeg';

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const allergiesContext =
      Array.isArray(userAllergies) && userAllergies.length > 0
        ? `User allergies: ${userAllergies.join(', ')}. Include matching allergy names in detectedAllergens and key suspected ingredients in ingredientsText and subComponents.`
        : 'Flag major allergens (Peanuts, Milk, Eggs, Soy, Wheat, Fish, Shellfish, Tree nuts) if present.';

    const promptText =
      mode === 'label'
        ? `Extract product name, serving grams, per-100g macros & printed micronutrients (use -1 if not printed), full ingredientsText, and set isIngredientDataComplete true only if an ingredient list is readable. ${allergiesContext}`
        : `Identify up to 6 main visible food items concisely (regional dishes included). Estimate grams, per-100g macros, up to 4 short subComponents, concise ingredientsText, and allergens. Keep summary under 18 words. ${allergiesContext}`;

    const response = await executeWithGeminiResilience(
      keyRouting,
      FAST_MODEL,
      async (ai, model, signal) => {
        return ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: safeMime,
                  data: cleanBase64,
                },
              },
              { text: promptText },
            ],
          },
          config: {
            abortSignal: signal,
            responseMimeType: 'application/json',
            responseSchema: mode === 'label' ? LABEL_SCAN_SCHEMA : MEAL_SCAN_SCHEMA,
            thinkingConfig: getThinkingConfigForModel(model),
          },
        });
      },
      24000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    if (Array.isArray(parsed.items)) {
      parsed.items = parsed.items.map((item: Record<string, unknown>) => {
        const rawAllergens = Array.isArray(item.detectedAllergens)
          ? item.detectedAllergens.map((a) => String(a))
          : Array.isArray(item.potentialAllergens)
            ? item.potentialAllergens.map((a) => String(a))
            : [];
        const rawSubComponents = Array.isArray(item.subComponents)
          ? item.subComponents.map((s) => String(s))
          : [];
        const rawIngredients = typeof item.ingredientsText === 'string' ? item.ingredientsText : '';
        return {
          ...item,
          detectedAllergens: rawAllergens,
          potentialAllergens: rawAllergens,
          subComponents: rawSubComponents,
          ingredientsText: rawIngredients,
          ironPer100g:
            typeof item.ironPer100g === 'number' && item.ironPer100g >= 0
              ? item.ironPer100g
              : null,
          calciumPer100g:
            typeof item.calciumPer100g === 'number' && item.calciumPer100g >= 0
              ? item.calciumPer100g
              : null,
          vitaminB12Per100g:
            typeof item.vitaminB12Per100g === 'number' && item.vitaminB12Per100g >= 0
              ? item.vitaminB12Per100g
              : null,
          vitaminDPer100g:
            typeof item.vitaminDPer100g === 'number' && item.vitaminDPer100g >= 0
              ? item.vitaminDPer100g
              : null,
          potassiumPer100g:
            typeof item.potassiumPer100g === 'number' && item.potassiumPer100g >= 0
              ? item.potassiumPer100g
              : null,
          vitaminCPer100g:
            typeof item.vitaminCPer100g === 'number' && item.vitaminCPer100g >= 0
              ? item.vitaminCPer100g
              : null,
          isIngredientDataComplete:
            mode === 'label'
              ? Boolean(item.isIngredientDataComplete && rawIngredients)
              : false,
        };
      });
    }

    res.json(parsed);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 2. Allergen Derivative Interpretation
app.post('/api/gemini/allergens', async (req, res) => {
  try {
    const { foodName = '', ingredientsText = '', userAllergies = [] } = req.body ?? {};
    if (!ingredientsText || typeof ingredientsText !== 'string' || !ingredientsText.trim()) {
      res.json({
        matchedAllergens: [],
        hiddenDerivatives: [],
        isIngredientDataComplete: false,
        safetySummary: 'Allergen safety unverified — ingredient data incomplete.',
      });
      return;
    }

    const keyRouting = extractRequestKeyRouting(req);
    const allergiesList = Array.isArray(userAllergies) ? userAllergies : [];

    const prompt = `You are a food allergen safety analyst. Analyze the food name and raw ingredient string for BOTH explicit allergens and hidden allergen derivatives (for example: whey, casein, caseinate, ghee, paneer, lactose -> Milk; arachis, groundnut, mandelonas -> Peanuts; semolina, rava, maida, atta, spelt, kamut, durum -> Wheat; soy lecithin, edamame, tamari, miso, tofu -> Soy; albumin, lysozyme, ovalbumin, mayonnaise -> Eggs; surimi, anchovy -> Fish; glucosamine, prawn, shrimp, krill -> Shellfish; marzipan, praline, almond, cashew, pistachio -> Tree nuts).

Food Name: ${foodName || 'Unspecified food'}
Ingredients List: ${ingredientsText}
User's Active Allergies: ${allergiesList.length > 0 ? allergiesList.join(', ') : 'None specified (check major 8 allergens)'}

Identify every matched allergen (marking matchesUserAllergy: true if it matches any of the user's active allergies).`;

    const response = await executeWithGeminiResilience(
      keyRouting,
      FAST_MODEL,
      async (ai, model, signal) => {
        return ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            abortSignal: signal,
            responseMimeType: 'application/json',
            thinkingConfig: getThinkingConfigForModel(model),
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                matchedAllergens: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      allergen: {
                        type: Type.STRING,
                        description: 'Canonical allergen name, e.g., Milk, Peanuts, Wheat',
                      },
                      triggerIngredient: {
                        type: Type.STRING,
                        description: 'Exact word or phrase in the ingredients list',
                      },
                      explanation: {
                        type: Type.STRING,
                        description: 'Why this ingredient maps to the allergen',
                      },
                      matchesUserAllergy: { type: Type.BOOLEAN },
                    },
                    required: [
                      'allergen',
                      'triggerIngredient',
                      'explanation',
                      'matchesUserAllergy',
                    ],
                  },
                },
                isIngredientDataComplete: { type: Type.BOOLEAN },
                safetySummary: { type: Type.STRING },
              },
              required: ['matchedAllergens', 'isIngredientDataComplete', 'safetySummary'],
            },
          },
        });
      },
      16000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    res.json(parsed);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 3. Fast Context-Aware AI Nutrition Chatbot (Powered by gemini-3.5-flash-lite)
app.post('/api/gemini/chat', async (req, res) => {
  try {
    const { messages = [], context = {} } = req.body ?? {};
    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'At least one message is required.' });
      return;
    }

    const keyRouting = extractRequestKeyRouting(req);

    const systemInstruction = `You are NutriFact AI, an evidence-based, rapid personal nutrition coach.
Grounded strictly in the user's profile and daily intake:
${JSON.stringify(context, null, 2)}

CORE GUIDANCE RULES:
1. DIETARY ACCURACY: Strictly respect ${context?.profile?.dietaryPreference || 'omnivore'}. NEVER recommend items triggering active allergies: ${(context?.allergies || []).join(', ') || 'none'}.
2. LIVE PACING: Factor in remaining ${context?.remainingToday?.calories ?? 0} kcal and ${context?.remainingToday?.proteinG ?? 0}g protein.
3. REGIONAL FOODS: Emphasize wholesome cultural foods (Dosa, Sambar, Idli, Dal, Paneer, Curd, Rice, Roti, Spinach) with practical portions.
4. NON-DIAGNOSTIC: Frame low micronutrients strictly as dietary intake gaps. Suggest whole foods.
5. CONCISE & FAST: Keep answers crisp, warm, scannable (under 160 words). Use clear bullet points.`;

    const contents = messages.slice(-10).map((m: { role: string; text: string }) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.text || '') }],
    }));

    const response = await executeWithGeminiResilience(
      keyRouting,
      FAST_MODEL,
      async (ai, model, signal) => {
        return ai.models.generateContent({
          model,
          contents,
          config: {
            abortSignal: signal,
            systemInstruction,
            thinkingConfig: getThinkingConfigForModel(model),
          },
        });
      },
      16000
    );

    res.json({
      reply: response.text ?? 'I could not generate a response right now. Please try again.',
      modelUsed: FAST_MODEL,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const MENU_SCAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    restaurantName: { type: Type.STRING },
    cuisineSummary: { type: Type.STRING },
    summary: { type: Type.STRING },
    confidenceScore: { type: Type.NUMBER },
    dishes: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          category: { type: Type.STRING },
          description: { type: Type.STRING },
          cuisine: { type: Type.STRING },
          priceInr: { type: Type.NUMBER },
          dietaryClass: { type: Type.STRING },
          servingSizeLabel: { type: Type.STRING },
          servingGrams: { type: Type.NUMBER },
          calories: { type: Type.NUMBER },
          proteinG: { type: Type.NUMBER },
          carbsG: { type: Type.NUMBER },
          fatG: { type: Type.NUMBER },
          fiberG: { type: Type.NUMBER },
          sugarG: { type: Type.NUMBER },
          sodiumMg: { type: Type.NUMBER },
          nutritionSource: { type: Type.STRING },
          potentialAllergens: { type: Type.ARRAY, items: { type: Type.STRING } },
          ingredientsHint: { type: Type.STRING },
          isIngredientDataComplete: { type: Type.BOOLEAN },
        },
        required: [
          'name',
          'category',
          'cuisine',
          'dietaryClass',
          'servingSizeLabel',
          'servingGrams',
          'calories',
          'proteinG',
          'carbsG',
          'fatG',
        ],
      },
    },
  },
  required: ['cuisineSummary', 'summary', 'confidenceScore', 'dishes'],
};

// 4. Restaurant Menu Scanner (images, multi-page, PDF, and manual dish enrichment)
app.post('/api/gemini/scan-menu', async (req, res) => {
  try {
    const { pages = [], manualDishes = [], userAllergies = [] } = req.body ?? {};
    const validPages = Array.isArray(pages)
      ? pages.filter(
          (p: unknown): p is { dataBase64: string; mimeType: string } =>
            Boolean(
              p &&
                typeof p === 'object' &&
                typeof (p as { dataBase64?: unknown }).dataBase64 === 'string' &&
                (p as { dataBase64: string }).dataBase64.length > 0
            )
        )
      : [];
    const cleanManualDishes = Array.isArray(manualDishes)
      ? manualDishes.map((d) => String(d || '').trim()).filter(Boolean).slice(0, 20)
      : [];

    if (validPages.length === 0 && cleanManualDishes.length === 0) {
      res.status(400).json({ error: 'Upload at least one menu image/PDF or enter dish names.' });
      return;
    }

    const keyRouting = extractRequestKeyRouting(req);
    const allergiesContext =
      Array.isArray(userAllergies) && userAllergies.length > 0
        ? `User allergies: ${userAllergies.join(', ')}. Flag any likely allergen triggers in potentialAllergens.`
        : 'Flag major allergens (Peanuts, Milk, Eggs, Soy, Wheat, Fish, Shellfish, Tree nuts, Sesame) when likely.';

    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
    for (const page of validPages.slice(0, 6)) {
      const safeMime =
        page.mimeType === 'application/pdf' || page.mimeType.startsWith('image/')
          ? page.mimeType
          : 'image/jpeg';
      const cleanData = page.dataBase64.includes(',')
        ? page.dataBase64.split(',')[1]
        : page.dataBase64;
      parts.push({ inlineData: { mimeType: safeMime, data: cleanData } });
    }

    const manualHint =
      cleanManualDishes.length > 0
        ? `Also include and estimate nutrition for these manually entered dishes: ${cleanManualDishes.join(', ')}.`
        : '';

    parts.push({
      text: `Extract restaurant menu dishes (Indian, South Indian, North Indian, and international cuisines supported). For each dish extract name, category (Starter, Main, Bread, Rice, Beverage, Dessert, etc.), short description, cuisine, priceInr (-1 if not shown), dietaryClass ('Vegetarian' | 'Eggetarian' | 'Non-Vegetarian' | 'Unknown'), realistic servingSizeLabel & servingGrams, and per-serving estimates for calories, proteinG, carbsG, fatG, fiberG, sugarG, sodiumMg (use -1 if genuinely unknown). Set nutritionSource to 'restaurant_verified' ONLY if exact calories/macros are printed on the menu, otherwise 'estimated'. Set isIngredientDataComplete to false unless full ingredients are printed. ${manualHint} ${allergiesContext}`,
    });

    const response = await executeWithGeminiResilience(
      keyRouting,
      FAST_MODEL,
      async (ai, model, signal) => {
        return ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            abortSignal: signal,
            responseMimeType: 'application/json',
            responseSchema: MENU_SCAN_SCHEMA,
            thinkingConfig: getThinkingConfigForModel(model),
          },
        });
      },
      28000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
    const rawDishes = Array.isArray(parsed.dishes) ? parsed.dishes : [];
    const numOrNull = (val: unknown) =>
      typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.round(val * 10) / 10 : null;

    const dishes = rawDishes.map((d: Record<string, unknown>, idx: number) => {
      const rawDietary = String(d.dietaryClass || 'Unknown');
      const dietaryClass =
        rawDietary === 'Vegetarian' || rawDietary === 'Eggetarian' || rawDietary === 'Non-Vegetarian'
          ? rawDietary
          : 'Unknown';
      return {
        id: `menu_dish_${Date.now()}_${idx}`,
        name: String(d.name || `Dish ${idx + 1}`).trim(),
        category: String(d.category || 'Main Course').trim(),
        description: String(d.description || '').trim(),
        cuisine: String(d.cuisine || 'Indian').trim(),
        priceInr: numOrNull(d.priceInr),
        dietaryClass,
        servingSizeLabel: String(d.servingSizeLabel || '1 serving').trim(),
        servingGrams:
          typeof d.servingGrams === 'number' && d.servingGrams > 0 ? Math.round(d.servingGrams) : 250,
        calories: numOrNull(d.calories),
        proteinG: numOrNull(d.proteinG),
        carbsG: numOrNull(d.carbsG),
        fatG: numOrNull(d.fatG),
        fiberG: numOrNull(d.fiberG),
        sugarG: numOrNull(d.sugarG),
        sodiumMg: numOrNull(d.sodiumMg),
        nutritionSource: d.nutritionSource === 'restaurant_verified' ? 'restaurant_verified' : 'estimated',
        potentialAllergens: Array.isArray(d.potentialAllergens)
          ? d.potentialAllergens.map((a) => String(a))
          : [],
        ingredientsHint: String(d.ingredientsHint || '').trim(),
        isIngredientDataComplete: Boolean(d.isIngredientDataComplete),
      };
    });

    res.json({
      restaurantName: typeof parsed.restaurantName === 'string' ? parsed.restaurantName : '',
      cuisineSummary: String(parsed.cuisineSummary || 'Mixed Cuisine'),
      summary: String(parsed.summary || `Extracted ${dishes.length} menu items.`),
      confidenceScore: typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 0.8,
      disclaimer:
        'Menu nutrition values marked as Estimated are AI/reference approximations for standard portions. Restaurant recipes and oil/ghee quantities vary.',
      dishes,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

const PRODUCT_NUTRIENTS_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    calories: { type: Type.NUMBER },
    proteinG: { type: Type.NUMBER },
    carbsG: { type: Type.NUMBER },
    totalSugarG: { type: Type.NUMBER },
    addedSugarG: { type: Type.NUMBER },
    totalFatG: { type: Type.NUMBER },
    saturatedFatG: { type: Type.NUMBER },
    transFatG: { type: Type.NUMBER },
    fiberG: { type: Type.NUMBER },
    sodiumMg: { type: Type.NUMBER },
    calciumMg: { type: Type.NUMBER },
    ironMg: { type: Type.NUMBER },
  },
};

const PRODUCT_SCAN_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    brand: { type: Type.STRING },
    category: { type: Type.STRING },
    barcode: { type: Type.STRING },
    servingSizeValue: { type: Type.NUMBER },
    servingSizeUnit: { type: Type.STRING },
    netQuantityValue: { type: Type.NUMBER },
    netQuantityUnit: { type: Type.STRING },
    priceInr: { type: Type.NUMBER },
    per100: PRODUCT_NUTRIENTS_SCHEMA,
    perServing: PRODUCT_NUTRIENTS_SCHEMA,
    ingredientsText: { type: Type.STRING },
    potentialAllergens: { type: Type.ARRAY, items: { type: Type.STRING } },
    isIngredientDataComplete: { type: Type.BOOLEAN },
    confidenceScore: { type: Type.NUMBER },
    notes: { type: Type.STRING },
  },
  required: ['name', 'per100', 'isIngredientDataComplete', 'confidenceScore'],
};

// 5. Packaged Product Nutrition Label OCR
app.post('/api/gemini/scan-product', async (req, res) => {
  try {
    const { imageBase64, mimeType, barcode, productHint, userAllergies = [] } = req.body ?? {};
    if (!imageBase64 && !barcode && !productHint) {
      res.status(400).json({ error: 'Product label image, barcode, or product name is required.' });
      return;
    }

    const keyRouting = extractRequestKeyRouting(req);
    const allergiesContext =
      Array.isArray(userAllergies) && userAllergies.length > 0
        ? `User allergies: ${userAllergies.join(', ')}. Flag matching triggers in potentialAllergens.`
        : 'Flag major allergens (Peanuts, Milk, Eggs, Soy, Wheat, Fish, Shellfish, Tree nuts) if present.';

    const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
    if (typeof imageBase64 === 'string' && imageBase64.length > 0) {
      const safeMime =
        typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      parts.push({ inlineData: { mimeType: safeMime, data: cleanBase64 } });
    }

    parts.push({
      text: `Extract packaged food product nutrition facts accurately for product comparison. ${barcode ? `Barcode: ${barcode}. ` : ''}${productHint ? `Product hint: ${productHint}. ` : ''}Return per100 (per 100g or 100ml) and perServing (if printed) for calories, proteinG, carbsG, totalSugarG, addedSugarG, totalFatG, saturatedFatG, transFatG, fiberG, sodiumMg, calciumMg, ironMg. CRITICAL: Use -1 for ANY nutrient that is NOT printed or unreadable—never guess or substitute 0 for missing nutrients. Extract servingSizeValue & servingSizeUnit ('g' or 'ml'), netQuantityValue & netQuantityUnit ('g' or 'ml'), priceInr (-1 if not printed), full ingredientsText, and set isIngredientDataComplete true ONLY if the full ingredients list is clearly readable. ${allergiesContext}`,
    });

    const response = await executeWithGeminiResilience(
      keyRouting,
      FAST_MODEL,
      async (ai, model, signal) => {
        return ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            abortSignal: signal,
            responseMimeType: 'application/json',
            responseSchema: PRODUCT_SCAN_SCHEMA,
            thinkingConfig: getThinkingConfigForModel(model),
          },
        });
      },
      26000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
    const normVal = (val: unknown) =>
      typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : null;
    const normBlock = (obj: unknown) => {
      const src = obj && typeof obj === 'object' ? (obj as Record<string, unknown>) : {};
      return {
        calories: normVal(src.calories),
        proteinG: normVal(src.proteinG),
        carbsG: normVal(src.carbsG),
        totalSugarG: normVal(src.totalSugarG),
        addedSugarG: normVal(src.addedSugarG),
        totalFatG: normVal(src.totalFatG),
        saturatedFatG: normVal(src.saturatedFatG),
        transFatG: normVal(src.transFatG),
        fiberG: normVal(src.fiberG),
        sodiumMg: normVal(src.sodiumMg),
        calciumMg: normVal(src.calciumMg),
        ironMg: normVal(src.ironMg),
      };
    };

    const rawIngredients = typeof parsed.ingredientsText === 'string' ? parsed.ingredientsText.trim() : '';
    const servingUnit = parsed.servingSizeUnit === 'ml' ? 'ml' : 'g';
    const netUnit = parsed.netQuantityUnit === 'ml' ? 'ml' : 'g';

    res.json({
      id: `prod_${Date.now()}`,
      name: String(parsed.name || productHint || 'Scanned Product').trim(),
      brand: String(parsed.brand || '').trim(),
      category: String(parsed.category || 'Packaged Food').trim(),
      barcode: String(parsed.barcode || barcode || '').trim() || undefined,
      servingSizeValue: normVal(parsed.servingSizeValue),
      servingSizeUnit: servingUnit,
      netQuantityValue: normVal(parsed.netQuantityValue),
      netQuantityUnit: netUnit,
      priceInr: normVal(parsed.priceInr),
      per100: normBlock(parsed.per100),
      perServing: parsed.perServing ? normBlock(parsed.perServing) : null,
      ingredientsText: rawIngredients || null,
      potentialAllergens: Array.isArray(parsed.potentialAllergens)
        ? parsed.potentialAllergens.map((a) => String(a))
        : [],
      isIngredientDataComplete: Boolean(parsed.isIngredientDataComplete && rawIngredients.length > 0),
      source: 'ai_ocr',
      confidenceScore: typeof parsed.confidenceScore === 'number' ? parsed.confidenceScore : 0.75,
      notes: typeof parsed.notes === 'string' ? parsed.notes : undefined,
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Ensure unknown /api/* paths always return JSON instead of HTML 404 pages
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Ensure Express middleware errors on /api/* always return JSON instead of HTML error pages
app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const errObj = err as { status?: number; statusCode?: number; type?: string; message?: string };
  const status = errObj?.status || errObj?.statusCode || (errObj?.type === 'entity.too.large' ? 413 : 500);
  const message =
    status === 413
      ? 'Uploaded photo is too large. Please choose a smaller image.'
      : errObj?.message || 'Unexpected API server error.';
  res.status(status).json({ error: message });
});

export default app;
