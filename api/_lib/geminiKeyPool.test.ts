import test from 'node:test';
import assert from 'node:assert/strict';
import { collectGeminiKeys, GeminiKeyPool } from './geminiKeyPool.ts';

test('collectGeminiKeys gathers and deduplicates primary, secondary, numbered, list, and header keys', () => {
  const keys = collectGeminiKeys(
    {
      GEMINI_API_KEY: 'AIzaSyPrimaryKey001',
      GEMINI_API_KEY_SECONDARY: 'AIzaSySecondaryKey002',
      GEMINI_BACKUP_API_KEY: 'AIzaSyBackupKey003',
      GEMINI_API_KEY_1: 'AIzaSyPrimaryKey001',
      GEMINI_API_KEY_2: 'AIzaSyNumberedKey004',
      GEMINI_API_KEYS: 'AIzaSyListKey005, AIzaSySecondaryKey002; MY_GEMINI_API_KEY, short',
    },
    ['AIzaSyHeaderKey006, AIzaSyPrimaryKey001']
  );

  assert.deepEqual(keys, [
    'AIzaSyHeaderKey006',
    'AIzaSyPrimaryKey001',
    'AIzaSySecondaryKey002',
    'AIzaSyBackupKey003',
    'AIzaSyNumberedKey004',
    'AIzaSyListKey005',
  ]);
});

test('GeminiKeyPool rotates evenly across all configured keys and respects rest windows', () => {
  const pool = new GeminiKeyPool({
    restWindowMs: 1500,
    baseCooldownMs: 12000,
    maxCooldownMs: 60000,
  });
  const keys = ['AIzaKeyOne_11111', 'AIzaKeyTwo_22222', 'AIzaKeyThree_3333'];

  const usedOrder: string[] = [];
  let now = 10_000;

  for (let call = 0; call < 6; call++) {
    const plan = pool.buildAttemptPlan(keys, 'gemini-3.5-flash-lite', 'gemini-4-hydrogen', call, now, 4);
    const chosen = plan[0];
    usedOrder.push(chosen.key);
    pool.markAttemptStarted(chosen.key, chosen.keyIndex, keys.length, now);
    pool.markAttemptSucceeded(chosen.key, now);
    now += 200; // Rapid burst inside 1500ms restWindowMs
  }

  assert.deepEqual(usedOrder, [
    'AIzaKeyOne_11111',
    'AIzaKeyTwo_22222',
    'AIzaKeyThree_3333',
    'AIzaKeyOne_11111',
    'AIzaKeyTwo_22222',
    'AIzaKeyThree_3333',
  ]);

  // All 3 keys were recently used within 1500ms, so all 3 are resting right after burst
  const burstStats = pool.getStats(keys, now);
  assert.equal(burstStats.configuredKeysCount, 3);
  assert.equal(burstStats.restingKeysCount, 3);
  assert.equal(burstStats.activeKeysCount, 0);

  // After 1600ms, all keys have rested and become active again
  const restedStats = pool.getStats(keys, now + 1600);
  assert.equal(restedStats.activeKeysCount, 3);
  assert.equal(restedStats.restingKeysCount, 0);
});

test('GeminiKeyPool defers rate-limited keys in error cooldown and mixes fallback model into plan', () => {
  const pool = new GeminiKeyPool({
    restWindowMs: 1500,
    baseCooldownMs: 10000,
    maxCooldownMs: 40000,
  });
  const keys = ['AIzaKeyOne_11111', 'AIzaKeyTwo_22222', 'AIzaKeyThree_3333'];
  const now = 50_000;

  // Key 1 hits a rate limit
  pool.markAttemptStarted(keys[0], 0, keys.length, now);
  pool.markAttemptFailed(keys[0], true, now);

  const plan = pool.buildAttemptPlan(
    keys,
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
    0,
    now + 200,
    4
  );

  // Healthy rested keys come first, and fallback model is also scheduled within 4 attempts
  assert.equal(plan.length, 4);
  assert.notEqual(plan[0].key, keys[0]);
  assert.ok(plan.some((attempt) => attempt.model === 'gemini-4-hydrogen'));

  // Key 1 should be marked resting due to failure cooldown even 3s later
  const stats = pool.getStats(keys, now + 3000);
  assert.equal(stats.restingKeysCount, 1);
  assert.equal(stats.activeKeysCount, 2);

  // Once cooldown expires and Key 1 succeeds, failure streak resets cleanly
  pool.markAttemptSucceeded(keys[0], now + 12_000);
  const recoveredStats = pool.getStats(keys, now + 14_000);
  assert.equal(recoveredStats.activeKeysCount, 3);
});

test('Fresh cold-start GeminiKeyPool honors client rotationHint across serverless invocations', () => {
  const keys = ['AIzaKeyOne_11111', 'AIzaKeyTwo_22222', 'AIzaKeyThree_3333'];
  const pickedFromColdStart = [0, 1, 2].map((hint) => {
    const coldPool = new GeminiKeyPool();
    return coldPool.buildAttemptPlan(keys, 'gemini-3.5-flash-lite', 'gemini-4-hydrogen', hint, 1000, 3)[0].key;
  });

  assert.deepEqual(pickedFromColdStart, keys);
});
