import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { CURATED_FOODS } from './data/curatedFoods';
import { AppShell } from './components/AppShell';
import { HulyDotsLoader } from './components/motion/AnimatedPrimitives';
import { useToast } from './components/ui/ToastProvider';
import { WeeklyReportModal } from './components/ui/WeeklyReportModal';
import { auth } from './firebase';
import {
  consumeGoogleRedirectResult,
  deleteCloudFoodLog,
  loadOrCreateCloudUser,
  saveCloudFoodLog,
  saveCloudUserProfile,
  saveCloudWaterLog,
  signOutFirebaseAuth,
  syncCloudChatMessages,
} from './services/firebaseSyncService';
import {
  analyzeNutrientGaps,
  calculateNutritionTargets,
  evaluateFoodAllergens,
  generatePersonalizedRecommendations,
  round1,
  summarizeDailyEntries,
} from './services/nutritionEngine';
import {
  appendFoodLog,
  buildLoggedEntry,
  deleteFoodLog,
  getActiveAccount,
  getCachedUsdaFoods,
  getChatHistory,
  getFoodLogs,
  getPastIsoDates,
  getTodayIsoDate,
  getUserProfile,
  getWaterLogs,
  loadDemoProfileAccount,
  saveChatHistory,
  saveFoodLogs,
  saveUserProfile,
  saveWaterLogs,
  setSessionUserId,
  updateWaterForDate,
  upsertExternalAccount,
} from './services/storageService';
import {
  AppView,
  ChatMessage,
  DailyTotals,
  FoodItem,
  LoggedFoodEntry,
  MealType,
  UserAccount,
  UserProfile,
} from './types/nutrition';
import { AuthViews } from './views/AuthViews';
import { DashboardView } from './views/DashboardView';
import { LandingView } from './views/LandingView';

const viewLoaders = {
  allergy: () => import('./views/AllergyView').then((m) => ({ default: m.AllergyView })),
  calculator: () => import('./views/CalculatorView').then((m) => ({ default: m.CalculatorView })),
  chatbot: () => import('./views/ChatbotView').then((m) => ({ default: m.ChatbotView })),
  deficiency: () => import('./views/DeficiencyView').then((m) => ({ default: m.DeficiencyView })),
  history: () => import('./views/HistoryView').then((m) => ({ default: m.HistoryView })),
  profileSetup: () =>
    import('./views/ProfileSetupWizard').then((m) => ({ default: m.ProfileSetupWizard })),
  recommendations: () =>
    import('./views/RecommendationsView').then((m) => ({ default: m.RecommendationsView })),
  scanner: () => import('./views/ScannerView').then((m) => ({ default: m.ScannerView })),
  settings: () => import('./views/SettingsView').then((m) => ({ default: m.SettingsView })),
  replacements: () =>
    import('./views/SmartReplacementView').then((m) => ({ default: m.SmartReplacementView })),
};

const AllergyView = lazy(viewLoaders.allergy);
const CalculatorView = lazy(viewLoaders.calculator);
const ChatbotView = lazy(viewLoaders.chatbot);
const DeficiencyView = lazy(viewLoaders.deficiency);
const HistoryView = lazy(viewLoaders.history);
const ProfileSetupWizard = lazy(viewLoaders.profileSetup);
const RecommendationsView = lazy(viewLoaders.recommendations);
const ScannerView = lazy(viewLoaders.scanner);
const SettingsView = lazy(viewLoaders.settings);
const SmartReplacementView = lazy(viewLoaders.replacements);

