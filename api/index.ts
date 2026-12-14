import 'dotenv/config';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';

const DEFAULT_PRIMARY_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const FAST_MODEL = 'gemini-3.5-flash-lite';

function getAvailableGeminiKeys(customKey?: string): string[] {
  const keys: string[] = [];
  if (customKey && typeof customKey === 'string' && customKey.trim().length > 10) {
    keys.push(customKey.trim());
  }
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    keys.push(process.env.GEMINI_API_KEY.trim());
  }
  if (process.env.GEMINI_API_KEY_SECONDARY && process.env.GEMINI_API_KEY_SECONDARY.trim()) {
    keys.push(process.env.GEMINI_API_KEY_SECONDARY.trim());
  }
  if (process.env.GEMINI_BACKUP_API_KEY && process.env.GEMINI_BACKUP_API_KEY.trim()) {
    keys.push(process.env.GEMINI_BACKUP_API_KEY.trim());
  }
  return Array.from(new Set(keys));
}

let keyRotationIndex = 0;

function getGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function executeWithGeminiResilience<T>(
  customKey: string | undefined,
  primaryModel: string,
  operation: (ai: GoogleGenAI, model: string) => Promise<T>
): Promise<T> {
  const keys = getAvailableGeminiKeys(customKey);
  if (keys.length === 0) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }

  const modelsToTry = [primaryModel];
  if (primaryModel !== FAST_MODEL) {
    modelsToTry.push(FAST_MODEL);
  } else if (primaryModel !== DEFAULT_PRIMARY_MODEL) {
    modelsToTry.push(DEFAULT_PRIMARY_MODEL);
  }

  let lastError: unknown = null;

  for (let m = 0; m < modelsToTry.length; m++) {
    const currentModel = modelsToTry[m];
    for (let k = 0; k < keys.length; k++) {
      const selectedKey = keys[(keyRotationIndex + k) % keys.length];
      try {
        const client = getGeminiClient(selectedKey);
        const result = await operation(client, currentModel);
        keyRotationIndex = (keyRotationIndex + 1) % keys.length;
        return result;
      } catch (err: unknown) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isRecoverable =
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('429') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('overloaded') ||
          msg.includes('fetch failed');

        if (isRecoverable) {
          // Wait brief delay before retry with next key or fallback model
          await new Promise((r) => setTimeout(r, 200));
          continue;
        }
        throw err;
      }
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
        'Gemini API authentication failed. Please verify your GEMINI_API_KEY in environment variables or Settings.',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message:
        'Gemini API rate limit reached. Key rotation attempted; please wait a moment or provide a backup key.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message:
        'Gemini service is experiencing high demand. Please try again or add a secondary API key in Settings.',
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
  const keys = getAvailableGeminiKeys();
  res.json({
    ok: true,
    primaryModel: DEFAULT_PRIMARY_MODEL,
    fastModel: FAST_MODEL,
    configuredKeysCount: keys.length,
  });
});

