import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNutritionTargets,
  evaluateFoodAllergens,
  summarizeDailyEntries,
} from './nutritionEngine';
import { UserProfile, FoodItem, LoggedFoodEntry } from '../types/nutrition';

const testProfile: UserProfile = {
  name: 'Test Athlete',
  age: 28,
  gender: 'male',
  heightCm: 178,
  weightKg: 75,
  activityLevel: 'moderately_active',
  fitnessGoal: 'Muscle Gain',
  dietaryPreference: 'Non-Vegetarian',
  allergies: ['Peanuts', 'Milk'],
  foodPreferences: [],
};

test('calculateNutritionTargets computes valid caloric budget and macros for muscle gain', () => {
  const targets = calculateNutritionTargets(testProfile);
  assert.ok(targets.calories > 2000, 'Calorie target should be realistic for active male muscle gain');
  assert.ok(targets.proteinG >= 135, 'Protein target should be optimized for muscle synthesis');
  assert.ok(targets.carbsG > 100, 'Carbohydrates should be positive');
  assert.ok(targets.fatG > 40, 'Fat should be positive');
  assert.ok(targets.waterMl >= 2500, 'Water target should meet hydration standard');
});

test('evaluateFoodAllergens detects explicit and hidden allergens', () => {
  const safeApple: FoodItem = {
    id: 'apple-1',
    name: 'Honeycrisp Apple',
    category: 'Fruits',
    source: 'Curated',
    nutrientsPer100g: {
      calories: 52,
      proteinG: 0.3,
      carbsG: 14,
      fatG: 0.2,
      fiberG: 2.4,
      ironMg: 0.1,
      calciumMg: 6,
      vitaminB12Mcg: 0,
      vitaminDMcg: 0,
      potassiumMg: 107,
      vitaminCMg: 4.6,
    },
    servings: [{ unit: '100g', label: '100g', grams: 100 }],
    dietaryTags: ['Vegan', 'Vegetarian'],
    knownAllergens: [],
    ingredientsText: '100% fresh apples',
  };

  const evalSafe = evaluateFoodAllergens(safeApple, ['Peanuts', 'Milk']);
  assert.equal(evalSafe.status, 'safe');
  assert.equal(evalSafe.matchedUserAllergens.length, 0);

  const milkPaneer: FoodItem = {
    id: 'paneer-1',
    name: 'Fresh Paneer Tikka',
    category: 'Dairy',
    source: 'Curated',
    nutrientsPer100g: {
      calories: 265,
      proteinG: 18,
      carbsG: 3,
      fatG: 20,
      fiberG: 0,
      ironMg: 0.2,
      calciumMg: 208,
      vitaminB12Mcg: 0.9,
      vitaminDMcg: 0.5,
      potassiumMg: 130,
      vitaminCMg: 0,
    },
    servings: [{ unit: '100g', label: '100g', grams: 100 }],
    dietaryTags: ['Vegetarian'],
    knownAllergens: ['Milk'],
    ingredientsText: 'milk, curd, spices',
  };

  const evalWarning = evaluateFoodAllergens(milkPaneer, ['Milk']);
  assert.equal(evalWarning.status, 'warning');
  assert.ok(evalWarning.matchedUserAllergens.some((m) => m.allergen === 'Milk'));
});

test('summarizeDailyEntries sums macros accurately', () => {
  const entries: LoggedFoodEntry[] = [
    {
      id: 'log-1',
      date: '2026-12-14',
      mealType: 'Breakfast',
      foodId: 'food-1',
      foodName: 'Oatmeal',
      servingLabel: '1 bowl',
      grams: 100,
      calories: 150,
      proteinG: 5,
      carbsG: 27,
      fatG: 3,
      fiberG: 4,
      ironMg: 1.5,
      calciumMg: 20,
      vitaminB12Mcg: 0,
      vitaminDMcg: 0,
      potassiumMg: 150,
      vitaminCMg: 0,
      source: 'Curated',
      allergenStatus: 'safe',
      loggedAt: new Date().toISOString(),
    },
    {
      id: 'log-2',
      date: '2026-12-14',
      mealType: 'Lunch',
      foodId: 'food-2',
      foodName: 'Tofu Salad',
      servingLabel: '1 plate',
      grams: 150,
      calories: 180,
      proteinG: 15,
      carbsG: 6,
      fatG: 10,
      fiberG: 3,
      ironMg: 2.8,
      calciumMg: 150,
      vitaminB12Mcg: 0,
      vitaminDMcg: 0,
      potassiumMg: 220,
      vitaminCMg: 12,
      source: 'Curated',
      allergenStatus: 'safe',
      loggedAt: new Date().toISOString(),
    },
  ];

  const summary = summarizeDailyEntries(entries, 1200);
  assert.equal(summary.calories, 330);
  assert.equal(summary.proteinG, 20);
  assert.equal(summary.carbsG, 33);
  assert.equal(summary.fatG, 13);
  assert.equal(summary.fiberG, 7);
  assert.equal(summary.waterMl, 1200);
  assert.equal(summary.entryCount, 2);
});
