import {
  ActivityLevel,
  AllergenEvaluation,
  AllergenMatch,
  DailyTotals,
  DietaryPreference,
  FoodItem,
  FoodRecommendation,
  LoggedFoodEntry,
  NutrientGapItem,
  NutritionTargets,
  SmartReplacementAnalysis,
  SmartReplacementOption,
  UserProfile,
} from '../types/nutrition';

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  lightly_active: 1.375,
  moderately_active: 1.55,
  very_active: 1.725,
  extra_active: 1.9,
};

export const ALLERGEN_SYNONYMS: Record<string, string[]> = {
  Peanuts: ['peanut', 'peanuts', 'arachis', 'groundnut', 'groundnuts', 'monkey nut', 'satay', 'mandelonas'],
  Milk: [
    'milk',
    'whey',
    'casein',
    'caseinate',
    'lactose',
    'dairy',
    'paneer',
    'ghee',
    'butter',
    'buttermilk',
    'cream',
    'cheese',
    'yogurt',
    'curd',
    'khoya',
    'malai',
    'skim milk',
  ],
  Eggs: ['egg', 'eggs', 'albumin', 'albumen', 'ovalbumin', 'lysozyme', 'mayonnaise', 'meringue', 'eggnog'],
  Soy: ['soy', 'soya', 'soybean', 'soybeans', 'lecithin', 'tofu', 'tempeh', 'edamame', 'miso', 'tamari', 'shoyu'],
  Wheat: [
    'wheat',
    'semolina',
    'rava',
    'sooji',
    'maida',
    'atta',
    'spelt',
    'durum',
    'kamut',
    'farro',
    'couscous',
    'bulgur',
    'seitan',
    'gluten',
    'roti',
    'chapati',
    'bread flour',
  ],
  Fish: ['fish', 'salmon', 'tuna', 'cod', 'tilapia', 'mackerel', 'sardine', 'anchovy', 'surimi', 'haddock', 'trout'],
  Shellfish: [
    'shellfish',
    'shrimp',
    'prawn',
    'prawns',
    'crab',
    'lobster',
    'oyster',
    'clam',
    'mussel',
    'scallop',
    'krill',
    'squid',
    'calamari',
  ],
  'Tree nuts': [
    'tree nut',
    'tree nuts',
    'almond',
    'almonds',
    'cashew',
    'cashews',
    'walnut',
    'walnuts',
    'pistachio',
    'pistachios',
    'hazelnut',
    'pecan',
    'macadamia',
    'brazil nut',
    'pine nut',
    'marzipan',
    'praline',
  ],
};

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function scaleNutrient(per100g: number | null, grams: number): number | null {
  if (per100g === null || Number.isNaN(per100g)) return null;
  return round1((per100g * grams) / 100);
}

export function calculateNutritionTargets(profile: UserProfile): NutritionTargets {
  const heightM = Math.max(profile.heightCm, 100) / 100;
  const bmi = round1(profile.weightKg / (heightM * heightM));
  const bmiCategory: NutritionTargets['bmiCategory'] =
    bmi < 18.5 ? 'Underweight' : bmi < 25 ? 'Normal' : bmi < 30 ? 'Overweight' : 'Obese';

  // Mifflin-St Jeor Equation
  const baseBmr = 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * profile.age;
  const genderOffset = profile.gender === 'male' ? 5 : profile.gender === 'female' ? -161 : -78;
  const bmr = Math.round(Math.max(1000, baseBmr + genderOffset));

  const tdee = Math.round(bmr * (ACTIVITY_MULTIPLIERS[profile.activityLevel] || 1.55));

  let calories = tdee;
  if (profile.fitnessGoal === 'Weight Loss') {
    calories = Math.max(1200, tdee - 450);
  } else if (profile.fitnessGoal === 'Muscle Gain') {
    calories = tdee + 300;
  }

  // Macro targets by fitness goal
  let proteinPerKg = 1.4;
  let fatRatio = 0.27;
  if (profile.fitnessGoal === 'Muscle Gain') {
    proteinPerKg = 1.8;
    fatRatio = 0.25;
  } else if (profile.fitnessGoal === 'Weight Loss') {
    proteinPerKg = 1.6;
    fatRatio = 0.25;
  } else if (profile.fitnessGoal === 'General Fitness') {
    proteinPerKg = 1.5;
    fatRatio = 0.28;
  }

  const proteinG = Math.round(Math.min(Math.max(profile.weightKg * proteinPerKg, 50), (calories * 0.35) / 4));
  const fatG = Math.round((calories * fatRatio) / 9);
  const carbsG = Math.max(60, Math.round((calories - proteinG * 4 - fatG * 9) / 4));
  const fiberG = profile.gender === 'male' ? (profile.age > 50 ? 30 : 38) : profile.age > 50 ? 21 : 25;
  const waterMl = Math.round(Math.max(2000, profile.weightKg * 35) / 250) * 250;

  // Age & Gender RDA targets
  const ironMg =
    profile.gender === 'female' && profile.age >= 19 && profile.age <= 50 ? 18 : 8;
  const calciumMg = profile.age >= 51 ? 1200 : 1000;
  const vitaminB12Mcg = 2.4;
  const vitaminDMcg = profile.age >= 71 ? 20 : 15;
  const potassiumMg = profile.gender === 'male' ? 3400 : 2600;
  const vitaminCMg = profile.gender === 'male' ? 90 : 75;

  return {
    bmi,
    bmiCategory,
    bmr,
    tdee,
    calories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    waterMl,
    rda: {
      ironMg,
      calciumMg,
      vitaminB12Mcg,
      vitaminDMcg,
      proteinG,
      fiberG,
      potassiumMg,
      vitaminCMg,
    },
  };
}

