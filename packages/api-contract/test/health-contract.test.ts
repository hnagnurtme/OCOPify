import assert from 'node:assert/strict';
import test from 'node:test';

import { getHealthPath } from '../src/index.js';

test('exposes the API health operation path', () => {
  assert.equal(getHealthPath(), '/healthz');
});
