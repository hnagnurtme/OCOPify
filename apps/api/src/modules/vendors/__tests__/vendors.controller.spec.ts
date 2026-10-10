import type { Server } from 'node:http';

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ZodValidationPipe } from 'nestjs-zod';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { VendorsController } from '@/modules/vendors/vendors.controller.js';
import { VendorsService } from '@/modules/vendors/vendors.service.js';

/**
 * Query DTOs transform `'true'` into a boolean, so validating the same query
 * twice fails the second pass with "received boolean": the controller must rely
 * on the global pipe alone and declare no pipe of its own. That global pipe
 * resolves the DTO from `design:paramtypes`, so this test also proves the test
 * runtime emits decorator metadata — without it the assertion below would see
 * raw query strings instead of a parsed DTO.
 */
describe('VendorsController query validation', () => {
  let app: INestApplication;
  const getPublicVendors = vi.fn().mockResolvedValue({
    data: [],
    meta: { page: 1, limit: 3, total: 0, totalPages: 0 },
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [VendorsController],
      providers: [{ provide: VendorsService, useValue: { getPublicVendors } }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ZodValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('parses a boolean-like query string exactly once', async () => {
    await request(app.getHttpServer() as Server)
      .get('/vendors?isFeatured=true&limit=3')
      .expect(200);

    expect(getPublicVendors).toHaveBeenCalledWith({
      page: 1,
      limit: 3,
      isFeatured: true,
    });
  });
});
