export type AppView =
  | 'landing'
  | 'login'
  | 'register'
  | 'profile-setup'
  | 'dashboard'
  | 'scanner'
  | 'calculator'
  | 'recommendations'
  | 'allergies'
  | 'deficiencies'
  | 'replacements'
  | 'chatbot'
  | 'history'
  | 'settings';

export type Gender = 'male' | 'female' | 'other';

export type ActivityLevel =
  | 'sedentary'
  | 'lightly_active'
  | 'moderately_active'
  | 'very_active'
  | 'extra_active';

export type FitnessGoal =
  | 'Weight Loss'
  | 'Muscle Gain'
  | 'Weight Maintenance'
  | 'General Fitness';

export type DietaryPreference =
  | 'Vegetarian'
  | 'Vegan'
  | 'Eggetarian'
  | 'Non-Vegetarian';

export type MealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';

export type ServingUnit = '100g' | 'piece' | 'bowl' | 'cup' | 'serving';

export interface UserAccount {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
  profileCompleted: boolean;
  authProvider?: 'local' | 'google';
  displayName?: string;
}

export interface UserProfile {
  name: string;
  age: number;
  gender: Gender;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevel;
  fitnessGoal: FitnessGoal;
  dietaryPreference: DietaryPreference;
  foodPreferences: string[];
  allergies: string[];
}

export interface NutritionTargets {
  bmi: number;
  bmiCategory: 'Underweight' | 'Normal' | 'Overweight' | 'Obese';
  bmr: number;
  tdee: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  waterMl: number;
  rda: {
    ironMg: number;
    calciumMg: number;
    vitaminB12Mcg: number;
    vitaminDMcg: number;
    proteinG: number;
    fiberG: number;
    potassiumMg: number;
    vitaminCMg: number;
  };
}

export interface NutrientsPer100g {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  ironMg: number | null;
  calciumMg: number | null;
  vitaminB12Mcg: number | null;
  vitaminDMcg: number | null;
  potassiumMg: number | null;
  vitaminCMg: number | null;
}

export interface ServingConversion {
  unit: ServingUnit;
  label: string;
  grams: number;
}

export interface FoodItem {
  id: string;
  fdcId?: number;
  name: string;
  brand?: string;
  category: string;
  source: 'USDA' | 'Curated' | 'AI Scan';
  dataType?: string;
  upc?: string;
  nutrientsPer100g: NutrientsPer100g;
  servings: ServingConversion[];
  dietaryTags: DietaryPreference[];
  ingredientsText: string | null;
  knownAllergens: string[];
  subComponents?: string[];
}

export interface LoggedFoodEntry {
  id: string;
  date: string; // YYYY-MM-DD
  mealType: MealType;
  foodId: string;
  foodName: string;
  grams: number;
  servingLabel: string;
  source: 'USDA' | 'Curated' | 'AI Scan';
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  ironMg: number | null;
  calciumMg: number | null;
  vitaminB12Mcg: number | null;
  vitaminDMcg: number | null;
  potassiumMg: number | null;
  vitaminCMg: number | null;
  allergenStatus: 'safe' | 'warning' | 'unverified';
  loggedAt: string;
}

export interface DailyTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  ironMg: number;
  calciumMg: number;
  vitaminB12Mcg: number;
  vitaminDMcg: number;
  potassiumMg: number;
  vitaminCMg: number;
  waterMl: number;
  entryCount: number;
}

export interface AllergenMatch {
  allergen: string;
  triggerIngredient: string;
  explanation: string;
  matchesUserAllergy: boolean;
}

export interface AllergenEvaluation {
  status: 'safe' | 'warning' | 'unverified';
  message: string;
  matchedUserAllergens: AllergenMatch[];
  otherDetectedAllergens: AllergenMatch[];
  isIngredientDataComplete: boolean;
}

export interface ScannedFoodItem {
  id: string;
  name: string;
  estimatedGrams: number;
  servingUnit: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  ironPer100g: number | null;
  calciumPer100g: number | null;
  vitaminB12Per100g: number | null;
  vitaminDPer100g: number | null;
  potassiumPer100g: number | null;
  vitaminCPer100g: number | null;
  subComponents: string[];
  ingredientsText: string;
  potentialAllergens: string[];
  isIngredientDataComplete: boolean;
  notes?: string;
}

export interface ScanResponse {
  scanType: 'meal' | 'label';
  summary: string;
  confidenceScore: number;
  rawLabelText?: string;
  disclaimer: string;
  items: ScannedFoodItem[];
}

export interface FoodRecommendation {
  food: FoodItem;
  recommendedGrams: number;
  servingLabel: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  fitScore: number;
  reasons: string[];
  filledGaps: string[];
  allergenEval: AllergenEvaluation;
}

export interface NutrientGapItem {
  key: 'ironMg' | 'calciumMg' | 'vitaminB12Mcg' | 'vitaminDMcg' | 'proteinG' | 'fiberG' | 'potassiumMg' | 'vitaminCMg';
  label: string;
  unit: string;
  intake: number;
  target: number;
  percentOfTarget: number;
  status: 'Dietary Intake Gap' | 'Approaching Target' | 'On Track';
  suggestedFoods: FoodItem[];
  guidanceNote: string;
}

