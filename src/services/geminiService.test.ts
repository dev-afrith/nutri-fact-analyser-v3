import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHeaders,
  fetchWithRotationRetry,
  parseJsonResponseSafe,
  resetClientRotationHintForTests,
} from './geminiService';

test('parseJsonResponseSafe parses valid JSON cleanly', async () => {
  const res = new Response(JSON.stringify({ ok: true, items: [{ name: 'Idli' }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const parsed = await parseJsonResponseSafe<{ ok: boolean; items: Array<{ name: string }> }>(
    res,
    'Scan failed'
  );
  assert.equal(parsed.ok, true);
  assert.equal(parsed.items[0].name, 'Idli');
});

test('parseJsonResponseSafe converts HTML 504/413/502 error pages into clear errors instead of Unexpected token <', async () => {
  const html504 = new Response('<html> <head><title>504 Gateway Timeout</title></head><body>Timeout</body></html>', {
    status: 504,
    headers: { 'Content-Type': 'text/html' },
  });
  await assert.rejects(
    () => parseJsonResponseSafe(html504, 'Failed to analyze food image'),
    (err: Error) => {
      assert.match(err.message, /timed out/i);
      assert.doesNotMatch(err.message, /Unexpected token/i);
      return true;
    }
  );

  const html413 = new Response('<html><head><title>413 Request Entity Too Large</title></head></html>', {
    status: 413,
    headers: { 'Content-Type': 'text/html' },
  });
  await assert.rejects(
    () => parseJsonResponseSafe(html413, 'Failed to analyze food image'),
    (err: Error) => {
      assert.match(err.message, /too large/i);
      return true;
    }
  );
});

test('fetchWithRotationRetry rotates hints and recovers automatically from 429/503 responses', async () => {
  resetClientRotationHintForTests();
  const seenHints: string[] = [];
  let callCount = 0;

  const mockFetch: typeof fetch = async (_input, init) => {
    callCount += 1;
    const headers = init?.headers as Record<string, string>;
    seenHints.push(headers['x-gemini-rotation-hint']);

    if (callCount === 1) {
      return new Response(JSON.stringify({ error: 'rate limited' }), { status: 429 });
    }
    if (callCount === 2) {
      return new Response(JSON.stringify({ error: 'high demand' }), { status: 503 });
    }
    return new Response(JSON.stringify({ reply: 'All good!' }), { status: 200 });
  };

  const res = await fetchWithRotationRetry(
    '/api/gemini/chat',
    (rotationHint) => ({
      method: 'POST',
      headers: buildHeaders(rotationHint),
      body: JSON.stringify({ messages: [{ role: 'user', text: 'hi' }] }),
    }),
    {
      maxRetries: 2,
      retryDelaysMs: [1, 1],
      fetchImpl: mockFetch,
    }
  );

  assert.equal(res.status, 200);
  assert.equal(callCount, 3);
  assert.deepEqual(seenHints, ['0', '1', '2']);
});

test('fetchWithRotationRetry does not retry non-recoverable 400/403 client errors', async () => {
  resetClientRotationHintForTests();
  let callCount = 0;

  const mockFetch: typeof fetch = async () => {
    callCount += 1;
    return new Response(JSON.stringify({ error: 'Invalid image payload' }), { status: 400 });
  };

  const res = await fetchWithRotationRetry(
    '/api/gemini/scan',
    (rotationHint) => ({
      method: 'POST',
      headers: buildHeaders(rotationHint),
      body: JSON.stringify({}),
    }),
    {
      maxRetries: 2,
      retryDelaysMs: [1, 1],
      fetchImpl: mockFetch,
    }
  );

  assert.equal(res.status, 400);
  assert.equal(callCount, 1);
});
