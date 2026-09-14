// The tracer MUST be imported before anything else: auto-instrumentation
// patches `http`, `pg` and `ioredis` at require time, and a wrong import order
// produces empty traces with no error to tell you why.
import '@/core/telemetry/tracer';

import { RequestMethod, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';

import { JSON_BODY_LIMIT, TRACE_ID_HEADER } from '@/common/index.js';
import { getEnv } from '@/config/index.js';

import { AppModule } from './app.module.js';
import { GlobalExceptionFilter } from './core/filters/global-exception.filter.js';
import { TransformInterceptor } from './core/interceptors/transform.interceptor.js';
import { ZodValidationPipe } from './core/pipes/zod-validation.pipe.js';

// Already parsed (and, on bad input, already exited) by the tracer import
// above; this just reads the memoised result.
const env = getEnv();

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  app.useLogger(app.get(Logger));

  app.use(helmet());
  app.use(cookieParser());
  // An oversized body is rejected before it is parsed, not after
  // (docs/rules/07-security.md C5).
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: JSON_BODY_LIMIT }));

  app.enableCors({
    origin: env.CORS_ORIGINS,
    // Required for the httpOnly refresh cookie to travel at all.
    credentials: true,
    exposedHeaders: [
      TRACE_ID_HEADER,
      'RateLimit-Limit',
      'RateLimit-Remaining',
      'RateLimit-Reset',
      'Retry-After',
    ],
  });

  // Health probes are unprefixed and unversioned on purpose: an orchestrator
  // pointed at `/api/v1/healthz` is one version bump away from probing a route
  // that no longer exists.
  app.setGlobalPrefix(env.API_PREFIX, {
    exclude: [
      { path: 'healthz', method: RequestMethod.GET },
      { path: 'readyz', method: RequestMethod.GET },
    ],
  });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(app.get(GlobalExceptionFilter));
  app.useGlobalInterceptors(app.get(TransformInterceptor));

  // Lets Nest drain the pg pool, quit Redis and flush spans on SIGTERM.
  app.enableShutdownHooks();

  await app.listen(env.PORT);
}

void bootstrap();
