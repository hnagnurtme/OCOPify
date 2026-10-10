import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { getHealthPath } from '../src/index.js';

test('exposes the API health operation path', () => {
  assert.equal(getHealthPath(), '/healthz');
});

interface OpenApiOperation {
  security?: Array<Record<string, string[]>>;
  parameters?: Array<{ name: string; in?: string; required?: boolean }>;
  requestBody?: { required?: boolean; content?: Record<string, unknown> };
  responses?: Record<string, OpenApiResponse>;
}

interface OpenApiSchema {
  type?: string;
  required?: string[];
  properties?: Record<string, OpenApiSchema>;
  enum?: string[];
}

interface OpenApiResponse {
  content?: Record<string, { schema?: OpenApiSchema }>;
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

test('documents the login success envelope', async () => {
  const openApiPath = new URL('../openapi.json', import.meta.url);
  const document = JSON.parse(await readFile(openApiPath, 'utf8')) as OpenApiDocument;

  const loginResponse =
    document.paths['/api/v1/auth/login']?.post?.responses?.['200']?.content?.['application/json']
      ?.schema;

  assert.equal(loginResponse?.type, 'object');
  assert.deepEqual(loginResponse.required, ['data']);
  assert.equal(loginResponse.properties?.['data']?.properties?.['accessToken']?.type, 'string');
  assert.equal(
    loginResponse.properties?.['data']?.properties?.['user']?.properties?.['email']?.type,
    'string',
  );
});

test('documents recommendation interactions request body and responses', async () => {
  const openApiPath = new URL('../openapi.json', import.meta.url);
  const document = JSON.parse(await readFile(openApiPath, 'utf8')) as OpenApiDocument;

  const interactionsPost = document.paths['/api/v1/recommendations/interactions']?.post;
  assert.ok(interactionsPost?.requestBody, 'Interactions endpoint must document requestBody');
  assert.ok(
    interactionsPost?.responses?.['200'],
    'Interactions endpoint must document 200 response',
  );
  assert.ok(
    interactionsPost?.responses?.['401'],
    'Interactions endpoint must document 401 response',
  );
  assert.ok(
    interactionsPost?.responses?.['429'],
    'Interactions endpoint must document 429 response',
  );
});

test('documents recommendation products query parameters and responses', async () => {
  const openApiPath = new URL('../openapi.json', import.meta.url);
  const document = JSON.parse(await readFile(openApiPath, 'utf8')) as OpenApiDocument;

  const productsGet = document.paths['/api/v1/recommendations/products']?.get;
  const paramNames = (productsGet?.parameters ?? []).map((p) => p.name);
  assert.ok(paramNames.includes('page'), 'Must document page parameter');
  assert.ok(paramNames.includes('limit'), 'Must document limit parameter');
  assert.ok(paramNames.includes('recommendationId'), 'Must document recommendationId parameter');
  assert.ok(paramNames.includes('ocopStarRating'), 'Must document ocopStarRating parameter');
  assert.ok(productsGet?.responses?.['200'], 'Must document 200 response');
  assert.ok(productsGet?.responses?.['409'], 'Must document 409 Conflict response');
});
