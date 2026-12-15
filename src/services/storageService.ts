import { CURATED_FOODS } from '../data/curatedFoods';
import {
  ChatMessage,
  FoodItem,
  LoggedFoodEntry,
  MealType,
  SavedProductComparison,
  UserAccount,
  UserProfile,
} from '../types/nutrition';
import { round1, scaleNutrient } from './nutritionEngine';

const KEYS = {
  ACCOUNTS: 'nfa_accounts_v1',
  SESSION_USER_ID: 'nfa_session_user_id_v1',
  USDA_KEY: 'nfa_usda_api_key_v1',
  USDA_CACHE: 'nfa_usda_cache_v1',
  GEMINI_BACKUP_KEY: 'nfa_gemini_backup_key_v1',
};

function userKey(userId: string, suffix: string): string {
  return `nfa_user_${userId}_${suffix}_v1`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPastIsoDates(days: number): string[] {
  const dates: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - i);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
  }
  return dates;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function simpleHash(password: string): string {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    hash = (hash << 5) - hash + password.charCodeAt(i);
    hash |= 0;
  }
  return `h_${Math.abs(hash)}`;
}

// Accounts & Session
export function getAccounts(): UserAccount[] {
  return readJson<UserAccount[]>(KEYS.ACCOUNTS, []);
}

export function getSessionUserId(): string | null {
  return localStorage.getItem(KEYS.SESSION_USER_ID);
}

export function getActiveAccount(): UserAccount | null {
  const id = getSessionUserId();
  if (!id) return null;
  return getAccounts().find((a) => a.id === id) || null;
}

export function setSessionUserId(userId: string | null): void {
  if (!userId) {
    localStorage.removeItem(KEYS.SESSION_USER_ID);
  } else {
    localStorage.setItem(KEYS.SESSION_USER_ID, userId);
  }
}

export function registerAccount(
  email: string,
  password: string
): { ok: true; account: UserAccount } | { ok: false; error: string } {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }

  const accounts = getAccounts();
  if (accounts.some((a) => a.email === normalizedEmail)) {
    return { ok: false, error: 'An account with this email already exists. Please log in.' };
  }

  const account: UserAccount = {
    id: `usr_${Date.now()}`,
    email: normalizedEmail,
    passwordHash: simpleHash(password),
    createdAt: new Date().toISOString(),
    profileCompleted: false,
  };

  writeJson(KEYS.ACCOUNTS, [...accounts, account]);
  setSessionUserId(account.id);
  return { ok: true, account };
}

export function loginAccount(
  email: string,
  password: string
): { ok: true; account: UserAccount } | { ok: false; error: string } {
  const normalizedEmail = email.trim().toLowerCase();
  const accounts = getAccounts();
  const found = accounts.find((a) => a.email === normalizedEmail);
  if (!found || found.passwordHash !== simpleHash(password)) {
    return { ok: false, error: 'Invalid email or password. Try loading the Demo Profile for instant access.' };
  }
  setSessionUserId(found.id);
  return { ok: true, account: found };
}

export function upsertExternalAccount(account: UserAccount): void {
  const accounts = getAccounts();
  const exists = accounts.some((a) => a.id === account.id);
  const next = exists
    ? accounts.map((a) => (a.id === account.id ? { ...a, ...account } : a))
    : [...accounts, account];
  writeJson(KEYS.ACCOUNTS, next);
  setSessionUserId(account.id);
}

export function markProfileCompleted(userId: string): void {
  const accounts = getAccounts().map((a) =>
    a.id === userId ? { ...a, profileCompleted: true } : a
  );
  writeJson(KEYS.ACCOUNTS, accounts);
}

// Profile
export function getUserProfile(userId: string): UserProfile | null {
  return readJson<UserProfile | null>(userKey(userId, 'profile'), null);
}

export function saveUserProfile(userId: string, profile: UserProfile): void {
  writeJson(userKey(userId, 'profile'), profile);
  markProfileCompleted(userId);
}

// Food Logs
export function getFoodLogs(userId: string): LoggedFoodEntry[] {
  return readJson<LoggedFoodEntry[]>(userKey(userId, 'food_logs'), []);
}