export function isFoodAllowedForDiet(food: FoodItem, diet: DietaryPreference): boolean {
  if (food.dietaryTags && food.dietaryTags.length > 0) {
    return food.dietaryTags.includes(diet);
  }
  const lower = `${food.name} ${food.ingredientsText || ''}`.toLowerCase();
  const meatKeywords = ['chicken', 'beef', 'pork', 'lamb', 'mutton', 'fish', 'salmon', 'tuna', 'shrimp', 'prawn', 'turkey', 'bacon'];
  const eggKeywords = ['egg', 'omelet', 'albumin'];
  const dairyKeywords = ['milk', 'cheese', 'paneer', 'yogurt', 'curd', 'butter', 'ghee', 'whey', 'casein', 'cream'];

  if (diet === 'Non-Vegetarian') return true;
  if (meatKeywords.some((k) => lower.includes(k))) return false;
  if (diet === 'Eggetarian') return true;
  if (eggKeywords.some((k) => lower.includes(k))) return false;
  if (diet === 'Vegetarian') return true;
  if (dairyKeywords.some((k) => lower.includes(k))) return false;
  return true;
}

export function evaluateFoodAllergens(
  food: Pick<FoodItem, 'name' | 'ingredientsText' | 'knownAllergens' | 'source'>,
  userAllergies: string[],
  aiExtraMatches: AllergenMatch[] = []
): AllergenEvaluation {
  const normalizedUserAllergies = userAllergies.map((a) => a.trim()).filter(Boolean);
  const hasIngredientData = Boolean(food.ingredientsText && food.ingredientsText.trim().length > 0);
  const searchCorpus = `${food.name} ${food.ingredientsText || ''}`.toLowerCase();

  const matches: AllergenMatch[] = [...aiExtraMatches];
  const seenKeys = new Set(matches.map((m) => `${m.allergen.toLowerCase()}::${m.triggerIngredient.toLowerCase()}`));

  const checkAllergenAgainstCorpus = (allergenLabel: string, isUserAllergy: boolean) => {
    const canonicalKey = Object.keys(ALLERGEN_SYNONYMS).find(
      (k) => k.toLowerCase() === allergenLabel.toLowerCase()
    );
    const keywords = canonicalKey
      ? ALLERGEN_SYNONYMS[canonicalKey]
      : [allergenLabel.toLowerCase()];

    // Check explicit knownAllergens tag
    const inKnown = (food.knownAllergens || []).some(
      (k) => k.toLowerCase() === allergenLabel.toLowerCase()
    );
    if (inKnown) {
      const dedupeKey = `${allergenLabel.toLowerCase()}::listed allergen`;
      if (!seenKeys.has(dedupeKey)) {
        seenKeys.add(dedupeKey);
        matches.push({
          allergen: allergenLabel,
          triggerIngredient: 'Listed allergen',
          explanation: `${food.name} is classified as containing ${allergenLabel}.`,
          matchesUserAllergy: isUserAllergy,
        });
      }
    }

    for (const kw of keywords) {
      const regex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (regex.test(searchCorpus)) {
        const dedupeKey = `${allergenLabel.toLowerCase()}::${kw.toLowerCase()}`;
        if (!seenKeys.has(dedupeKey)) {
          seenKeys.add(dedupeKey);
          matches.push({
            allergen: allergenLabel,
            triggerIngredient: kw,
            explanation:
              kw.toLowerCase() === allergenLabel.toLowerCase()
                ? `Direct match for ${allergenLabel}.`
                : `"${kw}" is a recognized ${allergenLabel} derivative or source.`,
            matchesUserAllergy: isUserAllergy,
          });
        }
      }
    }
  };

  // Check all user allergies first
  for (const userAllergy of normalizedUserAllergies) {
    checkAllergenAgainstCorpus(userAllergy, true);
  }

  // Also check standard 8 major allergens for informational labeling
  for (const major of Object.keys(ALLERGEN_SYNONYMS)) {
    const isUser = normalizedUserAllergies.some((a) => a.toLowerCase() === major.toLowerCase());
    if (!isUser) {
      checkAllergenAgainstCorpus(major, false);
    }
  }

  const matchedUserAllergens = matches.filter((m) => m.matchesUserAllergy);
  const otherDetectedAllergens = matches.filter((m) => !m.matchesUserAllergy);

  if (matchedUserAllergens.length > 0) {
    const uniqueNames = Array.from(new Set(matchedUserAllergens.map((m) => m.allergen)));
    return {
      status: 'warning',
      message: `Allergen Warning: Contains ${uniqueNames.join(', ')} matching your profile allergies.`,
      matchedUserAllergens,
      otherDetectedAllergens,
      isIngredientDataComplete: hasIngredientData,
    };
  }

  // MANDATORY SAFETY RULE: Never mark unverified foods as allergy-safe
  if (!hasIngredientData) {
    return {
      status: 'unverified',
      message: 'Allergen safety unverified — ingredient data incomplete',
      matchedUserAllergens: [],
      otherDetectedAllergens,
      isIngredientDataComplete: false,
    };
  }

  return {
    status: 'safe',
    message:
      normalizedUserAllergies.length > 0
        ? `No listed ${normalizedUserAllergies.join(', ')} found in available ingredient data.`
        : 'Ingredient list reviewed; no active user allergies configured.',
    matchedUserAllergens: [],
    otherDetectedAllergens,
    isIngredientDataComplete: true,
  };
}