// 1. AI Food Image & Nutrition Label Scanner
app.post('/api/gemini/scan', async (req, res) => {
  try {
    const { imageBase64, mimeType, mode = 'meal', userAllergies = [] } = req.body ?? {};
    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Image data is required.' });
      return;
    }

    const customKey = (req.headers['x-gemini-backup-key'] || req.headers['x-gemini-key']) as string | undefined;
    const safeMime =
      typeof mimeType === 'string' && mimeType.startsWith('image/')
        ? mimeType
        : 'image/jpeg';

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const allergiesContext =
      Array.isArray(userAllergies) && userAllergies.length > 0
        ? `The user has these active allergies: ${userAllergies.join(', ')}. Flag any suspected or known triggers.`
        : 'No user allergies are currently saved, still list common major allergens (Peanuts, Milk, Eggs, Soy, Wheat, Fish, Shellfish, Tree nuts) if present.';

    const promptText =
      mode === 'label'
        ? `Analyze this packaged Nutrition Facts panel and/or Ingredient list image.
Extract the product name, serving size in grams, nutrition facts normalized per 100g (calories, protein, carbs, fat, fiber; and if explicitly printed on the label, iron mg, calcium mg, vitamin D mcg, potassium mg, vitamin C mg, vitamin B12 mcg — use -1 if NOT printed on the label; NEVER invent unprinted micronutrients).
Also transcribe the full ingredients list verbatim into ingredientsText, and set isIngredientDataComplete to true ONLY if a readable ingredient panel is present in the image.
${allergiesContext}`
        : `Analyze this food or meal photograph with clinical nutrition precision.
Identify every distinct food item visible, including regional dishes (such as Dosa, Masala Dosa, Sambar, Coconut Chutney, Dal, Paneer, Ragi, Roti, Idli, Rice, Curd, Spinach, Grilled Chicken, Egg, etc.).
Break composite dishes into clear sub-components where helpful.
Estimate portion weight in grams and give standard per-100g macro estimates (calories, protein, carbs, fat, fiber) plus realistic confidenceScore (0 to 100).
For visual-only meal photos where no printed packaged ingredient label is visible, set isIngredientDataComplete to false.
${allergiesContext}`;

    const response = await executeWithGeminiResilience(
      customKey,
      FAST_MODEL,
      async (ai, model) => {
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
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                scanType: {
                  type: Type.STRING,
                  description: 'Either "meal" or "label".',
                },
                summary: {
                  type: Type.STRING,
                  description: 'Concise 1-2 sentence summary of what was recognized.',
                },
                confidenceScore: {
                  type: Type.NUMBER,
                  description: 'Overall visual recognition confidence from 0 to 100.',
                },
                rawLabelText: {
                  type: Type.STRING,
                  description:
                    'Extracted raw ingredients or label text if a nutrition label was scanned, otherwise empty string.',
                },
                disclaimer: {
                  type: Type.STRING,
                  description: 'Brief portion confirmation note.',
                },
                items: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      estimatedGrams: { type: Type.NUMBER },
                      servingUnit: {
                        type: Type.STRING,
                        description: 'e.g. piece, bowl, cup, 100g, serving',
                      },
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
                      'ingredientsText',
                      'isIngredientDataComplete',
                    ],
                  },
                },
              },
              required: ['scanType', 'summary', 'confidenceScore', 'items'],
            },
          },
        });
      }
    );

    const parsed = JSON.parse((response.text ?? '{}').trim());
    if (Array.isArray(parsed.items)) {
      parsed.items = parsed.items.map((item: Record<string, unknown>) => ({
        ...item,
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
            ? Boolean(item.isIngredientDataComplete && item.ingredientsText)
            : false,
      }));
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

    const customKey = (req.headers['x-gemini-backup-key'] || req.headers['x-gemini-key']) as string | undefined;
    const allergiesList = Array.isArray(userAllergies) ? userAllergies : [];

    const prompt = `You are a food allergen safety analyst. Analyze the food name and raw ingredient string for BOTH explicit allergens and hidden allergen derivatives (for example: whey, casein, caseinate, ghee, paneer, lactose -> Milk; arachis, groundnut, mandelonas -> Peanuts; semolina, rava, maida, atta, spelt, kamut, durum -> Wheat; soy lecithin, edamame, tamari, miso, tofu -> Soy; albumin, lysozyme, ovalbumin, mayonnaise -> Eggs; surimi, anchovy -> Fish; glucosamine, prawn, shrimp, krill -> Shellfish; marzipan, praline, almond, cashew, pistachio -> Tree nuts).

Food Name: ${foodName || 'Unspecified food'}
Ingredients List: ${ingredientsText}
User's Active Allergies: ${allergiesList.length > 0 ? allergiesList.join(', ') : 'None specified (check major 8 allergens)'}

Identify every matched allergen (marking matchesUserAllergy: true if it matches any of the user's active allergies).`;

    const response = await executeWithGeminiResilience(
      customKey,
      FAST_MODEL,
      async (ai, model) => {
        return ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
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
      }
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

    const customKey = (req.headers['x-gemini-backup-key'] || req.headers['x-gemini-key']) as string | undefined;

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
      customKey,
      FAST_MODEL,
      async (ai, model) => {
        return ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
          },
        });
      }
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

export default app;
