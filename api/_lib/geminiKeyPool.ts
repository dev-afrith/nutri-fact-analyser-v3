export interface KeyHealthState {
  lastUsedAt: number;
  cooldownUntil: number;
  consecutiveFailures: number;
  totalUses: number;
}

export interface KeyAttempt {
  model: string;
  key: string;
  keyIndex: number;
}

export interface KeyPoolStats {
  configuredKeysCount: number;
  activeKeysCount: number;
  restingKeysCount: number;
}

export function collectGeminiKeys(
  env: Record<string, string | undefined>,
  headerKeys: Array<string | undefined> = []
): string[] {
  const keys: string[] = [];
  const pushKey = (val?: string | null) => {
    if (!val || typeof val !== 'string') return;
    const trimmed = val.trim();
    if (trimmed.length > 10 && trimmed !== 'MY_GEMINI_API_KEY') {
      keys.push(trimmed);
    }
  };

  for (const h of headerKeys) {
    if (!h) continue;
    for (const part of h.split(/[,\n;]+/)) {
      pushKey(part);
    }
  }

  pushKey(env.GEMINI_API_KEY);
  pushKey(env.GEMINI_API_KEY_SECONDARY);
  pushKey(env.GEMINI_BACKUP_API_KEY);

  for (let i = 1; i <= 5; i++) {
    pushKey(env[`GEMINI_API_KEY_${i}`]);
  }

  if (env.GEMINI_API_KEYS) {
    for (const part of env.GEMINI_API_KEYS.split(/[,\n;]+/)) {
      pushKey(part);
    }
  }

  return Array.from(new Set(keys));
}

export class GeminiKeyPool {
  private readonly stateByKey = new Map<string, KeyHealthState>();
  private readonly restWindowMs: number;
  private readonly baseCooldownMs: number;
  private readonly maxCooldownMs: number;
  private rotationCursor = 0;

  constructor(options?: {
    restWindowMs?: number;
    baseCooldownMs?: number;
    maxCooldownMs?: number;
  }) {
    this.restWindowMs = options?.restWindowMs ?? 1500;
    this.baseCooldownMs = options?.baseCooldownMs ?? 12000;
    this.maxCooldownMs = options?.maxCooldownMs ?? 60000;
  }

  private getState(key: string): KeyHealthState {
    let existing = this.stateByKey.get(key);
    if (!existing) {
      existing = {
        lastUsedAt: 0,
        cooldownUntil: 0,
        consecutiveFailures: 0,
        totalUses: 0,
      };
      this.stateByKey.set(key, existing);
    }
    return existing;
  }