export function summarizeDailyEntries(entries: LoggedFoodEntry[], waterMl: number): DailyTotals {
  return entries.reduce<DailyTotals>(
    (acc, entry) => ({
      calories: Math.round(acc.calories + entry.calories),
      proteinG: round1(acc.proteinG + entry.proteinG),
      carbsG: round1(acc.carbsG + entry.carbsG),
      fatG: round1(acc.fatG + entry.fatG),
      fiberG: round1(acc.fiberG + entry.fiberG),
      ironMg: round1(acc.ironMg + (entry.ironMg ?? 0)),
      calciumMg: round1(acc.calciumMg + (entry.calciumMg ?? 0)),
      vitaminB12Mcg: round1(acc.vitaminB12Mcg + (entry.vitaminB12Mcg ?? 0)),
      vitaminDMcg: round1(acc.vitaminDMcg + (entry.vitaminDMcg ?? 0)),
      potassiumMg: round1(acc.potassiumMg + (entry.potassiumMg ?? 0)),
      vitaminCMg: round1(acc.vitaminCMg + (entry.vitaminCMg ?? 0)),
      waterMl,
      entryCount: acc.entryCount + 1,
    }),
    {
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      fiberG: 0,
      ironMg: 0,
      calciumMg: 0,
      vitaminB12Mcg: 0,
      vitaminDMcg: 0,
      potassiumMg: 0,
      vitaminCMg: 0,
      waterMl,
      entryCount: 0,
    }
  );
}

