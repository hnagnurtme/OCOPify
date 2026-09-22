import assert from 'node:assert/strict';
import test from 'node:test';

import { hostFromHostUri, resolveApiUrl } from '../src/config/resolution.js';

test('extracts a bare host from hostUri with port', () => {
  assert.equal(hostFromHostUri('192.168.1.35:8081'), '192.168.1.35');
});

test('extracts host from a full hostUri URL', () => {
  assert.equal(hostFromHostUri('https://tunnel.example.dev:8081'), 'tunnel.example.dev');
});

test('keeps the configured URL in non-development environments', () => {
  assert.equal(resolveApiUrl('https://api.ocopify.app', 'production'), 'https://api.ocopify.app');
});

test('replaces localhost with the dev-machine host in development', () => {
  assert.equal(
    resolveApiUrl('http://localhost:3000', 'development', '192.168.1.35:8081'),
    'http://192.168.1.35:3000',
  );
});

test('keeps localhost when hostUri is local', () => {
  assert.equal(
    resolveApiUrl('http://localhost:3000', 'development', '127.0.0.1:8081'),
    'http://localhost:3000',
  );
});

test('keeps the configured URL when hostUri is absent', () => {
  assert.equal(
    resolveApiUrl('http://localhost:3000', 'development', undefined),
    'http://localhost:3000',
  );
});
