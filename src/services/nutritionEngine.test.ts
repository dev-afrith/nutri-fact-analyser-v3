import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateNutritionTargets,
  evaluateFoodAllergens,
  generateSmartReplacements,
  summarizeDailyEntries,
} from './nutritionEngine';
import { CURATED_FOODS } from '../data/curatedFoods';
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

test('evaluateFoodAllergens catches custom food allergies across singular/plural, subComponents, aliases, and meal scans', () => {
  // Custom food added as singular "Banana", scanned item is plural "Fresh Bananas" with incomplete visual label
  const scannedBananas = {
    name: 'Fresh Bananas',
    source: 'AI Scan' as const,
    ingredientsText: 'ripe yellow bananas',
    knownAllergens: [] as string[],
    subComponents: ['Banana Slices'],
    isIngredientDataComplete: false,
  };
  const bananaWarning = evaluateFoodAllergens(scannedBananas, ['Banana']);
  assert.equal(bananaWarning.status, 'warning');
  assert.ok(bananaWarning.matchedUserAllergens.some((m) => m.allergen === 'Banana'));

  // Custom food added as plural "Tomatoes", scanned item is singular "Tomato Soup"
  const scannedTomatoSoup = {
    name: 'Roasted Tomato Soup',
    source: 'AI Scan' as const,
    ingredientsText: 'tomato puree, herbs',
    knownAllergens: [] as string[],
    subComponents: [],
    isIngredientDataComplete: false,
  };
  const tomatoWarning = evaluateFoodAllergens(scannedTomatoSoup, ['Tomatoes']);
  assert.equal(tomatoWarning.status, 'warning');

  // Custom allergy matched inside subComponents of a composite scanned meal
  const scannedThali = {
    name: 'South Indian Breakfast Plate',
    source: 'AI Scan' as const,
    ingredientsText: 'fermented rice, lentils',
    knownAllergens: [] as string[],
    subComponents: ['Plain Dosa', 'Fresh Coconut Chutney'],
    isIngredientDataComplete: false,
  };
  const coconutWarning = evaluateFoodAllergens(scannedThali, ['Coconut']);
  assert.equal(coconutWarning.status, 'warning');

  // Singular/alias custom allergy "Peanut" vs Gemini detectedAllergens ["Peanuts"]
  const scannedPeanutBar = {
    name: 'Crunchy Energy Bar',
    source: 'AI Scan' as const,
    ingredientsText: '',
    knownAllergens: ['Peanuts'],
    subComponents: [],
    isIngredientDataComplete: false,
  };
  const peanutWarning = evaluateFoodAllergens(scannedPeanutBar, ['Peanut']);
  assert.equal(peanutWarning.status, 'warning');

  // Unrelated allergy on a visual-only meal scan remains unverified (never falsely safe)
  const unrelatedUnverified = evaluateFoodAllergens(scannedBananas, ['Shellfish']);
  assert.equal(unrelatedUnverified.status, 'unverified');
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

test('generateSmartReplacements recommends category-relevant alternatives instead of defaulting to Yellow Dal Tadka', () => {
  const targets = calculateNutritionTargets(testProfile);
  const emptyTotals = summarizeDailyEntries([], 2000);

  // 1. Dairy Milk replacement (with Milk allergy) -> Soy Milk, not Dal Tadka or Roasted Chickpeas
  const milk = CURATED_FOODS.find((f) => f.id === 'curated-milk')!;
  const milkSwap = generateSmartReplacements(milk, 250, testProfile, targets, emptyTotals, CURATED_FOODS);
  assert.equal(milkSwap.replacements[0]?.alternative.id, 'curated-fortified-soy-milk');

  // 2. Paneer replacement (with Milk allergy) -> Firm Tofu / Chicken, not Dal Tadka
  const paneer = CURATED_FOODS.find((f) => f.id === 'curated-paneer')!;
  const paneerSwap = generateSmartReplacements(paneer, 80, testProfile, targets, emptyTotals, CURATED_FOODS);
  assert.notEqual(paneerSwap.replacements[0]?.alternative.id, 'curated-dal-tadka');

  // 3. Peanut Butter replacement (with Peanuts allergy) -> Raw Almonds / Roasted Chickpeas, not Dal Tadka
  const pb = CURATED_FOODS.find((f) => f.id === 'curated-peanut-butter')!;
  const pbSwap = generateSmartReplacements(pb, 32, testProfile, targets, emptyTotals, CURATED_FOODS);
  assert.ok(
    ['curated-almonds', 'curated-roasted-chickpeas'].includes(pbSwap.replacements[0]?.alternative.id),
    `Expected nut/snack alternative for peanut butter, got ${pbSwap.replacements[0]?.alternative.name}`
  );

  // 4. Fruit Banana replacement (with Banana allergy) -> Fresh Orange, not Dal Tadka
  const banana = CURATED_FOODS.find((f) => f.id === 'curated-banana')!;
  const bananaProfile: UserProfile = { ...testProfile, allergies: ['Banana'] };
  const bananaSwap = generateSmartReplacements(banana, 118, bananaProfile, targets, emptyTotals, CURATED_FOODS);
  assert.equal(bananaSwap.replacements[0]?.alternative.id, 'curated-orange');

  // 5. Masala Dosa replacement -> South Indian / crepe alternative, not Dal Tadka
  const masalaDosa = CURATED_FOODS.find((f) => f.id === 'curated-masala-dosa')!;
  const dosaSwap = generateSmartReplacements(masalaDosa, 210, testProfile, targets, emptyTotals, CURATED_FOODS);
  assert.ok(
    ['curated-dosa-plain', 'curated-idli', 'curated-moong-chilla'].includes(
      dosaSwap.replacements[0]?.alternative.id
    ),
    `Expected South Indian / crepe swap for Masala Dosa, got ${dosaSwap.replacements[0]?.alternative.name}`
  );

  // 6. Whole Wheat Roti (Vegetarian Demo Profile) -> grain/crepe swap, not Dal Tadka
  const vegProfile: UserProfile = {
    ...testProfile,
    dietaryPreference: 'Vegetarian',
    allergies: ['Peanuts', 'Shellfish'],
  };
  const roti = CURATED_FOODS.find((f) => f.id === 'curated-roti')!;
  const rotiSwap = generateSmartReplacements(roti, 80, vegProfile, targets, emptyTotals, CURATED_FOODS);
  assert.notEqual(rotiSwap.replacements[0]?.alternative.id, 'curated-dal-tadka');

  // 7. Restaurant Mixed Veg Curry -> curry/dal swap (Dal Tadka or Sambar)
  const curry = CURATED_FOODS.find((f) => f.id === 'curated-restaurant-curry-unverified')!;
  const currySwap = generateSmartReplacements(curry, 220, vegProfile, targets, emptyTotals, CURATED_FOODS);
  assert.ok(
    ['curated-dal-tadka', 'curated-sambar'].includes(currySwap.replacements[0]?.alternative.id),
    `Expected curry/dal swap for takeout curry, got ${currySwap.replacements[0]?.alternative.name}`
  );

  // 8. Simulated USDA search items (Pizza, Apple, Ice Cream) get distinct, relevant swaps
  const usdaPizza: FoodItem = {
    id: 'usda-pizza',
    name: 'Pepperoni Pizza, Fast Food',
    category: 'Fast Foods',
    source: 'USDA',
    nutrientsPer100g: {
      calories: 276,
      proteinG: 11.4,
      carbsG: 30.2,
      fatG: 12.1,
      fiberG: 1.9,
      ironMg: 1.5,
      calciumMg: 165,
      vitaminB12Mcg: 0.4,
      vitaminDMcg: 0,
      potassiumMg: 185,
      vitaminCMg: 0,
    },
    servings: [{ unit: 'serving', label: '1 slice (120g)', grams: 120 }],
    dietaryTags: ['Non-Vegetarian'],
    ingredientsText: 'Enriched wheat flour, mozzarella cheese, tomato sauce, pepperoni.',
    knownAllergens: ['Wheat', 'Milk'],
  };
  const pizzaSwap = generateSmartReplacements(usdaPizza, 120, vegProfile, targets, emptyTotals, CURATED_FOODS);
  assert.notEqual(pizzaSwap.replacements[0]?.alternative.id, 'curated-dal-tadka');

  const usdaApple: FoodItem = {
    id: 'usda-apple',
    name: 'Apples, raw, with skin',
    category: 'Fruits and Fruit Juices',
    source: 'USDA',
    nutrientsPer100g: {
      calories: 52,
      proteinG: 0.3,
      carbsG: 13.8,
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
    dietaryTags: ['Vegan', 'Vegetarian', 'Eggetarian', 'Non-Vegetarian'],
    ingredientsText: 'Apple.',
    knownAllergens: [],
  };
  const appleSwap = generateSmartReplacements(usdaApple, 180, vegProfile, targets, emptyTotals, CURATED_FOODS);
  assert.ok(
    ['curated-orange', 'curated-banana'].includes(appleSwap.replacements[0]?.alternative.id),
    `Expected fruit swap for Apple, got ${appleSwap.replacements[0]?.alternative.name}`
  );
});
