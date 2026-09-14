import assert from 'node:assert/strict';
import test from 'node:test';

import { createHealthStatus } from '../src/index.js';

test('creates a healthy status payload', () => {
  assert.deepEqual(createHealthStatus('api'), {
    service: 'api',
    status: 'ok',
  });
});