export interface SmartReplacementOption {
  alternative: FoodItem;
  grams: number;
  servingLabel: string;
  altMacros: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  deltas: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  rationale: string;
  triggersResolved: string[];
}

export interface SmartReplacementAnalysis {
  originalFood: FoodItem;
  originalGrams: number;
  originalMacros: {
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    fiberG: number;
  };
  triggers: string[];
  replacements: SmartReplacementOption[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

// ============================================================================
// Restaurant Menu Scanner Types
// ============================================================================

export type MenuDietaryClass = 'Vegetarian' | 'Eggetarian' | 'Non-Vegetarian' | 'Unknown';

export type MenuFilterKey =
  | 'highest_protein'
  | 'lowest_calories'
  | 'high_fibre'
  | 'low_sugar'
  | 'low_sodium'
  | 'low_fat'
  | 'muscle_gain'
  | 'weight_management'
  | 'balanced_meal'
  | 'vegetarian'
  | 'budget_friendly'
  | 'best_protein_per_rupee';

export interface RestaurantMenuDish {
  id: string;
  name: string;
  category: string;
  description: string;
  cuisine: string;
  priceInr: number | null;
  dietaryClass: MenuDietaryClass;
  servingSizeLabel: string;
  servingGrams: number;
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
  nutritionSource: 'restaurant_verified' | 'estimated';
  potentialAllergens: string[];
  ingredientsHint: string;
  isIngredientDataComplete: boolean;
}

export interface RestaurantMenuScanResult {
  restaurantName?: string;
  cuisineSummary: string;
  summary: string;
  confidenceScore: number;
  disclaimer: string;
  dishes: RestaurantMenuDish[];
}

export interface MenuRecommendationCard {
  badge: string;
  categoryKey:
    | 'best_overall'
    | 'highest_protein'
    | 'lower_calorie'
    | 'best_value'
    | 'balanced_meal';
  title: string;
  dish: RestaurantMenuDish;
  reason: string;
  tradeOffs: string[];
  allergenWarnings: string[];
  proteinPerRupee: number | null;
}

// ============================================================================
// Smart Product Comparison Types
// ============================================================================

export type ProductNutrientKey =
  | 'calories'
  | 'proteinG'
  | 'carbsG'
  | 'totalSugarG'
  | 'addedSugarG'
  | 'totalFatG'
  | 'saturatedFatG'
  | 'transFatG'
  | 'fiberG'
  | 'sodiumMg'
  | 'calciumMg'
  | 'ironMg';

export type ProductNutritionValues = Record<ProductNutrientKey, number | null>;

export type ComparisonScaleMode = 'per_100' | 'per_serving' | 'entire_package';

export interface PackagedProductData {
  id: string;
  name: string;
  brand: string;
  category: string;
  barcode?: string;
  servingSizeValue: number | null;
  servingSizeUnit: 'g' | 'ml';
  netQuantityValue: number | null;
  netQuantityUnit: 'g' | 'ml';
  priceInr: number | null;
  per100: ProductNutritionValues;
  perServing?: ProductNutritionValues | null;
  ingredientsText: string | null;
  potentialAllergens: string[];
  isIngredientDataComplete: boolean;
  source: 'ai_ocr' | 'usda' | 'manual';
  confidenceScore?: number;
  notes?: string;
}

export interface ProductComparisonRow {
  key: ProductNutrientKey;
  label: string;
  unit: string;
  higherIsBetter: boolean | null; // null = neutral (e.g. calories/carbs depend on goal)
  valueA: number | null;
  valueB: number | null;
  difference: number | null; // valueB - valueA
  winner: 'A' | 'B' | 'tie' | 'na';
}

export interface ProductCategoryVerdict {
  key:
    | 'overall'
    | 'muscle_gain'
    | 'weight_management'
    | 'lower_sugar'
    | 'higher_protein'
    | 'higher_fibre'
    | 'lower_sodium'
    | 'best_value'
    | 'dietary_match';
  label: string;
  winner: 'A' | 'B' | 'tie' | 'insufficient';
  summary: string;
}

export interface ProductComparisonAnalysis {
  sufficientData: boolean;
  scaleMode: ComparisonScaleMode;
  unitCompatibilityWarning: string | null;
  unequalServingWarning: string | null;
  recommendedWinner: 'A' | 'B' | 'tie' | 'insufficient';
  headline: string;
  whyWinner: string[];
  considerations: string[];
  allergenWarningsA: string[];
  allergenWarningsB: string[];
  finalRecommendation: string;
  rows: ProductComparisonRow[];
  categoryVerdicts: ProductCategoryVerdict[];
}

export interface SavedProductComparison {
  id: string;
  createdAt: string;
  productA: PackagedProductData;
  productB: PackagedProductData;
  recommendedWinner: 'A' | 'B' | 'tie' | 'insufficient';
  headline: string;
}
