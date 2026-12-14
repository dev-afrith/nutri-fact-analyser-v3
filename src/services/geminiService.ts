import {
  AllergenMatch,
  ChatMessage,
  DailyTotals,
  NutrientGapItem,
  NutritionTargets,
  ScanResponse,
  UserProfile,
} from '../types/nutrition';
import { getSecondaryGeminiKey } from './storageService';

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const backupKey = getSecondaryGeminiKey();
  if (backupKey) {
    headers['x-gemini-backup-key'] = backupKey;
  }
  return headers;
}

export async function scanFoodImage(params: {
  imageBase64: string;
  mimeType: string;
  mode: 'meal' | 'label';
  userAllergies: string[];
}): Promise<ScanResponse> {
  const res = await fetch('/api/gemini/scan', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to analyze food image.');
  }

  // Assign stable IDs for editing in the UI
  const items = Array.isArray(data.items)
    ? data.items.map((item: Record<string, unknown>, idx: number) => ({
        ...item,
        id: `scan-item-${Date.now()}-${idx}`,
      }))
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
  const res = await fetch('/api/gemini/allergens', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify(params),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to analyze ingredient allergens.');
  }

  return data as GeminiAllergenAnalysisResponse;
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

  const res = await fetch('/api/gemini/chat', {
    method: 'POST',
    headers: buildHeaders(),
    body: JSON.stringify({
      messages: params.messages,
      context,
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to get response from AI Nutrition Coach.');
  }

  return data.reply as string;
}