export function analyzeNutrientGaps(
  intakeTotals: DailyTotals,
  targets: NutritionTargets,
  profile: UserProfile,
  foodPool: FoodItem[]
): NutrientGapItem[] {
  const safeDietFoods = foodPool.filter((f) => {
    if (!isFoodAllowedForDiet(f, profile.dietaryPreference)) return false;
    const evalRes = evaluateFoodAllergens(f, profile.allergies);
    return evalRes.status === 'safe';
  });

  const definitions: Array<{
    key: NutrientGapItem['key'];
    label: string;
    unit: string;
    target: number;
    guidanceNote: string;
  }> = [
    {
      key: 'ironMg',
      label: 'Iron',
      unit: 'mg',
      target: targets.rda.ironMg,
      guidanceNote: 'Pair plant-based iron sources (spinach, dal, ragi) with vitamin C-rich foods like orange or lemon to support absorption.',
    },
    {
      key: 'calciumMg',
      label: 'Calcium',
      unit: 'mg',
      target: targets.rda.calciumMg,
      guidanceNote: 'Ragi, leafy greens, calcium-set tofu, and dairy (if tolerated) are rich whole-food calcium sources.',
    },
    {
      key: 'vitaminB12Mcg',
      label: 'Vitamin B12',
      unit: 'mcg',
      target: targets.rda.vitaminB12Mcg,
      guidanceNote: 'Found primarily in animal foods, dairy, eggs, and B12-fortified plant milks. Plant-based eaters often monitor intake closely.',
    },
    {
      key: 'vitaminDMcg',
      label: 'Vitamin D',
      unit: 'mcg',
      target: targets.rda.vitaminDMcg,
      guidanceNote: 'Dietary Vitamin D is limited to fatty fish, eggs, and fortified milk/soy milk alongside safe sunlight exposure.',
    },
    {
      key: 'proteinG',
      label: 'Protein',
      unit: 'g',
      target: targets.rda.proteinG,
      guidanceNote: 'Distribute protein across meals using lentils, paneer, tofu, Greek yogurt, eggs, or lean meats per your dietary preference.',
    },
    {
      key: 'fiberG',
      label: 'Dietary Fiber',
      unit: 'g',
      target: targets.rda.fiberG,
      guidanceNote: 'Whole grains (roti, ragi, oats), legumes (dal, sambar, chickpeas), and vegetables help bridge daily fiber gaps.',
    },
    {
      key: 'potassiumMg',
      label: 'Potassium',
      unit: 'mg',
      target: targets.rda.potassiumMg,
      guidanceNote: 'Cooked spinach, sweet potato, bananas, lentils, and roasted chickpeas provide meaningful whole-food potassium.',
    },
    {
      key: 'vitaminCMg',
      label: 'Vitamin C',
      unit: 'mg',
      target: targets.rda.vitaminCMg,
      guidanceNote: 'Citrus fruits, steamed broccoli, leafy greens, and fresh vegetable sambar contribute readily bioavailable Vitamin C.',
    },
  ];

  return definitions.map((def) => {
    const intake = round1(intakeTotals[def.key]);
    const percentOfTarget = def.target > 0 ? Math.min(200, Math.round((intake / def.target) * 100)) : 100;
    const status: NutrientGapItem['status'] =
      percentOfTarget < 70
        ? 'Dietary Intake Gap'
        : percentOfTarget < 95
          ? 'Approaching Target'
          : 'On Track';

    const suggestedFoods = [...safeDietFoods]
      .filter((f) => {
        const val = f.nutrientsPer100g[def.key];
        return val !== null && val > 0;
      })
      .sort((a, b) => (b.nutrientsPer100g[def.key] ?? 0) - (a.nutrientsPer100g[def.key] ?? 0))
      .slice(0, 3);

    return {
      key: def.key,
      label: def.label,
      unit: def.unit,
      intake,
      target: def.target,
      percentOfTarget,
      status,
      suggestedFoods,
      guidanceNote: def.guidanceNote,
    };
  });
}