  /**
   * Orders keys so every key gets used evenly in round-robin/LRU fashion
   * and receives a rest window between calls, while keys in error cooldown
   * are deferred until rested.
   */
  public orderKeys(
    keys: string[],
    rotationHint = 0,
    now = Date.now()
  ): Array<{ key: string; keyIndex: number }> {
    if (keys.length === 0) return [];

    const hasLocalHistory = this.stateByKey.size > 0;
    const effectiveHint =
      !hasLocalHistory && Number.isFinite(rotationHint) ? Math.trunc(rotationHint) : 0;
    const startOffset = Math.abs(this.rotationCursor + effectiveHint) % keys.length;

    const annotated = keys.map((key, idx) => {
      const rotatedRank = (idx - startOffset + keys.length) % keys.length;
      const state = this.getState(key);
      const isInFailureCooldown = state.cooldownUntil > now;
      const isRecentlyUsed = !isInFailureCooldown && state.lastUsedAt > 0 && now - state.lastUsedAt < this.restWindowMs;
      const tier = isInFailureCooldown ? 2 : isRecentlyUsed ? 1 : 0;

      return {
        key,
        keyIndex: idx,
        rotatedRank,
        tier,
        state,
      };
    });

    annotated.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.tier === 2) {
        if (a.state.cooldownUntil !== b.state.cooldownUntil) {
          return a.state.cooldownUntil - b.state.cooldownUntil;
        }
      }
      if (a.state.lastUsedAt !== b.state.lastUsedAt) {
        return a.state.lastUsedAt - b.state.lastUsedAt;
      }
      return a.rotatedRank - b.rotatedRank;
    });

    return annotated.map(({ key, keyIndex }) => ({ key, keyIndex }));
  }

  /**
   * Builds a bounded failover plan mixing rotated API keys and fallback model
   * so neither per-key rate limits nor single-model demand spikes stall requests.
   */
  public buildAttemptPlan(
    keys: string[],
    primaryModel: string,
    fallbackModel: string,
    rotationHint = 0,
    now = Date.now(),
    maxAttempts = 4
  ): KeyAttempt[] {
    const orderedKeys = this.orderKeys(keys, rotationHint, now);
    if (orderedKeys.length === 0) return [];

    const attempts: KeyAttempt[] = [];
    const seen = new Set<string>();
    const addAttempt = (model: string, entry: { key: string; keyIndex: number }) => {
      const sig = `${model}::${entry.key}`;
      if (seen.has(sig) || attempts.length >= maxAttempts) return;
      seen.add(sig);
      attempts.push({ model, key: entry.key, keyIndex: entry.keyIndex });
    };

    const hasFallbackModel = Boolean(fallbackModel && fallbackModel !== primaryModel);

    // 1. Primary model with the freshest / most rested key
    addAttempt(primaryModel, orderedKeys[0]);

    // 2. Primary model with a second rested key (if available) to bypass per-key rate limits fast
    if (orderedKeys.length >= 2) {
      addAttempt(primaryModel, orderedKeys[1]);
    }

    // 3. Fallback model with the next rotated key (or key[0] if single key) to survive model-wide 503 spikes
    if (hasFallbackModel) {
      addAttempt(fallbackModel, orderedKeys[2] ?? orderedKeys[0]);
    }

    // 4. Fill remaining attempt budget across additional keys / fallback model
    for (let i = 2; i < orderedKeys.length && attempts.length < maxAttempts; i++) {
      addAttempt(primaryModel, orderedKeys[i]);
    }
    if (hasFallbackModel) {
      for (let i = 1; i < orderedKeys.length && attempts.length < maxAttempts; i++) {
        addAttempt(fallbackModel, orderedKeys[i]);
      }
    }

    return attempts;
  }

  public markAttemptStarted(key: string, keyIndex: number, totalKeys: number, now = Date.now()): void {
    const state = this.getState(key);
    state.lastUsedAt = now;
    state.totalUses += 1;
    if (totalKeys > 0) {
      this.rotationCursor = (keyIndex + 1) % totalKeys;
    }
  }

  public markAttemptSucceeded(key: string, now = Date.now()): void {
    const state = this.getState(key);
    state.lastUsedAt = now;
    state.consecutiveFailures = 0;
    state.cooldownUntil = 0;
  }

  public markAttemptFailed(key: string, recoverable: boolean, now = Date.now()): void {
    const state = this.getState(key);
    state.lastUsedAt = now;
    if (!recoverable) return;

    state.consecutiveFailures += 1;
    const backoff = Math.min(
      this.maxCooldownMs,
      this.baseCooldownMs * Math.pow(2, state.consecutiveFailures - 1)
    );
    state.cooldownUntil = now + backoff;
  }

  public getStats(keys: string[], now = Date.now()): KeyPoolStats {
    let restingKeysCount = 0;
    for (const key of keys) {
      const state = this.stateByKey.get(key);
      if (state && (state.cooldownUntil > now || (state.lastUsedAt > 0 && now - state.lastUsedAt < this.restWindowMs))) {
        restingKeysCount += 1;
      }
    }
    return {
      configuredKeysCount: keys.length,
      activeKeysCount: Math.max(0, keys.length - restingKeysCount),
      restingKeysCount,
    };
  }
}