export default function App() {
  const { toast } = useToast();
  const initialAccount = getActiveAccount();
  const initialProfile = initialAccount ? getUserProfile(initialAccount.id) : null;

  const [account, setAccount] = useState<UserAccount | null>(initialAccount);
  const [profile, setProfile] = useState<UserProfile | null>(initialProfile);
  const [activeView, setActiveView] = useState<AppView>(() => {
    if (!initialAccount) return 'landing';
    if (!initialProfile) return 'profile-setup';
    return 'dashboard';
  });

  const [logs, setLogs] = useState<LoggedFoodEntry[]>(() =>
    initialAccount ? getFoodLogs(initialAccount.id) : []
  );
  const [waterLogs, setWaterLogs] = useState<Record<string, number>>(() =>
    initialAccount ? getWaterLogs(initialAccount.id) : {}
  );
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    initialAccount ? getChatHistory(initialAccount.id) : []
  );
  const [replacementTarget, setReplacementTarget] = useState<{
    food: FoodItem;
    grams: number;
  } | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  const todayDate = getTodayIsoDate();

  // Warm up lazy route chunks in the background so tab switches never show a loader
  useEffect(() => {
    const prefetchAll = () => {
      void Promise.allSettled(Object.values(viewLoaders).map((load) => load()));
    };
    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(prefetchAll, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(prefetchAll, 400);
    return () => window.clearTimeout(timer);
  }, []);

  const foodPool = useMemo(() => {
    const cached = getCachedUsdaFoods();
    const map = new Map<string, FoodItem>();
    for (const f of [...CURATED_FOODS, ...cached]) {
      if (!map.has(f.id)) map.set(f.id, f);
    }
    return Array.from(map.values());
  }, [logs.length]);

  const targets = useMemo(
    () => (profile ? calculateNutritionTargets(profile) : null),
    [profile]
  );

  const todayEntries = useMemo(
    () => logs.filter((l) => l.date === todayDate),
    [logs, todayDate]
  );

  const todayTotals = useMemo(
    () => summarizeDailyEntries(todayEntries, waterLogs[todayDate] || 0),
    [todayEntries, waterLogs, todayDate]
  );

  const weeklyAverageTotals: DailyTotals = useMemo(() => {
    const last7 = getPastIsoDates(7);
    const activeDays = last7.filter((d) => logs.some((l) => l.date === d));
    const divisor = Math.max(1, activeDays.length);
    const relevantLogs = logs.filter((l) => last7.includes(l.date));
    const sum = summarizeDailyEntries(relevantLogs, 0);
    const avgWater =
      last7.reduce((acc, d) => acc + (waterLogs[d] || 0), 0) / divisor;

    return {
      calories: Math.round(sum.calories / divisor),
      proteinG: round1(sum.proteinG / divisor),
      carbsG: round1(sum.carbsG / divisor),
      fatG: round1(sum.fatG / divisor),
      fiberG: round1(sum.fiberG / divisor),
      ironMg: round1(sum.ironMg / divisor),
      calciumMg: round1(sum.calciumMg / divisor),
      vitaminB12Mcg: round1(sum.vitaminB12Mcg / divisor),
      vitaminDMcg: round1(sum.vitaminDMcg / divisor),
      potassiumMg: round1(sum.potassiumMg / divisor),
      vitaminCMg: round1(sum.vitaminCMg / divisor),
      waterMl: Math.round(avgWater),
      entryCount: relevantLogs.length,
    };
  }, [logs, waterLogs]);

  const dailyGaps = useMemo(
    () =>
      profile && targets
        ? analyzeNutrientGaps(todayTotals, targets, profile, foodPool)
        : [],
    [todayTotals, targets, profile, foodPool]
  );

  const weeklyAvgGaps = useMemo(
    () =>
      profile && targets
        ? analyzeNutrientGaps(weeklyAverageTotals, targets, profile, foodPool)
        : [],
    [weeklyAverageTotals, targets, profile, foodPool]
  );

  const recommendations = useMemo(
    () =>
      profile && targets
        ? generatePersonalizedRecommendations(profile, targets, todayTotals, foodPool)
        : [],
    [profile, targets, todayTotals, foodPool]
  );

  const isCloudAccount = account?.authProvider === 'google';
  const hydratedCloudUidRef = useRef<string | null>(null);
  const welcomeShownForUidRef = useRef<string | null>(null);

  const hydrateFromFirebaseUser = useCallback(
    async (firebaseUser: User, showWelcomeToast: boolean) => {
      if (hydratedCloudUidRef.current === firebaseUser.uid && (!showWelcomeToast || welcomeShownForUidRef.current === firebaseUser.uid)) {
        return;
      }
      hydratedCloudUidRef.current = firebaseUser.uid;
      try {
        const cloud = await loadOrCreateCloudUser(firebaseUser);
        upsertExternalAccount(cloud.account);
        if (cloud.profile) {
          saveUserProfile(cloud.account.id, cloud.profile);
        }
        saveFoodLogs(cloud.account.id, cloud.logs);
        saveWaterLogs(cloud.account.id, cloud.waterLogs);
        saveChatHistory(cloud.account.id, cloud.chatHistory);

        setAccount(cloud.account);
        setProfile(cloud.profile);
        setLogs(cloud.logs);
        setWaterLogs(cloud.waterLogs);
        setChatMessages(cloud.chatHistory);

        const needsSetup = !cloud.profile;
        setActiveView(needsSetup ? 'profile-setup' : 'dashboard');

        if (showWelcomeToast && welcomeShownForUidRef.current !== firebaseUser.uid) {
          welcomeShownForUidRef.current = firebaseUser.uid;
          toast({
            title: needsSetup ? 'Signed in with Google' : 'Welcome back',
            description: needsSetup
              ? `Signed in as ${cloud.account.email}. Complete your profile to set daily targets.`
              : `Synced nutrition profile & logs for ${cloud.account.email}.`,
            variant: 'success',
          });
        }
      } catch (err) {
        hydratedCloudUidRef.current = null;
        if (showWelcomeToast) {
          toast({
            title: 'Cloud sync failed',
            description: err instanceof Error ? err.message : 'Unable to load Google profile data.',
            variant: 'error',
          });
        }
      }
    },
    [toast]
  );

  useEffect(() => {
    void consumeGoogleRedirectResult()
      .then((redirectUser) => {
        if (redirectUser) {
          void hydrateFromFirebaseUser(redirectUser, true);
        }
      })
      .catch((err) => {
        toast({
          title: 'Google sign-in failed',
          description: err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
          variant: 'error',
        });
      });

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const currentLocal = getActiveAccount();
        if (!currentLocal || currentLocal.id === firebaseUser.uid || currentLocal.authProvider === 'google') {
          void hydrateFromFirebaseUser(firebaseUser, false);
        }
      } else {
        hydratedCloudUidRef.current = null;
        welcomeShownForUidRef.current = null;
      }
    });
    return unsubscribe;
  }, [hydrateFromFirebaseUser, toast]);

  const handleGoogleAuthSuccess = async (firebaseUser: User | null) => {
    if (!firebaseUser) return;
    await hydrateFromFirebaseUser(firebaseUser, true);
  };

  const syncUserSessionData = (acc: UserAccount) => {
    setAccount(acc);
    const loadedProfile = getUserProfile(acc.id);
    setProfile(loadedProfile);
    setLogs(getFoodLogs(acc.id));
    setWaterLogs(getWaterLogs(acc.id));
    setChatMessages(getChatHistory(acc.id));
  };

  const handleAuthSuccess = (needsProfileSetup: boolean) => {
    const acc = getActiveAccount();
    if (!acc) return;
    syncUserSessionData(acc);
    setActiveView(needsProfileSetup || !getUserProfile(acc.id) ? 'profile-setup' : 'dashboard');
    toast({
      title: needsProfileSetup ? 'Account created' : 'Signed in successfully',
      description: needsProfileSetup
        ? 'Complete your 4-step profile to calibrate daily nutrition targets.'
        : 'Welcome back to your nutrition workspace.',
      variant: 'success',
    });
  };

  const handleLoadDemo = () => {
    hydratedCloudUidRef.current = null;
    welcomeShownForUidRef.current = null;
    void signOutFirebaseAuth();
    const demo = loadDemoProfileAccount();
    setAccount(demo.account);
    setProfile(demo.profile);
    setLogs(demo.logs);
    setWaterLogs(demo.waterLogs);
    setChatMessages(demo.chatHistory);
    setActiveView('dashboard');
    toast({
      title: 'Demo profile loaded',
      description: 'Exploring Aarav Sharma (Vegetarian · Muscle Gain) with 7 days of history.',
      variant: 'success',
    });
  };

  const handleCompleteProfile = (newProfile: UserProfile) => {
    if (!account) return;
    saveUserProfile(account.id, newProfile);
    setProfile(newProfile);
    setActiveView('dashboard');
    if (isCloudAccount) {
      void saveCloudUserProfile(account.id, account.email, newProfile);
    }
    toast({
      title: 'Nutrition profile saved',
      description: 'Your BMR, TDEE, and 8-nutrient RDA targets are now active.',
      variant: 'success',
    });
  };

  const handleUpdateAllergies = (allergies: string[]) => {
    if (!account || !profile) return;
    const updated: UserProfile = { ...profile, allergies };
    saveUserProfile(account.id, updated);
    setProfile(updated);
    if (isCloudAccount) {
      void saveCloudUserProfile(account.id, account.email, updated);
    }
  };

  const handleSaveProfile = (updated: UserProfile) => {
    if (!account) return;
    saveUserProfile(account.id, updated);
    setProfile(updated);
    if (isCloudAccount) {
      void saveCloudUserProfile(account.id, account.email, updated);
    }
  };

  const handleLogFood = (
    food: FoodItem,
    grams: number,
    servingLabel: string,
    mealType: MealType,
    allergenStatus: 'safe' | 'warning' | 'unverified'
  ) => {
    if (!account) return;
    const entry = buildLoggedEntry(food, grams, servingLabel, mealType, todayDate, allergenStatus);
    const updated = appendFoodLog(account.id, entry);
    setLogs(updated);
    if (isCloudAccount) {
      void saveCloudFoodLog(account.id, entry);
    }
  };

  const handleQuickLogFromPalette = (food: FoodItem) => {
    if (!profile) return;
    const serving = food.servings[0] || { label: '100g', grams: 100 };
    const evalRes = evaluateFoodAllergens(food, profile.allergies);
    handleLogFood(food, serving.grams, serving.label, 'Snack', evalRes.status);
  };

  const handleDeleteEntry = (entryId: string) => {
    if (!account) return;
    setLogs(deleteFoodLog(account.id, entryId));
    if (isCloudAccount) {
      void deleteCloudFoodLog(account.id, entryId);
    }
  };

  const handleDuplicateToToday = (entry: LoggedFoodEntry) => {
    if (!account) return;
    const copy: LoggedFoodEntry = {
      ...entry,
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      date: todayDate,
      loggedAt: new Date().toISOString(),
    };
    setLogs(appendFoodLog(account.id, copy));
    if (isCloudAccount) {
      void saveCloudFoodLog(account.id, copy);
    }
  };

  const handleAdjustWater = (deltaMl: number) => {
    if (!account) return;
    const nextWater = updateWaterForDate(account.id, todayDate, deltaMl);
    setWaterLogs(nextWater);
    if (isCloudAccount) {
      void saveCloudWaterLog(account.id, todayDate, nextWater[todayDate] || 0);
    }
  };

  const handleUpdateChat = (next: ChatMessage[]) => {
    if (!account) return;
    const prev = chatMessages;
    setChatMessages(next);
    saveChatHistory(account.id, next);
    if (isCloudAccount) {
      void syncCloudChatMessages(account.id, prev, next);
    }
  };

  const handleInspectReplacement = (food: FoodItem, grams: number) => {
    setReplacementTarget({ food, grams });
    setActiveView('replacements');
  };

  const handleSignOut = () => {
    hydratedCloudUidRef.current = null;
    void signOutFirebaseAuth();
    setSessionUserId(null);
    setAccount(null);
    setProfile(null);
    setLogs([]);
    setWaterLogs({});
    setChatMessages([]);
    setActiveView('landing');
    toast({ title: 'Signed out', variant: 'info' });
  };

  // Unauthenticated & Onboarding Views (Views 1–4)
  if (activeView === 'landing') {
    return <LandingView onNavigate={setActiveView} onLoadDemo={handleLoadDemo} />;
  }

  if (activeView === 'login' || activeView === 'register') {
    return (
      <AuthViews
        mode={activeView}
        onNavigate={setActiveView}
        onAuthSuccess={handleAuthSuccess}
        onGoogleAuthSuccess={handleGoogleAuthSuccess}
        onLoadDemo={handleLoadDemo}
      />
    );
  }

  if (!account) {
    return <LandingView onNavigate={setActiveView} onLoadDemo={handleLoadDemo} />;
  }

  if (activeView === 'profile-setup' || !profile || !targets) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><HulyDotsLoader /></div>}>
        <ProfileSetupWizard
          initialProfile={profile}
          onComplete={handleCompleteProfile}
          onLoadDemo={handleLoadDemo}
        />
      </Suspense>
    );
  }

  const remainingCalories = Math.max(0, targets.calories - todayTotals.calories);

  // Authenticated Workspace Views (Views 5–14)
  return (
    <AppShell
      activeView={activeView}
      onNavigate={setActiveView}
      profile={profile}
      consumedCalories={todayTotals.calories}
      targetCalories={targets.calories}
      remainingCalories={remainingCalories}
      foodPool={foodPool}
      onQuickLogFood={handleQuickLogFromPalette}
      onOpenWeeklyReport={() => setReportModalOpen(true)}
      onSignOut={handleSignOut}
    >
      <Suspense
        fallback={
          <div className="py-20 flex items-center justify-center">
            <HulyDotsLoader />
          </div>
        }
      >
      {activeView === 'dashboard' && (
        <DashboardView
          profile={profile}
          targets={targets}
          todayDate={todayDate}
          todayEntries={todayEntries}
          allLogs={logs}
          todayTotals={todayTotals}
          nutrientGaps={dailyGaps}
          recommendations={recommendations}
          onAdjustWater={handleAdjustWater}
          onDeleteEntry={handleDeleteEntry}
          onLogFood={handleLogFood}
          onNavigate={setActiveView}
          onOpenWeeklyReport={() => setReportModalOpen(true)}
        />
      )}

      {activeView === 'scanner' && (
        <ScannerView
          profile={profile}
          targets={targets}
          todayTotals={todayTotals}
          foodPool={foodPool}
          onLogFood={handleLogFood}
          onInspectReplacement={handleInspectReplacement}
        />
      )}

      {activeView === 'calculator' && (
        <CalculatorView
          profile={profile}
          targets={targets}
          todayTotals={todayTotals}
          foodPool={foodPool}
          onLogFood={handleLogFood}
          onInspectReplacement={handleInspectReplacement}
          onNavigate={setActiveView}
        />
      )}

      {activeView === 'recommendations' && (
        <RecommendationsView
          profile={profile}
          targets={targets}
          todayTotals={todayTotals}
          recommendations={recommendations}
          onLogFood={handleLogFood}
        />
      )}

      {activeView === 'allergies' && (
        <AllergyView profile={profile} onUpdateAllergies={handleUpdateAllergies} />
      )}

      {activeView === 'deficiencies' && (
        <DeficiencyView
          profile={profile}
          dailyGaps={dailyGaps}
          weeklyAvgGaps={weeklyAvgGaps}
          onLogFood={handleLogFood}
          onOpenWeeklyReport={() => setReportModalOpen(true)}
        />
      )}

      {activeView === 'replacements' && (
        <SmartReplacementView
          profile={profile}
          targets={targets}
          todayTotals={todayTotals}
          foodPool={foodPool}
          initialFood={replacementTarget}
          onLogFood={handleLogFood}
        />
      )}

      {activeView === 'chatbot' && (
        <ChatbotView
          profile={profile}
          targets={targets}
          todayTotals={todayTotals}
          nutrientGaps={dailyGaps}
          messages={chatMessages}
          onUpdateMessages={handleUpdateChat}
        />
      )}

      {activeView === 'history' && (
        <HistoryView
          todayDate={todayDate}
          allLogs={logs}
          waterLogs={waterLogs}
          targets={targets}
          onDeleteEntry={handleDeleteEntry}
          onDuplicateToToday={handleDuplicateToToday}
          onOpenWeeklyReport={() => setReportModalOpen(true)}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          email={account.email}
          profile={profile}
          allLogs={logs}
          onSaveProfile={handleSaveProfile}
          onLoadDemo={handleLoadDemo}
          onOpenWeeklyReport={() => setReportModalOpen(true)}
          onSignOut={handleSignOut}
        />
      )}
      </Suspense>

      <WeeklyReportModal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        email={account.email}
        profile={profile}
        targets={targets}
        allLogs={logs}
        waterLogs={waterLogs}
        foodPool={foodPool}
      />
    </AppShell>
  );
}