export function generatePersonalizedRecommendations(
  profile: UserProfile,
  targets: NutritionTargets,
  todayTotals: DailyTotals,
  foodPool: FoodItem[]
): FoodRecommendation[] {
  const remainingCalories = Math.max(150, targets.calories - todayTotals.calories);
  const remainingProtein = Math.max(0, targets.proteinG - todayTotals.proteinG);
  const remainingFiber = Math.max(0, targets.fiberG - todayTotals.fiberG);

  const gaps = analyzeNutrientGaps(todayTotals, targets, profile, foodPool).filter(
    (g) => g.status === 'Dietary Intake Gap'
  );

  const recommendations: FoodRecommendation[] = [];

  for (const food of foodPool) {
    // Hard-exclude foods that violate diet or match user allergies or are unverified
    if (!isFoodAllowedForDiet(food, profile.dietaryPreference)) continue;
    const allergenEval = evaluateFoodAllergens(food, profile.allergies);
    if (allergenEval.status !== 'safe') continue;

    const defaultServing = food.servings[0] || { unit: '100g', label: '100g', grams: 100 };
    const grams = defaultServing.grams;
    const calories = Math.round((food.nutrientsPer100g.calories * grams) / 100);
    const proteinG = round1((food.nutrientsPer100g.proteinG * grams) / 100);
    const carbsG = round1((food.nutrientsPer100g.carbsG * grams) / 100);
    const fatG = round1((food.nutrientsPer100g.fatG * grams) / 100);
    const fiberG = round1((food.nutrientsPer100g.fiberG * grams) / 100);

    let fitScore = 50;
    const reasons: string[] = [];
    const filledGaps: string[] = [];

    if (calories <= remainingCalories) {
      fitScore += 15;
      reasons.push(`Fits within your ${remainingCalories} kcal remaining daily budget (${calories} kcal).`);
    } else {
      fitScore -= 20;
    }

    if (remainingProtein > 10 && proteinG >= 8) {
      fitScore += Math.min(25, proteinG * 1.1);
      reasons.push(`Delivers ${proteinG}g protein toward your ${round1(remainingProtein)}g remaining protein goal.`);
    }

    if (remainingFiber > 5 && fiberG >= 3) {
      fitScore += Math.min(12, fiberG * 2);
      reasons.push(`Adds ${fiberG}g dietary fiber to support satiety and daily fiber targets.`);
    }

    if (profile.fitnessGoal === 'Weight Loss' && food.nutrientsPer100g.calories <= 150) {
      fitScore += 10;
      reasons.push('Low energy density supports sustainable weight loss.');
    } else if (profile.fitnessGoal === 'Muscle Gain' && proteinG >= 12) {
      fitScore += 12;
      reasons.push('High protein density supports muscle recovery and lean mass.');
    }

    // Check micronutrient gap contributions
    for (const gap of gaps) {
      if (gap.key === 'proteinG' || gap.key === 'fiberG') continue;
      const val = scaleNutrient(food.nutrientsPer100g[gap.key], grams);
      if (val && gap.target > 0 && val / gap.target >= 0.12) {
        fitScore += 12;
        filledGaps.push(gap.label);
      }
    }

    if (filledGaps.length > 0) {
      reasons.push(`Helps narrow your ${filledGaps.slice(0, 2).join(' & ')} dietary intake gap.`);
    }

    // Preference boost
    const prefMatch = profile.foodPreferences.some((pref) =>
      `${food.name} ${food.category}`.toLowerCase().includes(pref.toLowerCase())
    );
    if (prefMatch) {
      fitScore += 8;
      reasons.push('Matches your saved cuisine and food preferences.');
    }

    if (reasons.length === 0) {
      reasons.push(`Balanced ${profile.dietaryPreference.toLowerCase()} option aligned with your ${profile.fitnessGoal.toLowerCase()} plan.`);
    }

    recommendations.push({
      food,
      recommendedGrams: grams,
      servingLabel: defaultServing.label,
      calories,
      proteinG,
      carbsG,
      fatG,
      fiberG,
      fitScore: Math.min(99, Math.max(10, Math.round(fitScore))),
      reasons: reasons.slice(0, 3),
      filledGaps,
      allergenEval,
    });
  }

  return recommendations.sort((a, b) => b.fitScore - a.fitScore);
}