export function saveFoodLogs(userId: string, logs: LoggedFoodEntry[]): void {
  writeJson(userKey(userId, 'food_logs'), logs);
}

export function appendFoodLog(userId: string, entry: LoggedFoodEntry): LoggedFoodEntry[] {
  const next = [entry, ...getFoodLogs(userId)];
  saveFoodLogs(userId, next);
  return next;
}

export function deleteFoodLog(userId: string, entryId: string): LoggedFoodEntry[] {
  const next = getFoodLogs(userId).filter((e) => e.id !== entryId);
  saveFoodLogs(userId, next);
  return next;
}

// Water Logs (Map<YYYY-MM-DD, number>)
export function getWaterLogs(userId: string): Record<string, number> {
  return readJson<Record<string, number>>(userKey(userId, 'water_logs'), {});
}

export function saveWaterLogs(userId: string, waterLogs: Record<string, number>): void {
  writeJson(userKey(userId, 'water_logs'), waterLogs);
}

export function updateWaterForDate(userId: string, date: string, deltaMl: number): Record<string, number> {
  const current = getWaterLogs(userId);
  const nextVal = Math.max(0, (current[date] || 0) + deltaMl);
  const updated = { ...current, [date]: nextVal };
  writeJson(userKey(userId, 'water_logs'), updated);
  return updated;
}

// Chat History
export function getChatHistory(userId: string): ChatMessage[] {
  return readJson<ChatMessage[]>(userKey(userId, 'chat_history'), []);
}

export function saveChatHistory(userId: string, messages: ChatMessage[]): void {
  writeJson(userKey(userId, 'chat_history'), messages);
}

// USDA API Key & Cache
export function getUsdaApiKey(): string {
  return localStorage.getItem(KEYS.USDA_KEY) || '';
}

export function setUsdaApiKey(key: string): void {
  localStorage.setItem(KEYS.USDA_KEY, key.trim());
}

export function getSecondaryGeminiKey(): string {
  return localStorage.getItem(KEYS.GEMINI_BACKUP_KEY) || '';
}

export function setSecondaryGeminiKey(key: string): void {
  localStorage.setItem(KEYS.GEMINI_BACKUP_KEY, key.trim());
}

export function getCachedUsdaFoods(): FoodItem[] {
  return readJson<FoodItem[]>(KEYS.USDA_CACHE, []);
}

export function saveCachedUsdaFood(food: FoodItem): void {
  const existing = getCachedUsdaFoods();
  const filtered = existing.filter((f) => f.id !== food.id);
  writeJson(KEYS.USDA_CACHE, [food, ...filtered].slice(0, 60));
}

// Helper to create a LoggedFoodEntry from a FoodItem
export function buildLoggedEntry(
  food: FoodItem,
  grams: number,
  servingLabel: string,
  mealType: MealType,
  date: string,
  allergenStatus: 'safe' | 'warning' | 'unverified'
): LoggedFoodEntry {
  const n = food.nutrientsPer100g;
  return {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    date,
    mealType,
    foodId: food.id,
    foodName: food.name,
    grams,
    servingLabel,
    source: food.source,
    calories: Math.round((n.calories * grams) / 100),
    proteinG: round1((n.proteinG * grams) / 100),
    carbsG: round1((n.carbsG * grams) / 100),
    fatG: round1((n.fatG * grams) / 100),
    fiberG: round1((n.fiberG * grams) / 100),
    ironMg: scaleNutrient(n.ironMg, grams),
    calciumMg: scaleNutrient(n.calciumMg, grams),
    vitaminB12Mcg: scaleNutrient(n.vitaminB12Mcg, grams),
    vitaminDMcg: scaleNutrient(n.vitaminDMcg, grams),
    potassiumMg: scaleNutrient(n.potassiumMg, grams),
    vitaminCMg: scaleNutrient(n.vitaminCMg, grams),
    allergenStatus,
    loggedAt: new Date().toISOString(),
  };
}

