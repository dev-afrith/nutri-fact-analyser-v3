import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateTargetDimensions } from './imageCompressor.js';

test('calculateTargetDimensions preserves size when smaller than maxDimension', () => {
  const result = calculateTargetDimensions(600, 400, 768);
  assert.equal(result.width, 600);
  assert.equal(result.height, 400);
  assert.equal(result.scaled, false);
});

test('calculateTargetDimensions scales 4K camera landscape to max 768px width preserving aspect ratio', () => {
  const result = calculateTargetDimensions(4032, 3024, 768);
  assert.equal(result.width, 768);
  assert.equal(result.height, 576); // 3024 * (768/4032) = 576
  assert.equal(result.scaled, true);
});

test('calculateTargetDimensions scales portrait smartphone photo to max 768px height', () => {
  const result = calculateTargetDimensions(1080, 1920, 768);
  assert.equal(result.height, 768);
  assert.equal(result.width, 432); // 1080 * (768/1920) = 432
  assert.equal(result.scaled, true);
});
