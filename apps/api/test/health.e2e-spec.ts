import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';

import { AppModule } from '../src/app.module.js';

describe('health endpoints', () => {
  let app: INestApplication;

  afterEach(async () => {
    await app?.close();
  });

  it('returns a liveness payload', async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();

    const response = await request(app.getHttpServer()).get('/healthz').expect(200);

    expect(response.body).toEqual({ data: { service: 'api', status: 'ok' } });
  });

  it('returns a readiness payload', async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();

    const response = await request(app.getHttpServer()).get('/readyz').expect(200);

    expect(response.body).toEqual({ data: { service: 'api', status: 'ok' } });
  });
});
