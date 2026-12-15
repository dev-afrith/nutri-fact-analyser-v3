import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeMenuDishes,
  compareProducts,
  emptyProductNutrition,
  scaleProductNutrients,
} from './scannerIntelligence.ts';
import { calculateNutritionTargets } from './nutritionEngine.ts';
import {
  DailyTotals,
  PackagedProductData,
  RestaurantMenuDish,
  UserProfile,
} from '../types/nutrition.ts';

const vegMuscleProfile: UserProfile = {
  name: 'Aarav',
  age: 25,
  gender: 'male',
  heightCm: 175,
  weightKg: 70,
  activityLevel: 'moderately_active',
  fitnessGoal: 'Muscle Gain',
  dietaryPreference: 'Vegetarian',
  foodPreferences: ['South Indian', 'High Protein'],
  allergies: ['Peanuts'],
};

const targets = calculateNutritionTargets(vegMuscleProfile);
const todayTotals: DailyTotals = {
  calories: 1400,
  proteinG: 55,
  carbsG: 180,
  fatG: 42,
  fiberG: 18,
  ironMg: 8,
  calciumMg: 450,
  vitaminB12Mcg: 1.2,
  vitaminDMcg: 5,
  potassiumMg: 1900,
  vitaminCMg: 45,
  waterMl: 1500,
  entryCount: 4,
};

const indianMenu: RestaurantMenuDish[] = [
  {
    id: 'dish_plain_dosa',
    name: 'Plain Dosa',
    category: 'South Indian',
    description: 'Crispy fermented rice & lentil crepe with sambar',
    cuisine: 'South Indian',
    priceInr: 70,
    dietaryClass: 'Vegetarian',
    servingSizeLabel: '1 dosa (120g)',
    servingGrams: 120,
    calories: 195,
    proteinG: 5.2,
    carbsG: 34,
    fatG: 4.1,
    fiberG: 2.2,
    sugarG: 1.5,
    sodiumMg: 310,
    nutritionSource: 'estimated',
    potentialAllergens: [],
    ingredientsHint: 'Rice, urad dal, oil',
    isIngredientDataComplete: false,
  },
  {
    id: 'dish_masala_dosa',
    name: 'Masala Dosa',
    category: 'South Indian',
    description: 'Dosa stuffed with spiced potato masala',
    cuisine: 'South Indian',
    priceInr: 110,
    dietaryClass: 'Vegetarian',
    servingSizeLabel: '1 masala dosa (220g)',
    servingGrams: 220,
    calories: 385,
    proteinG: 7.4,
    carbsG: 58,
    fatG: 13.5,
    fiberG: 4.5,
    sugarG: 3.1,
    sodiumMg: 540,
    nutritionSource: 'estimated',
    potentialAllergens: [],
    ingredientsHint: 'Rice, urad dal, potato, onion, oil',
    isIngredientDataComplete: false,
  },
  {
    id: 'dish_paneer_bhurji',
    name: 'Paneer Bhurji & 2 Roti',
    category: 'North Indian',
    description: 'Scrambled cottage cheese with whole wheat rotis',
    cuisine: 'North Indian',
    priceInr: 140,
    dietaryClass: 'Vegetarian',
    servingSizeLabel: '1 plate (280g)',
    servingGrams: 280,
    calories: 460,
    proteinG: 24.5,
    carbsG: 42,
    fatG: 21,
    fiberG: 5.2,
    sugarG: 4,
    sodiumMg: 620,
    nutritionSource: 'estimated',
    potentialAllergens: ['Milk'],
    ingredientsHint: 'Paneer, whole wheat flour, tomato, onion, spices',
    isIngredientDataComplete: false,
  },
  {
    id: 'dish_chicken_tikka',
    name: 'Tandoori Chicken Tikka',
    category: 'Starter',
    description: 'Char-grilled spiced chicken',
    cuisine: 'North Indian',
    priceInr: 220,
    dietaryClass: 'Non-Vegetarian',
    servingSizeLabel: '6 pieces (220g)',
    servingGrams: 220,
    calories: 330,
    proteinG: 38,
    carbsG: 6,
    fatG: 16,
    fiberG: 1,
    sugarG: 2,
    sodiumMg: 720,
    nutritionSource: 'estimated',
    potentialAllergens: ['Milk'],
    ingredientsHint: 'Chicken, curd, spices',
    isIngredientDataComplete: false,
  },
  {
    id: 'dish_peanut_poha',
    name: 'Kanda Poha with Peanuts',
    category: 'Breakfast',
    description: 'Flattened rice with roasted peanuts',
    cuisine: 'Indian',
    priceInr: 60,
    dietaryClass: 'Vegetarian',
    servingSizeLabel: '1 bowl (200g)',
    servingGrams: 200,
    calories: 290,
    proteinG: 7,
    carbsG: 46,
    fatG: 9,
    fiberG: 3,
    sugarG: 2,
    sodiumMg: 410,
    nutritionSource: 'estimated',
    potentialAllergens: ['Peanuts'],
    ingredientsHint: 'Poha, peanuts, onion, mustard seeds',
    isIngredientDataComplete: false,
  },
];

test('Indian restaurant menu: finds highest-protein vegetarian dish within ₹150', () => {
  const result = analyzeMenuDishes(indianMenu, vegMuscleProfile, targets, todayTotals, {
    filters: ['highest_protein', 'vegetarian'],
    maxBudgetInr: 150,
  });

  // Tandoori Chicken Tikka (₹220) excluded by budget & vegetarian filter
  assert.equal(result.budgetExcludedCount, 1);
  assert.ok(result.filtered.every((item) => item.dish.priceInr === null || item.dish.priceInr <= 150));

  const highestProteinCard = result.recommendations.find(
    (c) => c.categoryKey === 'highest_protein'
  );
  assert.ok(highestProteinCard);
  assert.equal(highestProteinCard.dish.id, 'dish_paneer_bhurji');
  assert.equal(highestProteinCard.dish.proteinG, 24.5);
});