// Instant Demo Profile Loader
export const DEMO_PROFILE: UserProfile = {
  name: 'Aarav Sharma',
  age: 28,
  gender: 'male',
  heightCm: 175,
  weightKg: 73,
  activityLevel: 'moderately_active',
  fitnessGoal: 'Muscle Gain',
  dietaryPreference: 'Vegetarian',
  foodPreferences: ['South Indian', 'Indian Staple', 'High Protein', 'Millets'],
  allergies: ['Peanuts', 'Shellfish'],
};

export function loadDemoProfileAccount(): {
  account: UserAccount;
  profile: UserProfile;
  logs: LoggedFoodEntry[];
  waterLogs: Record<string, number>;
  chatHistory: ChatMessage[];
} {
  const demoId = 'usr_demo_aarav';
  const demoEmail = 'demo@nutritionanalyzer.app';
  const accounts = getAccounts();
  let account = accounts.find((a) => a.id === demoId);
  if (!account) {
    account = {
      id: demoId,
      email: demoEmail,
      passwordHash: simpleHash('demo1234'),
      createdAt: new Date().toISOString(),
      profileCompleted: true,
    };
    writeJson(KEYS.ACCOUNTS, [...accounts, account]);
  } else {
    markProfileCompleted(demoId);
    account = { ...account, profileCompleted: true };
  }

  setSessionUserId(demoId);
  saveUserProfile(demoId, DEMO_PROFILE);

  const findFood = (id: string) => CURATED_FOODS.find((f) => f.id === id) || CURATED_FOODS[0];
  const dates = getPastIsoDates(7);
  const today = dates[dates.length - 1];

  const seededLogs: LoggedFoodEntry[] = [];
  const seededWater: Record<string, number> = {};

  // Seed realistic 6 prior days + today's partial intake (so remaining calories & gaps show meaningfully)
  const dayTemplates: Array<Array<{ foodId: string; grams: number; label: string; meal: MealType }>> = [
    [
      { foodId: 'curated-dosa-plain', grams: 180, label: '2 medium dosas (180g)', meal: 'Breakfast' },
      { foodId: 'curated-sambar', grams: 220, label: '1 bowl (220g)', meal: 'Breakfast' },
      { foodId: 'curated-dal-tadka', grams: 240, label: '1 cup (240g)', meal: 'Lunch' },
      { foodId: 'curated-roti', grams: 120, label: '3 rotis (120g)', meal: 'Lunch' },
      { foodId: 'curated-paneer', grams: 120, label: '120g grilled paneer', meal: 'Dinner' },
      { foodId: 'curated-spinach', grams: 150, label: '1 bowl (150g)', meal: 'Dinner' },
      { foodId: 'curated-greek-yogurt', grams: 170, label: '1 bowl (170g)', meal: 'Snack' },
    ],
    [
      { foodId: 'curated-moong-chilla', grams: 170, label: '2 chillas (170g)', meal: 'Breakfast' },
      { foodId: 'curated-milk', grams: 250, label: '1 glass (250g)', meal: 'Breakfast' },
      { foodId: 'curated-ragi', grams: 200, label: '1 ragi mudde (200g)', meal: 'Lunch' },
      { foodId: 'curated-sambar', grams: 240, label: '1 cup (240g)', meal: 'Lunch' },
      { foodId: 'curated-tofu', grams: 150, label: '150g stir-fried tofu', meal: 'Dinner' },
      { foodId: 'curated-brown-rice', grams: 180, label: '1 bowl (180g)', meal: 'Dinner' },
      { foodId: 'curated-banana', grams: 118, label: '1 medium banana (118g)', meal: 'Snack' },
    ],
  ];

  dates.slice(0, 6).forEach((dt, idx) => {
    const template = dayTemplates[idx % dayTemplates.length];
    template.forEach((item) => {
      seededLogs.push(
        buildLoggedEntry(findFood(item.foodId), item.grams, item.label, item.meal, dt, 'safe')
      );
    });
    seededWater[dt] = 2000 + (idx % 3) * 250;
  });

  // Today's meals (Breakfast + Lunch logged so user has ~1150 kcal remaining & visible gaps for Iron/Vit D/B12)
  const todayItems: Array<{ foodId: string; grams: number; label: string; meal: MealType }> = [
    { foodId: 'curated-dosa-plain', grams: 180, label: '2 plain dosas (180g)', meal: 'Breakfast' },
    { foodId: 'curated-sambar', grams: 200, label: '1 bowl sambar (200g)', meal: 'Breakfast' },
    { foodId: 'curated-coconut-chutney', grams: 45, label: '2 tbsp chutney (45g)', meal: 'Breakfast' },
    { foodId: 'curated-dal-tadka', grams: 220, label: '1 bowl dal tadka (220g)', meal: 'Lunch' },
    { foodId: 'curated-paneer', grams: 100, label: '100g paneer cubes', meal: 'Lunch' },
    { foodId: 'curated-roti', grams: 80, label: '2 whole wheat rotis (80g)', meal: 'Lunch' },
    { foodId: 'curated-banana', grams: 118, label: '1 medium banana (118g)', meal: 'Snack' },
  ];

  todayItems.forEach((item) => {
    seededLogs.push(
      buildLoggedEntry(findFood(item.foodId), item.grams, item.label, item.meal, today, 'safe')
    );
  });
  seededWater[today] = 1500;

  saveFoodLogs(demoId, seededLogs);
  writeJson(userKey(demoId, 'water_logs'), seededWater);

  const initialChat: ChatMessage[] = [
    {
      id: 'chat_welcome_demo',
      role: 'assistant',
      text: `Hi ${DEMO_PROFILE.name}! I have your Vegetarian Muscle Gain targets and active Peanut & Shellfish allergy guardrails loaded. Ask me anything about hitting your remaining daily protein, optimizing regional meals like dosa and dal, or bridging today's dietary intake gaps.`,
      timestamp: new Date().toISOString(),
    },
  ];
  saveChatHistory(demoId, initialChat);

  return {
    account,
    profile: DEMO_PROFILE,
    logs: seededLogs,
    waterLogs: seededWater,
    chatHistory: initialChat,
  };
}

