import {
  ComparisonScaleMode,
  DailyTotals,
  FoodItem,
  MenuFilterKey,
  MenuRecommendationCard,
  NutritionTargets,
  PackagedProductData,
  ProductCategoryVerdict,
  ProductComparisonAnalysis,
  ProductComparisonRow,
  ProductNutrientKey,
  ProductNutritionValues,
  RestaurantMenuDish,
  UserProfile,
} from '../types/nutrition';
import { evaluateFoodAllergens, round1 } from './nutritionEngine';

export function emptyProductNutrition(): ProductNutritionValues {
  return {
    calories: null,
    proteinG: null,
    carbsG: null,
    totalSugarG: null,
    addedSugarG: null,
    totalFatG: null,
    saturatedFatG: null,
    transFatG: null,
    fiberG: null,
    sodiumMg: null,
    calciumMg: null,
    ironMg: null,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function dishRespectsDiet(
  dish: RestaurantMenuDish,
  diet: UserProfile['dietaryPreference']
): boolean {
  if (diet === 'Non-Vegetarian') return true;
  if (diet === 'Eggetarian') {
    return dish.dietaryClass === 'Vegetarian' || dish.dietaryClass === 'Eggetarian';
  }
  // Vegetarian or Vegan
  return dish.dietaryClass === 'Vegetarian';
}

export function getDishAllergenWarnings(
  dish: RestaurantMenuDish,
  profile: UserProfile
): string[] {
  const pseudoFood: FoodItem = {
    id: dish.id,
    name: dish.name,
    category: dish.category,
    source: 'AI Scan',
    nutrientsPer100g: {
      calories: dish.calories ?? 0,
      proteinG: dish.proteinG ?? 0,
      carbsG: dish.carbsG ?? 0,
      fatG: dish.fatG ?? 0,
      fiberG: dish.fiberG ?? 0,
      ironMg: null,
      calciumMg: null,
      vitaminB12Mcg: null,
      vitaminDMcg: null,
      potassiumMg: null,
      vitaminCMg: null,
    },
    servings: [{ unit: 'serving', label: dish.servingSizeLabel, grams: dish.servingGrams || 250 }],
    dietaryTags:
      dish.dietaryClass === 'Vegetarian'
        ? ['Vegetarian', 'Eggetarian', 'Non-Vegetarian']
        : dish.dietaryClass === 'Eggetarian'
          ? ['Eggetarian', 'Non-Vegetarian']
          : ['Non-Vegetarian'],
    ingredientsText: dish.ingredientsHint || null,
    knownAllergens: dish.potentialAllergens,
  };

  const evalResult = evaluateFoodAllergens(pseudoFood, profile.allergies);

  const warnings: string[] = [];
  if (evalResult.matchedUserAllergens.length > 0) {
    warnings.push(
      `Matches your allergy profile: ${evalResult.matchedUserAllergens
        .map((m) => `${m.allergen} (${m.triggerIngredient})`)
        .join(', ')}`
    );
  }
  if (evalResult.otherDetectedAllergens.length > 0) {
    warnings.push(
      `Common allergens likely present: ${evalResult.otherDetectedAllergens
        .map((m) => m.allergen)
        .join(', ')}`
    );
  }
  if (!dish.isIngredientDataComplete) {
    warnings.push('Full restaurant ingredient list unavailable — verify with staff before ordering.');
  }
  return warnings;
}

export function matchManualDishesLocally(
  dishNames: string[],
  foodPool: FoodItem[]
): { matched: RestaurantMenuDish[]; unmatched: string[] } {
  const matched: RestaurantMenuDish[] = [];
  const unmatched: string[] = [];

  dishNames.forEach((rawName, idx) => {
    const clean = rawName.trim();
    const lower = clean.toLowerCase();
    const match = foodPool.find((f) => {
      const fn = f.name.toLowerCase();
      return fn === lower || fn.includes(lower) || lower.includes(fn);
    });

    if (!match) {
      unmatched.push(clean);
      return;
    }

    const defaultServing = match.servings[0] ?? { label: '1 serving (200g)', grams: 200 };
    const scale = defaultServing.grams / 100;
    const dietaryClass: RestaurantMenuDish['dietaryClass'] = match.dietaryTags.includes(
      'Vegetarian'
    )
      ? 'Vegetarian'
      : match.dietaryTags.includes('Eggetarian')
        ? 'Eggetarian'
        : 'Non-Vegetarian';

    matched.push({
      id: `local_dish_${Date.now()}_${idx}`,
      name: match.name,
      category: match.category || 'Indian',
      description: `Matched from local nutrition database (${match.source})`,
      cuisine: match.category || 'Indian',
      priceInr: null,
      dietaryClass,
      servingSizeLabel: defaultServing.label,
      servingGrams: defaultServing.grams,
      calories: round1(match.nutrientsPer100g.calories * scale),
      proteinG: round1(match.nutrientsPer100g.proteinG * scale),
      carbsG: round1(match.nutrientsPer100g.carbsG * scale),
      fatG: round1(match.nutrientsPer100g.fatG * scale),
      fiberG: round1(match.nutrientsPer100g.fiberG * scale),
      sugarG: null,
      sodiumMg: null,
      nutritionSource: 'estimated',
      potentialAllergens: match.knownAllergens || [],
      ingredientsHint: match.ingredientsText || '',
      isIngredientDataComplete: Boolean(match.ingredientsText),
    });
  });

  return { matched, unmatched };
}

export function enrichMenuDishesWithReferenceData(
  dishes: RestaurantMenuDish[],
  foodPool: FoodItem[]
): RestaurantMenuDish[] {
  return dishes.map((dish) => {
    const normalized = dish.name.toLowerCase().trim();
    const match = foodPool.find((f) => {
      const fn = f.name.toLowerCase();
      return fn === normalized || fn.includes(normalized) || normalized.includes(fn);
    });
    if (!match) return dish;

    const scale = (dish.servingGrams || 200) / 100;
    return {
      ...dish,
      calories: dish.calories ?? round1(match.nutrientsPer100g.calories * scale),
      proteinG: dish.proteinG ?? round1(match.nutrientsPer100g.proteinG * scale),
      carbsG: dish.carbsG ?? round1(match.nutrientsPer100g.carbsG * scale),
      fatG: dish.fatG ?? round1(match.nutrientsPer100g.fatG * scale),
      fiberG: dish.fiberG ?? round1(match.nutrientsPer100g.fiberG * scale),
      potentialAllergens: Array.from(
        new Set([...(dish.potentialAllergens || []), ...(match.knownAllergens || [])])
      ),
      ingredientsHint: dish.ingredientsHint || match.ingredientsText || '',
    };
  });
}

export interface MenuAnalysisOptions {
  filters: MenuFilterKey[];
  maxBudgetInr: number | null;
}

export interface ScoredMenuDish {
  dish: RestaurantMenuDish;
  score: number;
  proteinPerRupee: number | null;
  allergenWarnings: string[];
  hasUserAllergyConflict: boolean;
  matchesDiet: boolean;
}

export function analyzeMenuDishes(
  dishes: RestaurantMenuDish[],
  profile: UserProfile,
  targets: NutritionTargets,
  todayTotals: DailyTotals,
  options: MenuAnalysisOptions
): {
  filtered: ScoredMenuDish[];
  recommendations: MenuRecommendationCard[];
  budgetExcludedCount: number;
} {
  const remainingCalories = Math.max(250, targets.calories - todayTotals.calories);
  const remainingProtein = Math.max(15, targets.proteinG - todayTotals.proteinG);

  let budgetExcludedCount = 0;

  const scoredAll: ScoredMenuDish[] = dishes
    .filter((dish) => {
      if (options.maxBudgetInr !== null && options.maxBudgetInr > 0) {
        if (dish.priceInr !== null && dish.priceInr > options.maxBudgetInr) {
          budgetExcludedCount++;
          return false;
        }
      }
      if (options.filters.includes('vegetarian') && dish.dietaryClass !== 'Vegetarian') {
        return false;
      }
      return true;
    })
    .map((dish) => {
      const warnings = getDishAllergenWarnings(dish, profile);
      const hasConflict = warnings.some((w) => w.startsWith('Matches your allergy profile:'));
      const matchesDiet = dishRespectsDiet(dish, profile.dietaryPreference);

      const cal = dish.calories ?? 400;
      const pro = dish.proteinG ?? 0;
      const fib = dish.fiberG ?? 0;
      const fat = dish.fatG ?? 15;
      const sug = dish.sugarG ?? 5;
      const sod = dish.sodiumMg ?? 500;
      const proteinPerRupee =
        dish.priceInr !== null && dish.priceInr > 0 && dish.proteinG !== null
          ? round2(dish.proteinG / dish.priceInr)
          : null;

      let score = 50;
      if (!matchesDiet) score -= 45;
      if (hasConflict) score -= 80;

      // Remaining calorie fit
      if (cal <= remainingCalories) score += 12;
      else score -= Math.min(25, (cal - remainingCalories) / 25);

      // Goal alignment
      if (profile.fitnessGoal === 'Muscle Gain' || options.filters.includes('muscle_gain')) {
        score += Math.min(30, pro * 1.1);
      }
      if (profile.fitnessGoal === 'Weight Loss' || options.filters.includes('weight_management')) {
        score += Math.max(-20, (500 - cal) / 20) + Math.min(12, fib * 1.5);
      }

      // Active filter weights
      if (options.filters.includes('highest_protein')) score += pro * 1.4;
      if (options.filters.includes('lowest_calories')) score += Math.max(0, (700 - cal) / 15);
      if (options.filters.includes('high_fibre')) score += fib * 3;
      if (options.filters.includes('low_sugar')) score += Math.max(-15, (15 - sug) * 1.2);
      if (options.filters.includes('low_sodium')) score += Math.max(-15, (800 - sod) / 40);
      if (options.filters.includes('low_fat')) score += Math.max(-15, (25 - fat) * 1.1);
      if (options.filters.includes('balanced_meal')) {
        const proteinShare = cal > 0 ? (pro * 4) / cal : 0;
        score += (proteinShare >= 0.18 ? 14 : 0) + Math.min(12, fib * 1.5);
      }
      if (options.filters.includes('budget_friendly') && dish.priceInr !== null) {
        score += Math.max(0, (300 - dish.priceInr) / 12);
      }
      if (options.filters.includes('best_protein_per_rupee') && proteinPerRupee !== null) {
        score += proteinPerRupee * 80;
      }

      // Bonus for filling remaining protein
      if (pro >= Math.min(20, remainingProtein * 0.4)) score += 6;

      return {
        dish,
        score: round1(score),
        proteinPerRupee,
        allergenWarnings: warnings,
        hasUserAllergyConflict: hasConflict,
        matchesDiet,
      };
    });

  // Sort deterministically according to primary selected filter or overall score
  const sorted = [...scoredAll].sort((a, b) => {
    if (options.filters.length === 1) {
      const f = options.filters[0];
      if (f === 'highest_protein') return (b.dish.proteinG ?? -1) - (a.dish.proteinG ?? -1);
      if (f === 'lowest_calories') return (a.dish.calories ?? 9999) - (b.dish.calories ?? 9999);
      if (f === 'high_fibre') return (b.dish.fiberG ?? -1) - (a.dish.fiberG ?? -1);
      if (f === 'low_sugar') return (a.dish.sugarG ?? 9999) - (b.dish.sugarG ?? 9999);
      if (f === 'low_sodium') return (a.dish.sodiumMg ?? 9999) - (b.dish.sodiumMg ?? 9999);
      if (f === 'low_fat') return (a.dish.fatG ?? 9999) - (b.dish.fatG ?? 9999);
      if (f === 'budget_friendly') return (a.dish.priceInr ?? 99999) - (b.dish.priceInr ?? 99999);
      if (f === 'best_protein_per_rupee')
        return (b.proteinPerRupee ?? -1) - (a.proteinPerRupee ?? -1);
    }
    return b.score - a.score;
  });

  // Build 5 recommendation cards strictly from eligible extracted dishes
  const eligible = sorted.filter((s) => !s.hasUserAllergyConflict && s.matchesDiet);
  const pool = eligible.length > 0 ? eligible : sorted;
  const recommendations: MenuRecommendationCard[] = [];

  if (pool.length === 0) {
    return { filtered: sorted, recommendations, budgetExcludedCount };
  }

  const buildTradeOffs = (d: RestaurantMenuDish): string[] => {
    const t: string[] = [];
    if (d.sodiumMg !== null && d.sodiumMg >= 750) t.push(`Higher sodium (~${d.sodiumMg} mg)`);
    if (d.fatG !== null && d.fatG >= 22) t.push(`Moderate-to-high fat (~${d.fatG} g)`);
    if (d.sugarG !== null && d.sugarG >= 15) t.push(`Higher sugar (~${d.sugarG} g)`);
    if (d.fiberG !== null && d.fiberG < 3) t.push(`Low dietary fibre (~${d.fiberG} g — pair with salad or sambar)`);
    if (d.nutritionSource === 'estimated') t.push('Values are estimated for standard restaurant portions');
    return t;
  };

  const bestOverall = pool[0];
  recommendations.push({
    badge: '🏆',
    categoryKey: 'best_overall',
    title: 'Best Overall Match',
    dish: bestOverall.dish,
    reason: `Fits your ${profile.dietaryPreference} ${profile.fitnessGoal} profile and ~${remainingCalories} kcal remaining today (${bestOverall.dish.proteinG ?? 'N/A'}g protein).`,
    tradeOffs: buildTradeOffs(bestOverall.dish),
    allergenWarnings: bestOverall.allergenWarnings,
    proteinPerRupee: bestOverall.proteinPerRupee,
  });

  const highestProtein = [...pool].sort(
    (a, b) => (b.dish.proteinG ?? -1) - (a.dish.proteinG ?? -1)
  )[0];
  if (highestProtein) {
    recommendations.push({
      badge: '💪',
      categoryKey: 'highest_protein',
      title: 'Highest Protein',
      dish: highestProtein.dish,
      reason: `Delivers ${highestProtein.dish.proteinG ?? 'N/A'}g protein per serving${
        options.maxBudgetInr ? ` within your ₹${options.maxBudgetInr} budget` : ''
      }.`,
      tradeOffs: buildTradeOffs(highestProtein.dish),
      allergenWarnings: highestProtein.allergenWarnings,
      proteinPerRupee: highestProtein.proteinPerRupee,
    });
  }

  const lowerCal = [...pool].sort(
    (a, b) => (a.dish.calories ?? 9999) - (b.dish.calories ?? 9999)
  )[0];
  if (lowerCal) {
    recommendations.push({
      badge: '🔥',
      categoryKey: 'lower_calorie',
      title: 'Lower Calorie Option',
      dish: lowerCal.dish,
      reason: `Lighter option at ~${lowerCal.dish.calories ?? 'N/A'} kcal, leaving room in your ${targets.calories} kcal daily budget.`,
      tradeOffs: buildTradeOffs(lowerCal.dish),
      allergenWarnings: lowerCal.allergenWarnings,
      proteinPerRupee: lowerCal.proteinPerRupee,
    });
  }

  const pricedPool = pool.filter((s) => s.proteinPerRupee !== null);
  const bestValue =
    pricedPool.length > 0
      ? [...pricedPool].sort((a, b) => (b.proteinPerRupee ?? 0) - (a.proteinPerRupee ?? 0))[0]
      : pool[0];
  if (bestValue) {
    recommendations.push({
      badge: '💰',
      categoryKey: 'best_value',
      title: 'Best Value for Money',
      dish: bestValue.dish,
      reason:
        bestValue.proteinPerRupee !== null && bestValue.dish.priceInr !== null
          ? `Provides ${bestValue.dish.proteinG ?? 0}g protein at ₹${bestValue.dish.priceInr} (${round2(
              bestValue.proteinPerRupee * 100
            )}g protein per ₹100).`
          : 'Strong macro balance among available menu items.',
      tradeOffs: buildTradeOffs(bestValue.dish),
      allergenWarnings: bestValue.allergenWarnings,
      proteinPerRupee: bestValue.proteinPerRupee,
    });
  }

  const balanced = [...pool].sort((a, b) => {
    const scoreBal = (s: ScoredMenuDish) => {
      const c = s.dish.calories ?? 400;
      const p = s.dish.proteinG ?? 0;
      const f = s.dish.fiberG ?? 0;
      const fat = s.dish.fatG ?? 15;
      return p * 1.3 + f * 2.5 - Math.abs(c - 450) / 30 - Math.max(0, fat - 20);
    };
    return scoreBal(b) - scoreBal(a);
  })[0];
  if (balanced) {
    recommendations.push({
      badge: '🥗',
      categoryKey: 'balanced_meal',
      title: 'Balanced Meal',
      dish: balanced.dish,
      reason: `Well-rounded mix of ${balanced.dish.proteinG ?? 'N/A'}g protein, ${
        balanced.dish.fiberG ?? 'N/A'
      }g fibre, and ${balanced.dish.calories ?? 'N/A'} kcal.`,
      tradeOffs: buildTradeOffs(balanced.dish),
      allergenWarnings: balanced.allergenWarnings,
      proteinPerRupee: balanced.proteinPerRupee,
    });
  }

  return { filtered: sorted, recommendations, budgetExcludedCount };
}

export function menuDishToFoodItem(dish: RestaurantMenuDish): FoodItem {
  const grams = Math.max(10, dish.servingGrams || 250);
  const factor = 100 / grams;
  return {
    id: dish.id,
    name: dish.name,
    category: dish.category || 'Restaurant Dish',
    source: 'AI Scan',
    nutrientsPer100g: {
      calories: round1((dish.calories ?? 0) * factor),
      proteinG: round1((dish.proteinG ?? 0) * factor),
      carbsG: round1((dish.carbsG ?? 0) * factor),
      fatG: round1((dish.fatG ?? 0) * factor),
      fiberG: round1((dish.fiberG ?? 0) * factor),
      ironMg: null,
      calciumMg: null,
      vitaminB12Mcg: null,
      vitaminDMcg: null,
      potassiumMg: null,
      vitaminCMg: null,
    },
    servings: [
      { unit: 'serving', label: dish.servingSizeLabel || `1 serving (${grams}g)`, grams },
      { unit: '100g', label: '100g', grams: 100 },
    ],
    dietaryTags:
      dish.dietaryClass === 'Vegetarian'
        ? ['Vegetarian', 'Eggetarian', 'Non-Vegetarian']
        : dish.dietaryClass === 'Eggetarian'
          ? ['Eggetarian', 'Non-Vegetarian']
          : ['Non-Vegetarian'],
    ingredientsText: dish.ingredientsHint || null,
    knownAllergens: dish.potentialAllergens,
  };
}

// ============================================================================
// Smart Product Comparison Intelligence
// ============================================================================

const PRODUCT_ROW_META: Array<{
  key: ProductNutrientKey;
  label: string;
  unit: string;
  higherIsBetter: boolean | null;
}> = [
  { key: 'calories', label: 'Calories', unit: 'kcal', higherIsBetter: null },
  { key: 'proteinG', label: 'Protein', unit: 'g', higherIsBetter: true },
  { key: 'carbsG', label: 'Carbohydrates', unit: 'g', higherIsBetter: null },
  { key: 'totalSugarG', label: 'Total Sugar', unit: 'g', higherIsBetter: false },
  { key: 'addedSugarG', label: 'Added Sugar', unit: 'g', higherIsBetter: false },
  { key: 'totalFatG', label: 'Total Fat', unit: 'g', higherIsBetter: false },
  { key: 'saturatedFatG', label: 'Saturated Fat', unit: 'g', higherIsBetter: false },
  { key: 'transFatG', label: 'Trans Fat', unit: 'g', higherIsBetter: false },
  { key: 'fiberG', label: 'Dietary Fibre', unit: 'g', higherIsBetter: true },
  { key: 'sodiumMg', label: 'Sodium', unit: 'mg', higherIsBetter: false },
  { key: 'calciumMg', label: 'Calcium', unit: 'mg', higherIsBetter: true },
  { key: 'ironMg', label: 'Iron', unit: 'mg', higherIsBetter: true },
];

export function scaleProductNutrients(
  product: PackagedProductData,
  mode: ComparisonScaleMode
): ProductNutritionValues {
  if (mode === 'per_100') {
    return { ...product.per100 };
  }

  let factor: number | null = null;
  if (mode === 'per_serving') {
    if (product.perServing) {
      const hasAnyServing = Object.values(product.perServing).some((v) => v !== null);
      if (hasAnyServing) return { ...product.perServing };
    }
    if (product.servingSizeValue && product.servingSizeValue > 0) {
      factor = product.servingSizeValue / 100;
    }
  } else if (mode === 'entire_package') {
    if (product.netQuantityValue && product.netQuantityValue > 0) {
      factor = product.netQuantityValue / 100;
    }
  }

  if (factor === null) {
    return emptyProductNutrition();
  }

  const out = emptyProductNutrition();
  for (const meta of PRODUCT_ROW_META) {
    const base = product.per100[meta.key];
    out[meta.key] = base === null ? null : round2(base * factor);
  }
  return out;
}

function getProductAllergenWarnings(
  product: PackagedProductData,
  profile: UserProfile
): string[] {
  const pseudoFood: FoodItem = {
    id: product.id,
    name: product.name,
    brand: product.brand,
    category: product.category,
    source: 'AI Scan',
    nutrientsPer100g: {
      calories: product.per100.calories ?? 0,
      proteinG: product.per100.proteinG ?? 0,
      carbsG: product.per100.carbsG ?? 0,
      fatG: product.per100.totalFatG ?? 0,
      fiberG: product.per100.fiberG ?? 0,
      ironMg: product.per100.ironMg,
      calciumMg: product.per100.calciumMg,
      vitaminB12Mcg: null,
      vitaminDMcg: null,
      potassiumMg: null,
      vitaminCMg: null,
    },
    servings: [{ unit: '100g', label: '100g', grams: 100 }],
    dietaryTags: ['Vegetarian', 'Eggetarian', 'Non-Vegetarian'],
    ingredientsText: product.ingredientsText,
    knownAllergens: product.potentialAllergens,
  };

  const evalRes = evaluateFoodAllergens(pseudoFood, profile.allergies);

  const warnings: string[] = [];
  if (evalRes.matchedUserAllergens.length > 0) {
    warnings.push(
      `Allergen alert (${evalRes.matchedUserAllergens.map((m) => m.allergen).join(', ')})`
    );
  }
  if (evalRes.otherDetectedAllergens.length > 0) {
    warnings.push(
      `Contains/may contain: ${evalRes.otherDetectedAllergens.map((m) => m.allergen).join(', ')}`
    );
  }
  if (!product.isIngredientDataComplete) {
    warnings.push('Incomplete ingredient list — cannot confirm allergen-free status.');
  }
  return warnings;
}

export function compareProducts(
  productA: PackagedProductData,
  productB: PackagedProductData,
  scaleMode: ComparisonScaleMode,
  profile: UserProfile,
  _targets: NutritionTargets,
  _todayTotals: DailyTotals
): ProductComparisonAnalysis {
  const scaledA = scaleProductNutrients(productA, scaleMode);
  const scaledB = scaleProductNutrients(productB, scaleMode);

  // Normalized per 100g/100ml for fair deterministic scoring regardless of display toggle
  const normA = productA.per100;
  const normB = productB.per100;

  const unitCompatibilityWarning =
    productA.servingSizeUnit !== productB.servingSizeUnit
      ? `Unit mismatch: ${productA.name} uses ${productA.servingSizeUnit} while ${productB.name} uses ${productB.servingSizeUnit}. Verify density before direct comparison.`
      : null;

  let unequalServingWarning: string | null = null;
  if (
    productA.servingSizeValue &&
    productB.servingSizeValue &&
    Math.abs(productA.servingSizeValue - productB.servingSizeValue) > 0.5
  ) {
    unequalServingWarning =
      scaleMode === 'per_serving'
        ? `Unequal serving sizes (${productA.servingSizeValue}${productA.servingSizeUnit} vs ${productB.servingSizeValue}${productB.servingSizeUnit}). Switch to "Per 100 g / 100 ml" for a normalized apples-to-apples comparison.`
        : `Note: Printed serving sizes differ (${productA.servingSizeValue}${productA.servingSizeUnit} vs ${productB.servingSizeValue}${productB.servingSizeUnit}), so values above are normalized.`;
  }

  const rows: ProductComparisonRow[] = PRODUCT_ROW_META.map((meta) => {
    const valA = scaledA[meta.key];
    const valB = scaledB[meta.key];
    if (valA === null || valB === null) {
      return {
        ...meta,
        valueA: valA,
        valueB: valB,
        difference: null,
        winner: 'na',
      };
    }
    const diff = round2(valB - valA);
    let winner: ProductComparisonRow['winner'] = 'tie';
    if (Math.abs(diff) > 0.01 && meta.higherIsBetter !== null) {
      if (meta.higherIsBetter) {
        winner = valB > valA ? 'B' : 'A';
      } else {
        winner = valB < valA ? 'B' : 'A';
      }
    }
    return {
      ...meta,
      valueA: valA,
      valueB: valB,
      difference: diff,
      winner,
    };
  });

  const countCore = (p: ProductNutritionValues) =>
    [p.calories, p.proteinG, p.carbsG, p.totalFatG].filter((v) => v !== null).length;

  const sufficientData = countCore(normA) >= 3 && countCore(normB) >= 3;
  const allergenWarningsA = getProductAllergenWarnings(productA, profile);
  const allergenWarningsB = getProductAllergenWarnings(productB, profile);

  if (!sufficientData) {
    return {
      sufficientData: false,
      scaleMode,
      unitCompatibilityWarning,
      unequalServingWarning,
      recommendedWinner: 'insufficient',
      headline: 'Insufficient information for a reliable recommendation.',
      whyWinner: [],
      considerations: [
        'One or both products are missing core nutritional values (calories, protein, carbs, or fat) per 100 g / 100 ml.',
      ],
      allergenWarningsA,
      allergenWarningsB,
      finalRecommendation:
        'Insufficient information for a reliable recommendation. Enter or re-scan the missing label values.',
      rows,
      categoryVerdicts: [
        {
          key: 'overall',
          label: 'Better Overall Match',
          winner: 'insufficient',
          summary: 'Insufficient information for a reliable recommendation.',
        },
      ],
    };
  }

  const compareScalar = (
    a: number | null,
    b: number | null,
    higherIsBetter: boolean,
    tolerance = 0.2
  ): 'A' | 'B' | 'tie' | 'insufficient' => {
    if (a === null || b === null) return 'insufficient';
    if (Math.abs(a - b) <= tolerance) return 'tie';
    return higherIsBetter ? (b > a ? 'B' : 'A') : b < a ? 'B' : 'A';
  };

  const higherProtein = compareScalar(normA.proteinG, normB.proteinG, true, 0.3);
  const higherFibre = compareScalar(normA.fiberG, normB.fiberG, true, 0.3);
  const lowerSugar = compareScalar(
    normA.addedSugarG ?? normA.totalSugarG,
    normB.addedSugarG ?? normB.totalSugarG,
    false,
    0.3
  );
  const lowerSodium = compareScalar(normA.sodiumMg, normB.sodiumMg, false, 10);

  // Price per 100g/ml
  const pricePer100A =
    productA.priceInr && productA.netQuantityValue
      ? round2((productA.priceInr / productA.netQuantityValue) * 100)
      : productA.priceInr;
  const pricePer100B =
    productB.priceInr && productB.netQuantityValue
      ? round2((productB.priceInr / productB.netQuantityValue) * 100)
      : productB.priceInr;
  const bestValue = compareScalar(pricePer100A, pricePer100B, false, 0.5);

  const conflictA = allergenWarningsA.some((w) => w.startsWith('Allergen alert'));
  const conflictB = allergenWarningsB.some((w) => w.startsWith('Allergen alert'));

  // Composite scores per 100g/ml
  const scoreProduct = (p: ProductNutritionValues, hasConflict: boolean, goalBias: 'overall' | 'muscle' | 'weight') => {
    let s = 50;
    if (hasConflict) s -= 60;
    const pro = p.proteinG ?? 0;
    const fib = p.fiberG ?? 0;
    const sug = p.addedSugarG ?? p.totalSugarG ?? 0;
    const sat = p.saturatedFatG ?? 0;
    const trans = p.transFatG ?? 0;
    const sod = p.sodiumMg ?? 0;
    const cal = p.calories ?? 250;

    s += pro * (goalBias === 'muscle' ? 2.2 : 1.5);
    s += fib * (goalBias === 'weight' ? 2.4 : 1.8);
    s -= sug * 1.4;
    s -= sat * 1.2;
    s -= trans * 8;
    s -= sod / 80;
    if (goalBias === 'weight') s += Math.max(-20, (350 - cal) / 20);
    return s;
  };

  const goalBias =
    profile.fitnessGoal === 'Muscle Gain'
      ? 'muscle'
      : profile.fitnessGoal === 'Weight Loss'
        ? 'weight'
        : 'overall';

  const overallA = scoreProduct(normA, conflictA, goalBias);
  const overallB = scoreProduct(normB, conflictB, goalBias);
  const overallWinner: 'A' | 'B' | 'tie' =
    Math.abs(overallA - overallB) < 2 ? 'tie' : overallB > overallA ? 'B' : 'A';

  const muscleA = scoreProduct(normA, conflictA, 'muscle');
  const muscleB = scoreProduct(normB, conflictB, 'muscle');
  const muscleWinner: 'A' | 'B' | 'tie' =
    Math.abs(muscleA - muscleB) < 2 ? 'tie' : muscleB > muscleA ? 'B' : 'A';

  const weightA = scoreProduct(normA, conflictA, 'weight');
  const weightB = scoreProduct(normB, conflictB, 'weight');
  const weightWinner: 'A' | 'B' | 'tie' =
    Math.abs(weightA - weightB) < 2 ? 'tie' : weightB > weightA ? 'B' : 'A';

  const dietaryMatch: 'A' | 'B' | 'tie' =
    conflictA && !conflictB ? 'B' : conflictB && !conflictA ? 'A' : overallWinner;

  const winnerName =
    overallWinner === 'A'
      ? productA.name
      : overallWinner === 'B'
        ? productB.name
        : 'Both products';
  const winnerNorm = overallWinner === 'A' ? normA : normB;
  const loserNorm = overallWinner === 'A' ? normB : normA;

  const whyWinner: string[] = [];
  const considerations: string[] = [];

  if (overallWinner !== 'tie') {
    if (
      winnerNorm.proteinG !== null &&
      loserNorm.proteinG !== null &&
      winnerNorm.proteinG > loserNorm.proteinG + 0.3
    ) {
      whyWinner.push(
        `Higher protein content (${winnerNorm.proteinG}g vs ${loserNorm.proteinG}g per 100${productA.servingSizeUnit})`
      );
    } else if (
      winnerNorm.proteinG !== null &&
      loserNorm.proteinG !== null &&
      winnerNorm.proteinG < loserNorm.proteinG - 0.3
    ) {
      considerations.push(
        `Lower protein content (${winnerNorm.proteinG}g vs ${loserNorm.proteinG}g per 100${productA.servingSizeUnit})`
      );
    }

    const wSug = winnerNorm.addedSugarG ?? winnerNorm.totalSugarG;
    const lSug = loserNorm.addedSugarG ?? loserNorm.totalSugarG;
    if (wSug !== null && lSug !== null && wSug < lSug - 0.3) {
      whyWinner.push(`Lower sugar (${wSug}g vs ${lSug}g per 100${productA.servingSizeUnit})`);
    } else if (wSug !== null && lSug !== null && wSug > lSug + 0.3) {
      considerations.push(`Higher sugar (${wSug}g vs ${lSug}g per 100${productA.servingSizeUnit})`);
    }

    if (
      winnerNorm.fiberG !== null &&
      loserNorm.fiberG !== null &&
      winnerNorm.fiberG > loserNorm.fiberG + 0.3
    ) {
      whyWinner.push(
        `More dietary fibre (${winnerNorm.fiberG}g vs ${loserNorm.fiberG}g per 100${productA.servingSizeUnit})`
      );
    }

    if (
      winnerNorm.saturatedFatG !== null &&
      loserNorm.saturatedFatG !== null &&
      winnerNorm.saturatedFatG < loserNorm.saturatedFatG - 0.2
    ) {
      whyWinner.push(
        `Lower saturated fat (${winnerNorm.saturatedFatG}g vs ${loserNorm.saturatedFatG}g per 100${productA.servingSizeUnit})`
      );
    }

    if (
      winnerNorm.sodiumMg !== null &&
      loserNorm.sodiumMg !== null &&
      winnerNorm.sodiumMg > loserNorm.sodiumMg + 15
    ) {
      considerations.push(
        `Higher sodium (${winnerNorm.sodiumMg}mg vs ${loserNorm.sodiumMg}mg per 100${productA.servingSizeUnit})`
      );
    } else if (
      winnerNorm.sodiumMg !== null &&
      loserNorm.sodiumMg !== null &&
      winnerNorm.sodiumMg < loserNorm.sodiumMg - 15
    ) {
      whyWinner.push(
        `Lower sodium (${winnerNorm.sodiumMg}mg vs ${loserNorm.sodiumMg}mg per 100${productA.servingSizeUnit})`
      );
    }

    if (pricePer100A !== null && pricePer100B !== null) {
      const wPrice = overallWinner === 'A' ? pricePer100A : pricePer100B;
      const lPrice = overallWinner === 'A' ? pricePer100B : pricePer100A;
      if (wPrice > lPrice + 1) {
        considerations.push(`Slightly higher price (₹${wPrice} vs ₹${lPrice} per 100${productA.servingSizeUnit})`);
      } else if (wPrice < lPrice - 1) {
        whyWinner.push(`Better value (₹${wPrice} vs ₹${lPrice} per 100${productA.servingSizeUnit})`);
      }
    }
  } else {
    whyWinner.push(`${productA.name} and ${productB.name} have very similar overall nutritional profiles per 100${productA.servingSizeUnit}.`);
    considerations.push('Compare specific nutrients (sugar, protein, sodium, and price) based on your priority.');
  }

  const labelForWinner = (w: 'A' | 'B' | 'tie' | 'insufficient') =>
    w === 'A' ? productA.name : w === 'B' ? productB.name : w === 'tie' ? 'Tie' : 'N/A';

  const categoryVerdicts: ProductCategoryVerdict[] = [
    {
      key: 'overall',
      label: 'Better Overall Match',
      winner: overallWinner,
      summary: overallWinner === 'tie' ? 'Close match' : `${labelForWinner(overallWinner)} leads overall`,
    },
    {
      key: 'muscle_gain',
      label: 'Better for Muscle Gain',
      winner: muscleWinner,
      summary: `${labelForWinner(muscleWinner)}`,
    },
    {
      key: 'weight_management',
      label: 'Better for Weight Management',
      winner: weightWinner,
      summary: `${labelForWinner(weightWinner)}`,
    },
    {
      key: 'lower_sugar',
      label: 'Lower Sugar Option',
      winner: lowerSugar,
      summary: `${labelForWinner(lowerSugar)}`,
    },
    {
      key: 'higher_protein',
      label: 'Higher Protein Option',
      winner: higherProtein,
      summary: `${labelForWinner(higherProtein)}`,
    },
    {
      key: 'higher_fibre',
      label: 'Higher Fibre Option',
      winner: higherFibre,
      summary: `${labelForWinner(higherFibre)}`,
    },
    {
      key: 'lower_sodium',
      label: 'Lower Sodium Option',
      winner: lowerSodium,
      summary: `${labelForWinner(lowerSodium)}`,
    },
    {
      key: 'best_value',
      label: 'Better Value for Money',
      winner: bestValue,
      summary:
        bestValue === 'insufficient'
          ? 'Price or net quantity missing'
          : `${labelForWinner(bestValue)}`,
    },
    {
      key: 'dietary_match',
      label: 'Better Match for Dietary Preferences',
      winner: dietaryMatch,
      summary: `${labelForWinner(dietaryMatch)}`,
    },
  ];

  const finalRecommendation =
    overallWinner === 'tie'
      ? `Both ${productA.name} and ${productB.name} offer comparable nutrition per 100${productA.servingSizeUnit} with different trade-offs. Choose based on your preferred price, sugar, or protein priority.`
      : `${winnerName} better matches your ${profile.fitnessGoal} goal (${profile.dietaryPreference}) based on normalized per-100${productA.servingSizeUnit} nutrition${
          whyWinner.length > 0 ? `: ${whyWinner[0].toLowerCase()}` : ''
        }.`;

  return {
    sufficientData: true,
    scaleMode,
    unitCompatibilityWarning,
    unequalServingWarning,
    recommendedWinner: overallWinner,
    headline:
      overallWinner === 'tie'
        ? 'CLOSE MATCH — COMPARE TRADE-OFFS'
        : `RECOMMENDED: PRODUCT ${overallWinner} (${winnerName})`,
    whyWinner,
    considerations,
    allergenWarningsA,
    allergenWarningsB,
    finalRecommendation,
    rows,
    categoryVerdicts,
  };
}

export function productToFoodItem(product: PackagedProductData): FoodItem {
  const servingGrams = product.servingSizeValue && product.servingSizeValue > 0 ? product.servingSizeValue : 100;
  return {
    id: product.id,
    name: product.brand ? `${product.brand} ${product.name}` : product.name,
    brand: product.brand || undefined,
    category: product.category || 'Packaged Food',
    source: product.source === 'usda' ? 'USDA' : 'AI Scan',
    upc: product.barcode,
    nutrientsPer100g: {
      calories: product.per100.calories ?? 0,
      proteinG: product.per100.proteinG ?? 0,
      carbsG: product.per100.carbsG ?? 0,
      fatG: product.per100.totalFatG ?? 0,
      fiberG: product.per100.fiberG ?? 0,
      ironMg: product.per100.ironMg,
      calciumMg: product.per100.calciumMg,
      vitaminB12Mcg: null,
      vitaminDMcg: null,
      potassiumMg: null,
      vitaminCMg: null,
    },
    servings: [
      {
        unit: 'serving',
        label: `1 serving (${servingGrams}${product.servingSizeUnit})`,
        grams: servingGrams,
      },
      { unit: '100g', label: `100${product.servingSizeUnit}`, grams: 100 },
    ],
    dietaryTags: ['Vegetarian', 'Eggetarian', 'Non-Vegetarian'],
    ingredientsText: product.ingredientsText,
    knownAllergens: product.potentialAllergens,
  };
}
