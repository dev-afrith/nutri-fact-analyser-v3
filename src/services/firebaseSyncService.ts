import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  ChatMessage,
  LoggedFoodEntry,
  UserAccount,
  UserProfile,
} from '../types/nutrition';

function sanitizeStringList(items: string[] | undefined, maxCount: number): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((s) => String(s || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, maxCount);
}

function isInAppWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|Instagram|Line\/|MicroMessenger|Twitter|Snapchat|; wv\)/i.test(ua);
}

function canUseRedirectFallback(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self === window.top;
  } catch {
    return false;
  }
}

function unauthorizedDomainMessage(): string {
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  return host
    ? `This domain (${host}) is not authorized for Google Sign-In in Firebase Authentication. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
    : 'This domain is not authorized for Google Sign-In in Firebase Authentication.';
}

export async function consumeGoogleRedirectResult(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    return result?.user ?? null;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/unauthorized-domain') {
      throw new Error(unauthorizedDomainMessage());
    }
    if (code === 'auth/web-storage-unsupported') {
      throw new Error('Browser storage is disabled. Please enable cookies/storage or open in Chrome/Safari.');
    }
    return null;
  }
}

export async function signInWithGooglePopup(): Promise<User | null> {
  try {
    const credential = await signInWithPopup(auth, googleProvider);
    return credential.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') &&
      canUseRedirectFallback()
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google sign-in was cancelled before completing.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error(
        'Popup was blocked on your mobile browser. Allow popups or open this page directly in Safari/Chrome and try again.'
      );
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(unauthorizedDomainMessage());
    }
    if (code === 'auth/web-storage-unsupported') {
      throw new Error('Third-party cookies or storage are blocked in private browsing. Enable cookies/storage and retry.');
    }
    if (isInAppWebView()) {
      throw new Error('Google Sign-In is restricted inside in-app browsers. Tap the menu and open in Safari or Chrome.');
    }
    throw new Error(
      err instanceof Error ? err.message : 'Unable to sign in with Google right now.'
    );
  }
}

export async function signOutFirebaseAuth(): Promise<void> {
  if (auth.currentUser) {
    await firebaseSignOut(auth);
  }
}

export interface HydratedCloudUser {
  account: UserAccount;
  profile: UserProfile | null;
  logs: LoggedFoodEntry[];
  waterLogs: Record<string, number>;
  chatHistory: ChatMessage[];
}

const inFlightUserLoads = new Map<string, Promise<HydratedCloudUser>>();

export async function loadOrCreateCloudUser(firebaseUser: User): Promise<HydratedCloudUser> {
  const existingPromise = inFlightUserLoads.get(firebaseUser.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<HydratedCloudUser> => {
    const uid = firebaseUser.uid;
    const email = (firebaseUser.email || `${uid}@users.local`).trim().slice(0, 160);
    const displayName = (firebaseUser.displayName || email.split('@')[0] || 'NutriFact User')
      .trim()
      .slice(0, 80);

    const userDocPath = `users/${uid}`;
    const userRef = doc(db, 'users', uid);

    let profile: UserProfile | null = null;
    let profileCompleted = false;

    let snap;
    try {
      snap = await getDoc(userRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, userDocPath);
    }

    if (!snap.exists()) {
      try {
        await setDoc(userRef, {
          uid,
          email,
          name: displayName,
          foodPreferences: [],
          allergies: [],
          profileCompleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, userDocPath);
      }
    } else {
      const data = snap.data();
      profileCompleted = Boolean(data.profileCompleted);
      if (profileCompleted && typeof data.age === 'number') {
        profile = {
          name: String(data.name || displayName),
          age: Number(data.age),
          gender: data.gender || 'other',
          heightCm: Number(data.heightCm || 170),
          weightKg: Number(data.weightKg || 70),
          activityLevel: data.activityLevel || 'moderately_active',
          fitnessGoal: data.fitnessGoal || 'General Fitness',
          dietaryPreference: data.dietaryPreference || 'Vegetarian',
          foodPreferences: Array.isArray(data.foodPreferences) ? data.foodPreferences.map(String) : [],
          allergies: Array.isArray(data.allergies) ? data.allergies.map(String) : [],
        };
      }
    }

    let logs: LoggedFoodEntry[] = [];
    const foodLogsPath = `users/${uid}/foodLogs`;
    try {
      const q = query(
        collection(db, 'users', uid, 'foodLogs'),
        where('uid', '==', uid),
        limit(250)
      );
      const logsSnap = await getDocs(q);
      logs = logsSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            date: String(data.date),
            mealType: data.mealType,
            foodId: String(data.foodId),
            foodName: String(data.foodName),
            grams: Number(data.grams),
            servingLabel: String(data.servingLabel),
            source: data.source,
            calories: Number(data.calories),
            proteinG: Number(data.proteinG),
            carbsG: Number(data.carbsG),
            fatG: Number(data.fatG),
            fiberG: Number(data.fiberG),
            ironMg: data.ironMg ?? null,
            calciumMg: data.calciumMg ?? null,
            vitaminB12Mcg: data.vitaminB12Mcg ?? null,
            vitaminDMcg: data.vitaminDMcg ?? null,
            potassiumMg: data.potassiumMg ?? null,
            vitaminCMg: data.vitaminCMg ?? null,
            allergenStatus: data.allergenStatus,
            loggedAt: String(data.loggedAt),
          } as LoggedFoodEntry;
        })
        .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, foodLogsPath);
    }

    const waterLogs: Record<string, number> = {};
    const waterLogsPath = `users/${uid}/waterLogs`;
    try {
      const q = query(
        collection(db, 'users', uid, 'waterLogs'),
        where('uid', '==', uid),
        limit(90)
      );
      const waterSnap = await getDocs(q);
      for (const d of waterSnap.docs) {
        const data = d.data();
        if (typeof data.date === 'string' && typeof data.ml === 'number') {
          waterLogs[data.date] = data.ml;
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, waterLogsPath);
    }

    let chatHistory: ChatMessage[] = [];
    const chatPath = `users/${uid}/chatMessages`;
    try {
      const q = query(
        collection(db, 'users', uid, 'chatMessages'),
        where('uid', '==', uid),
        limit(100)
      );
      const chatSnap = await getDocs(q);
      chatHistory = chatSnap.docs
        .map((d): ChatMessage => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            role: data.role === 'assistant' ? 'assistant' : 'user',
            text: String(data.text || ''),
            timestamp: String(data.timestamp || ''),
          };
        })
        .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, chatPath);
    }

    const account: UserAccount = {
      id: uid,
      email,
      passwordHash: 'google_oauth',
      createdAt: new Date().toISOString(),
      profileCompleted,
      authProvider: 'google',
      displayName,
    };

    return {
      account,
      profile,
      logs,
      waterLogs,
      chatHistory,
    };
  })();

  inFlightUserLoads.set(firebaseUser.uid, run);
  try {
    return await run;
  } finally {
    inFlightUserLoads.delete(firebaseUser.uid);
  }
}

export async function saveCloudUserProfile(
  uid: string,
  email: string,
  profile: UserProfile
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  const payloadFields = {
    email: email.trim().slice(0, 160),
    name: profile.name.trim().slice(0, 80) || 'NutriFact User',
    age: Math.min(110, Math.max(13, Math.round(profile.age))),
    gender: profile.gender,
    heightCm: Math.min(260, Math.max(80, profile.heightCm)),
    weightKg: Math.min(350, Math.max(25, profile.weightKg)),
    activityLevel: profile.activityLevel,
    fitnessGoal: profile.fitnessGoal,
    dietaryPreference: profile.dietaryPreference,
    foodPreferences: sanitizeStringList(profile.foodPreferences, 25),
    allergies: sanitizeStringList(profile.allergies, 30),
    profileCompleted: true,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      await updateDoc(userRef, payloadFields);
    } else {
      await setDoc(userRef, {
        uid,
        ...payloadFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function saveCloudFoodLog(uid: string, entry: LoggedFoodEntry): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const safeId = entry.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/foodLogs/${safeId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'foodLogs', safeId), {
      uid,
      id: safeId,
      date: entry.date,
      mealType: entry.mealType,
      foodId: entry.foodId.slice(0, 128),
      foodName: entry.foodName.slice(0, 160),
      grams: entry.grams,
      servingLabel: entry.servingLabel.slice(0, 64),
      source: entry.source,
      calories: entry.calories,
      proteinG: entry.proteinG,
      carbsG: entry.carbsG,
      fatG: entry.fatG,
      fiberG: entry.fiberG,
      ironMg: entry.ironMg,
      calciumMg: entry.calciumMg,
      vitaminB12Mcg: entry.vitaminB12Mcg,
      vitaminDMcg: entry.vitaminDMcg,
      potassiumMg: entry.potassiumMg,
      vitaminCMg: entry.vitaminCMg,
      allergenStatus: entry.allergenStatus,
      loggedAt: entry.loggedAt.slice(0, 64),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteCloudFoodLog(uid: string, entryId: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const safeId = entryId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/foodLogs/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'foodLogs', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveCloudWaterLog(
  uid: string,
  dateKey: string,
  ml: number
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `users/${uid}/waterLogs/${dateKey}`;
  const ref = doc(db, 'users', uid, 'waterLogs', dateKey);
  const boundedMl = Math.max(0, Math.min(20000, Math.round(ml)));
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ml: boundedMl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        date: dateKey,
        ml: boundedMl,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncCloudChatMessages(
  uid: string,
  prevMessages: ChatMessage[],
  nextMessages: ChatMessage[]
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;

  if (nextMessages.length === 0 && prevMessages.length > 0) {
    const path = `users/${uid}/chatMessages`;
    try {
      const batch = writeBatch(db);
      for (const msg of prevMessages) {
        const safeId = msg.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
        batch.delete(doc(db, 'users', uid, 'chatMessages', safeId));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
    return;
  }

  const prevIds = new Set(prevMessages.map((m) => m.id));
  const added = nextMessages.filter((m) => !prevIds.has(m.id));
  if (added.length === 0) return;

  const path = `users/${uid}/chatMessages`;
  try {
    const batch = writeBatch(db);
    for (const msg of added) {
      const safeId = msg.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      batch.set(doc(db, 'users', uid, 'chatMessages', safeId), {
        uid,
        id: safeId,
        role: msg.role,
        text: msg.text.slice(0, 6000),
        timestamp: msg.timestamp.slice(0, 64),
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