// ============================================================================
// Saved Product Comparisons & Scanner Reference Cache
// ============================================================================

const SCAN_CACHE_KEY = 'nfa_scanner_cache_v1';

export function getSavedComparisons(userId?: string | null): SavedProductComparison[] {
  const uid = userId || getSessionUserId() || 'guest';
  return readJson<SavedProductComparison[]>(userKey(uid, 'product_comparisons'), []);
}

export function saveProductComparison(
  comparison: SavedProductComparison,
  userId?: string | null
): SavedProductComparison[] {
  const uid = userId || getSessionUserId() || 'guest';
  const existing = getSavedComparisons(uid).filter((c) => c.id !== comparison.id);
  const updated = [comparison, ...existing].slice(0, 25);
  writeJson(userKey(uid, 'product_comparisons'), updated);
  return updated;
}

export function deleteSavedComparison(
  comparisonId: string,
  userId?: string | null
): SavedProductComparison[] {
  const uid = userId || getSessionUserId() || 'guest';
  const updated = getSavedComparisons(uid).filter((c) => c.id !== comparisonId);
  writeJson(userKey(uid, 'product_comparisons'), updated);
  return updated;
}

export function getScannerCacheEntry<T>(cacheKey: string): T | null {
  const cache = readJson<Record<string, { value: T; cachedAt: number }>>(SCAN_CACHE_KEY, {});
  const entry = cache[cacheKey];
  if (!entry) return null;
  // Expire cached AI scan references after 24 hours
  if (Date.now() - entry.cachedAt > 24 * 60 * 60 * 1000) {
    return null;
  }
  return entry.value;
}

export function setScannerCacheEntry<T>(cacheKey: string, value: T): void {
  const cache = readJson<Record<string, { value: T; cachedAt: number }>>(SCAN_CACHE_KEY, {});
  const keys = Object.keys(cache);
  if (keys.length > 30) {
    delete cache[keys[0]];
  }
  cache[cacheKey] = { value, cachedAt: Date.now() };
  writeJson(SCAN_CACHE_KEY, cache);
}
