import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveHealthState } from '../src/features/status/health.js';

test('maps a healthy response to a healthy state', () => {
  assert.deepEqual(resolveHealthState({ service: 'api', status: 'ok' }), { kind: 'healthy' });
});

test('maps a failed request to an unavailable state', () => {
  assert.deepEqual(resolveHealthState(undefined), { kind: 'unavailable' });
});