export function generateSmartReplacements(
  originalFood: FoodItem,
  originalGrams: number,
  profile: UserProfile,
  targets: NutritionTargets,
  todayTotals: DailyTotals,
  foodPool: FoodItem[]
): SmartReplacementAnalysis {
  const originalMacros = {
    calories: Math.round((originalFood.nutrientsPer100g.calories * originalGrams) / 100),
    proteinG: round1((originalFood.nutrientsPer100g.proteinG * originalGrams) / 100),
    carbsG: round1((originalFood.nutrientsPer100g.carbsG * originalGrams) / 100),
    fatG: round1((originalFood.nutrientsPer100g.fatG * originalGrams) / 100),
    fiberG: round1((originalFood.nutrientsPer100g.fiberG * originalGrams) / 100),
  };

  const remainingCalories = Math.max(0, targets.calories - todayTotals.calories);
  const suggestedMealCap = Math.max(300, Math.min(remainingCalories || targets.calories * 0.35, targets.calories * 0.38));

  const triggers: string[] = [];
  const allergenEval = evaluateFoodAllergens(originalFood, profile.allergies);
  if (allergenEval.status === 'warning') {
    const names = Array.from(new Set(allergenEval.matchedUserAllergens.map((m) => m.allergen)));
    triggers.push(`Allergen conflict (${names.join(', ')})`);
  } else if (allergenEval.status === 'unverified') {
    triggers.push('Unverified allergen ingredients');
  }

  if (!isFoodAllowedForDiet(originalFood, profile.dietaryPreference)) {
    triggers.push(`Outside ${profile.dietaryPreference} dietary preference`);
  }

  if (originalMacros.calories > suggestedMealCap) {
    triggers.push(`Exceeds remaining meal calorie budget (${originalMacros.calories} vs ~${Math.round(suggestedMealCap)} kcal)`);
  }

  const proteinDensity = originalMacros.calories > 0 ? (originalMacros.proteinG * 4) / originalMacros.calories : 0;
  if (proteinDensity < 0.16 && originalMacros.calories >= 150) {
    triggers.push('Low protein-to-calorie ratio');
  }

  if (originalMacros.fiberG < 2.5 && originalMacros.carbsG > 20) {
    triggers.push('Low fiber relative to carbohydrates');
  }

  const candidates = foodPool.filter((candidate) => {
    if (candidate.id === originalFood.id) return false;
    if (!isFoodAllowedForDiet(candidate, profile.dietaryPreference)) return false;
    const evalRes = evaluateFoodAllergens(candidate, profile.allergies);
    return evalRes.status === 'safe';
  });

  const scored: Array<{ score: number; option: SmartReplacementOption }> = candidates.map((alt) => {
    const defaultServing = alt.servings[0] || { unit: '100g', label: '100g', grams: 100 };
    const grams = defaultServing.grams;
    const altMacros = {
      calories: Math.round((alt.nutrientsPer100g.calories * grams) / 100),
      proteinG: round1((alt.nutrientsPer100g.proteinG * grams) / 100),
      carbsG: round1((alt.nutrientsPer100g.carbsG * grams) / 100),
      fatG: round1((alt.nutrientsPer100g.fatG * grams) / 100),
      fiberG: round1((alt.nutrientsPer100g.fiberG * grams) / 100),
    };

    const deltas = {
      calories: altMacros.calories - originalMacros.calories,
      proteinG: round1(altMacros.proteinG - originalMacros.proteinG),
      carbsG: round1(altMacros.carbsG - originalMacros.carbsG),
      fatG: round1(altMacros.fatG - originalMacros.fatG),
      fiberG: round1(altMacros.fiberG - originalMacros.fiberG),
    };

    let score = 0;
    const triggersResolved: string[] = [];

    if (allergenEval.status !== 'safe') {
      score += 35;
      triggersResolved.push('Allergen-safe verified ingredients');
    }

    if (alt.category === originalFood.category) {
      score += 18;
    }

    if (deltas.calories < -25) {
      score += Math.min(25, Math.abs(deltas.calories) / 8);
      triggersResolved.push(`${Math.abs(deltas.calories)} fewer kcal`);
    } else if (altMacros.calories <= suggestedMealCap) {
      score += 10;
    }

    if (deltas.proteinG > 2) {
      score += Math.min(30, deltas.proteinG * 2.5);
      triggersResolved.push(`+${deltas.proteinG}g more protein`);
    }

    if (deltas.fiberG > 1) {
      score += Math.min(18, deltas.fiberG * 3);
      triggersResolved.push(`+${deltas.fiberG}g more fiber`);
    }

    if (deltas.fatG < -2 && originalMacros.fatG > 10) {
      score += 8;
    }

    const parts: string[] = [];
    if (allergenEval.status === 'warning') {
      parts.push(`Eliminates your allergen risk with verified ${profile.dietaryPreference.toLowerCase()} ingredients`);
    }
    if (deltas.proteinG > 1.5) {
      parts.push(`boosts protein by +${deltas.proteinG}g`);
    }
    if (deltas.calories < -20) {
      parts.push(`saves ${Math.abs(deltas.calories)} kcal`);
    }
    if (deltas.fiberG > 1) {
      parts.push(`adds +${deltas.fiberG}g dietary fiber`);
    }
    if (parts.length === 0) {
      parts.push(`Provides a balanced ${profile.dietaryPreference.toLowerCase()} swap aligned with your ${profile.fitnessGoal.toLowerCase()} targets`);
    }

    const rationale = `${parts[0].charAt(0).toUpperCase()}${parts[0].slice(1)}${parts.length > 1 ? ` and ${parts.slice(1).join(', ')}` : ''}.`;

    return {
      score,
      option: {
        alternative: alt,
        grams,
        servingLabel: defaultServing.label,
        altMacros,
        deltas,
        rationale,
        triggersResolved,
      },
    };
  });

  const replacements = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((s) => s.option);

  return {
    originalFood,
    originalGrams,
    originalMacros,
    triggers,
    replacements,
  };
}
