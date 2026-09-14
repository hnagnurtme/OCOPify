import { HttpException, HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import type { ProblemDetails } from '@repo/shared-types';

import { InvalidCredentialsError, ResourceNotFoundError } from '@/core/errors/index.js';
import { GlobalExceptionFilter } from '@/core/filters/global-exception.filter.js';
import { ZodValidationError } from '@/core/pipes/zod-validation.pipe.js';

function makeHost(): { host: ArgumentsHost; sent: () => ProblemDetails; status: () => number } {
  let body: ProblemDetails | undefined;
  let statusCode = 0;

  const response = {
    setHeader: vi.fn(),
    status: (code: number) => {
      statusCode = code;
      return response;
    },
    type: () => response,
    send: (payload: ProblemDetails) => {
      body = payload;
      return response;
    },
  };

  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ originalUrl: '/api/v1/things' }),
      getResponse: () => response,
    }),
  } as unknown as ArgumentsHost;

  return {
    host,
    sent: () => body!,
    status: () => statusCode,
  };
}

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;

  beforeEach(() => {
    const logger = { setContext: vi.fn(), error: vi.fn(), warn: vi.fn() };
    filter = new GlobalExceptionFilter(logger as never);
  });

  it('renders a domain error with its own code and status', () => {
    const { host, sent, status } = makeHost();

    filter.catch(new ResourceNotFoundError('Vendor', 'v-1'), host);

    expect(status()).toBe(HttpStatus.NOT_FOUND);
    expect(sent()).toMatchObject({
      code: 'RESOURCE_NOT_FOUND',
      title: 'Resource Not Found',
      type: 'https://api.boilerplate.com/errors/RESOURCE_NOT_FOUND',
      instance: '/api/v1/things',
    });
  });

  it('turns a validation failure into 422 with invalidParams', () => {
    const { host, sent, status } = makeHost();

    filter.catch(new ZodValidationError([{ name: 'email', reason: 'Invalid email' }]), host);

    expect(status()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
    expect(sent().invalidParams).toEqual([{ name: 'email', reason: 'Invalid email' }]);
  });

  it('handles a raw ZodError that escaped the pipe', () => {
    const { host, status } = makeHost();
    const error = z.object({ age: z.number() }).safeParse({ age: 'x' });

    filter.catch(error.success ? new Error('unreachable') : error.error, host);

    expect(status()).toBe(HttpStatus.UNPROCESSABLE_ENTITY);
  });

  it('maps a unique violation to 409 without exposing the constraint', () => {
    const { host, sent, status } = makeHost();

    filter.catch({ code: '23505', detail: 'Key (email)=(a@b.c) already exists.' }, host);

    expect(status()).toBe(HttpStatus.CONFLICT);
    expect(sent().code).toBe('RESOURCE_CONFLICT');
    expect(JSON.stringify(sent())).not.toContain('a@b.c');
  });

  it('never leaks the message of an unexpected error', () => {
    const { host, sent, status } = makeHost();

    filter.catch(new Error('relation "users" does not exist at /srv/app/db.ts:42'), host);

    expect(status()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(sent().detail).toBe('An unexpected error occurred');
    expect(JSON.stringify(sent())).not.toContain('users');
  });

  it('never leaks the message of a 5xx HttpException either', () => {
    const { host, sent } = makeHost();

    filter.catch(new HttpException('upstream said: secret', 502), host);

    expect(sent().detail).toBe('An unexpected error occurred');
  });

  it('keeps the message of a 4xx HttpException, which is meant for the caller', () => {
    const { host, sent } = makeHost();

    filter.catch(new HttpException('Too many requests', 429), host);

    expect(sent()).toMatchObject({ code: 'RATE_LIMIT_EXCEEDED', detail: 'Too many requests' });
  });

  it('gives the same answer for a bad email as for a bad password', () => {
    const { host, sent } = makeHost();

    filter.catch(new InvalidCredentialsError(), host);

    // Two different causes, one indistinguishable response: anything else lets
    // a caller enumerate which addresses are registered.
    expect(sent().detail).toBe('Invalid email or password');
  });
});