test('Menu allergen guardrail flags Peanut Poha and never marks unverified dishes allergen-free', () => {
  const result = analyzeMenuDishes(indianMenu, vegMuscleProfile, targets, todayTotals, {
    filters: ['balanced_meal'],
    maxBudgetInr: null,
  });

  const poha = result.filtered.find((f) => f.dish.id === 'dish_peanut_poha');
  assert.ok(poha);
  assert.equal(poha.hasUserAllergyConflict, true);
  assert.ok(poha.allergenWarnings.some((w) => w.includes('Peanuts')));

  const plainDosa = result.filtered.find((f) => f.dish.id === 'dish_plain_dosa');
  assert.ok(plainDosa);
  assert.ok(
    plainDosa.allergenWarnings.some((w) => w.toLowerCase().includes('unavailable'))
  );
});

test('Plain Dosa vs Masala Dosa: Plain Dosa has lower calories and fat', () => {
  const plain = indianMenu.find((d) => d.id === 'dish_plain_dosa')!;
  const masala = indianMenu.find((d) => d.id === 'dish_masala_dosa')!;
  assert.ok((plain.calories ?? 0) < (masala.calories ?? 0));
  assert.ok((plain.fatG ?? 0) < (masala.fatG ?? 0));
});

test('Compare two biscuit nutrition labels with unequal serving sizes & dynamic winner', () => {
  const biscuitA: PackagedProductData = {
    id: 'biscuit_a',
    name: 'Creamy Digestive Biscuit',
    brand: 'Brand A',
    category: 'Biscuits',
    servingSizeValue: 25,
    servingSizeUnit: 'g',
    netQuantityValue: 200,
    netQuantityUnit: 'g',
    priceInr: 40,
    per100: {
      calories: 480,
      proteinG: 6.5,
      carbsG: 68,
      totalSugarG: 22,
      addedSugarG: 18,
      totalFatG: 20,
      saturatedFatG: 9.5,
      transFatG: 0,
      fiberG: 3.2,
      sodiumMg: 340,
      calciumMg: null,
      ironMg: null,
    },
    ingredientsText: 'Refined wheat flour, sugar, palm oil, milk solids',
    potentialAllergens: ['Wheat', 'Milk'],
    isIngredientDataComplete: true,
    source: 'ai_ocr',
  };

  const biscuitB: PackagedProductData = {
    id: 'biscuit_b',
    name: 'High-Fibre Oat Biscuit',
    brand: 'Brand B',
    category: 'Biscuits',
    servingSizeValue: 40,
    servingSizeUnit: 'g',
    netQuantityValue: 200,
    netQuantityUnit: 'g',
    priceInr: 50,
    per100: {
      calories: 430,
      proteinG: 11.5,
      carbsG: 58,
      totalSugarG: 10,
      addedSugarG: 7,
      totalFatG: 14,
      saturatedFatG: 4.5,
      transFatG: 0,
      fiberG: 9.5,
      sodiumMg: 240,
      calciumMg: 80,
      ironMg: 3.1,
    },
    ingredientsText: 'Whole oats, whole wheat flour, vegetable oil, peanuts',
    potentialAllergens: ['Wheat', 'Peanuts'],
    isIngredientDataComplete: true,
    source: 'ai_ocr',
  };

  // Unequal serving sizes warning
  const perServingCmp = compareProducts(
    biscuitA,
    biscuitB,
    'per_serving',
    { ...vegMuscleProfile, allergies: [] },
    targets,
    todayTotals
  );
  assert.ok(perServingCmp.unequalServingWarning?.includes('Unequal serving sizes'));
  assert.equal(perServingCmp.recommendedWinner, 'B');
  assert.equal(perServingCmp.rows.find((r) => r.key === 'calciumMg')?.valueA, null);

  // Per serving scaling check: Biscuit A (25g) -> 480 * 0.25 = 120 kcal
  const scaledA = scaleProductNutrients(biscuitA, 'per_serving');
  assert.equal(scaledA.calories, 120);

  // Allergen check when user has Peanut allergy
  const allergyCmp = compareProducts(
    biscuitA,
    biscuitB,
    'per_100',
    vegMuscleProfile,
    targets,
    todayTotals
  );
  assert.ok(allergyCmp.allergenWarningsB.some((w) => w.includes('Peanuts')));
});

test('Missing nutritional values return insufficient recommendation instead of fake winner', () => {
  const sparseA: PackagedProductData = {
    id: 'sparse_a',
    name: 'Unlabeled Snack A',
    brand: '',
    category: 'Snack',
    servingSizeValue: 30,
    servingSizeUnit: 'g',
    netQuantityValue: 100,
    netQuantityUnit: 'g',
    priceInr: null,
    per100: emptyProductNutrition(),
    ingredientsText: null,
    potentialAllergens: [],
    isIngredientDataComplete: false,
    source: 'ai_ocr',
  };
  const sparseB: PackagedProductData = { ...sparseA, id: 'sparse_b', name: 'Unlabeled Snack B' };

  const cmp = compareProducts(sparseA, sparseB, 'per_100', vegMuscleProfile, targets, todayTotals);
  assert.equal(cmp.sufficientData, false);
  assert.equal(cmp.recommendedWinner, 'insufficient');
  assert.equal(cmp.headline, 'Insufficient information for a reliable recommendation.');
});
