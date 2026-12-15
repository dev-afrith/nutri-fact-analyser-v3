import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FOOD_LOG_LIMIT, sliceVisibleEntries } from './logUtils';

test('returns up to 3 entries when collapsed and indicates hidden count', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
  const res = sliceVisibleEntries(items, false);
  assert.equal(DEFAULT_FOOD_LOG_LIMIT, 3);
  assert.deepEqual(res.visibleEntries, ['a', 'b', 'c']);
  assert.equal(res.hasOverflow, true);
  assert.equal(res.hiddenCount, 4);
});

test('returns all entries when expanded', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];
  const res = sliceVisibleEntries(items, true);
  assert.deepEqual(res.visibleEntries, items);
  assert.equal(res.hasOverflow, true);
  assert.equal(res.hiddenCount, 2);
});

test('reports no overflow when entries count is 3 or fewer', () => {
  const items = ['a', 'b', 'c'];
  const res = sliceVisibleEntries(items, false);
  assert.deepEqual(res.visibleEntries, ['a', 'b', 'c']);
  assert.equal(res.hasOverflow, false);
  assert.equal(res.hiddenCount, 0);
});
