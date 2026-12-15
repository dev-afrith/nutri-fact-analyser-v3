-- NutriFact Analyzer Relational Schema (PostgreSQL / SQLite compatible)
-- Models user nutrition profiles, calculated metabolic targets, food catalog,
-- daily meal logs, and hydration tracking.

CREATE TABLE IF NOT EXISTS user_profiles (
  id VARCHAR(64) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  age INTEGER NOT NULL CHECK (age BETWEEN 13 AND 110),
  gender VARCHAR(16) NOT NULL CHECK (gender IN ('male', 'female', 'other')),
  height_cm NUMERIC(5, 1) NOT NULL CHECK (height_cm BETWEEN 100 AND 240),
  weight_kg NUMERIC(5, 1) NOT NULL CHECK (weight_kg BETWEEN 30 AND 250),
  activity_level VARCHAR(32) NOT NULL,
  fitness_goal VARCHAR(40) NOT NULL,
  dietary_preference VARCHAR(32) NOT NULL,
  allergies_json TEXT NOT NULL DEFAULT '[]',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS nutrition_targets (
  profile_id VARCHAR(64) PRIMARY KEY REFERENCES user_profiles(id) ON DELETE CASCADE,
  bmi NUMERIC(4, 1) NOT NULL,
  bmr INTEGER NOT NULL,
  tdee INTEGER NOT NULL,
  daily_calories INTEGER NOT NULL,
  protein_g NUMERIC(6, 1) NOT NULL,
  carbs_g NUMERIC(6, 1) NOT NULL,
  fat_g NUMERIC(6, 1) NOT NULL,
  fiber_g NUMERIC(6, 1) NOT NULL,
  water_ml INTEGER NOT NULL,
  iron_mg NUMERIC(6, 1) NOT NULL,
  calcium_mg NUMERIC(7, 1) NOT NULL,
  vitamin_b12_mcg NUMERIC(5, 2) NOT NULL,
  vitamin_d_mcg NUMERIC(5, 1) NOT NULL,
  potassium_mg NUMERIC(7, 1) NOT NULL,
  vitamin_c_mg NUMERIC(6, 1) NOT NULL,
  recalculated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS food_items (
  id VARCHAR(96) PRIMARY KEY,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  source VARCHAR(24) NOT NULL CHECK (source IN ('Curated', 'USDA', 'Scanned')),
  calories_per_100g NUMERIC(6, 1) NOT NULL,
  protein_per_100g NUMERIC(6, 1) NOT NULL,
  carbs_per_100g NUMERIC(6, 1) NOT NULL,
  fat_per_100g NUMERIC(6, 1) NOT NULL,
  fiber_per_100g NUMERIC(6, 1) NOT NULL,
  ingredients_text TEXT,
  known_allergens_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS logged_meals (
  id VARCHAR(96) PRIMARY KEY,
  profile_id VARCHAR(64) NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  food_id VARCHAR(96) REFERENCES food_items(id) ON DELETE SET NULL,
  food_name VARCHAR(180) NOT NULL,
  meal_type VARCHAR(20) NOT NULL CHECK (meal_type IN ('Breakfast', 'Lunch', 'Dinner', 'Snack')),
  log_date DATE NOT NULL,
  grams NUMERIC(7, 1) NOT NULL CHECK (grams > 0),
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein_g NUMERIC(6, 1) NOT NULL DEFAULT 0,
  carbs_g NUMERIC(6, 1) NOT NULL DEFAULT 0,
  fat_g NUMERIC(6, 1) NOT NULL DEFAULT 0,
  fiber_g NUMERIC(6, 1) NOT NULL DEFAULT 0,
  allergen_status VARCHAR(20) NOT NULL CHECK (allergen_status IN ('safe', 'warning', 'unverified')),
  logged_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS hydration_logs (
  profile_id VARCHAR(64) NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  water_ml INTEGER NOT NULL DEFAULT 0 CHECK (water_ml >= 0),
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (profile_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_logged_meals_profile_date
  ON logged_meals(profile_id, log_date DESC);
