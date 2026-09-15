import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { getHealthPath } from '../src/index.js';

test('exposes the API health operation path', () => {
  assert.equal(getHealthPath(), '/healthz');
});

interface OpenApiOperation {
  security?: Array<Record<string, string[]>>;
  responses?: Record<string, unknown>;
}

interface OpenApiDocument {
  paths: Record<string, { get?: OpenApiOperation; post?: OpenApiOperation }>;
}

test('declares bearer authentication for protected auth operations', async () => {
  const openApiPath = new URL('../openapi.json', import.meta.url);
  const document = JSON.parse(await readFile(openApiPath, 'utf8')) as OpenApiDocument;
  const bearerSecurity = [{ 'access-token': [] }];

  assert.deepEqual(document.paths['/api/v1/auth/me']?.get?.security, bearerSecurity);
  assert.deepEqual(document.paths['/api/v1/auth/logout-all']?.post?.security, bearerSecurity);
});

test('documents CSRF rejections from the login endpoint', async () => {
  const openApiPath = new URL('../openapi.json', import.meta.url);
  const document = JSON.parse(await readFile(openApiPath, 'utf8')) as OpenApiDocument;

  assert.ok(document.paths['/api/v1/auth/login']?.post?.responses?.['403']);
});
