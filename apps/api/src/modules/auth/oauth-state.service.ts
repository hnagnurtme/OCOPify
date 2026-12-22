import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';

import { OAuthExchangeInvalidError, OAuthStateInvalidError } from '@/core/errors/index.js';
import { RedisService } from '@/core/redis/index.js';

const STATE_KEY_PREFIX = 'auth:oauth:state:';
const EXCHANGE_KEY_PREFIX = 'auth:oauth:exchange:';

export const OAUTH_STATE_TTL_SECONDS = 600;
export const OAUTH_STATE_TTL_MS = OAUTH_STATE_TTL_SECONDS * 1_000;
const OAUTH_EXCHANGE_TTL_SECONDS = 60;
const MAX_REDIRECT_LENGTH = 256;

const storedStateSchema = z.object({
  codeVerifier: z.string().min(32),
  nonce: z.string().min(16),
  redirectTo: z.string().nullable(),
  // States written before the field existed have no key; treat them as web flows.
  appRedirectUri: z.string().nullable().default(null),
});

const storedExchangeSchema = z.object({
  userId: z.string().uuid(),
  redirectTo: z.string().nullable(),
});

export interface CreatedOAuthState {
  state: string;
  stateHash: string;
  codeChallenge: string;
  nonce: string;
}

export interface ConsumedOAuthState {
  codeVerifier: string;
  nonce: string;
  redirectTo: string | null;
  appRedirectUri: string | null;
}

export interface ConsumedExchangeCode {
  userId: string;
  redirectTo: string | null;
}

/**
 * Only a safe relative path inside the SPA may survive OAuth redirects.
 * Rejects protocol-relative URLs (`//evil.test`), backslashes, and control chars.
 */
export function sanitizeRedirectPath(raw: string | undefined): string | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_REDIRECT_LENGTH) return null;
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.includes('\\') || hasControlChar(trimmed)) return null;
  return trimmed;
}

export function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * Ephemeral Redis storage for OAuth2 PKCE state and one-time exchange codes.
 *
 * Keys are always SHA-256 digests so raw tokens never appear in Redis dumps, and
 * consumption uses atomic `GETDEL` so concurrent callbacks cannot replay a code.
 */
@Injectable()
export class OAuthStateService {
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  /**
   * `appRedirectUri` must already be checked against the allowlist by the caller:
   * this service stores it verbatim.
   */
  async createState(redirectTo?: string, appRedirectUri?: string): Promise<CreatedOAuthState> {
    const state = randomBytes(32).toString('base64url');
    const codeVerifier = randomBytes(32).toString('base64url');
    const nonce = randomBytes(24).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const stateHash = sha256Hex(state);

    const payload = JSON.stringify({
      codeVerifier,
      nonce,
      redirectTo: sanitizeRedirectPath(redirectTo),
      appRedirectUri: appRedirectUri ?? null,
    });

    await this.redis.setWithTtl(
      `${STATE_KEY_PREFIX}${stateHash}`,
      payload,
      OAUTH_STATE_TTL_SECONDS,
    );

    return { state, stateHash, codeChallenge, nonce };
  }

  async consumeState(
    state: string | undefined,
    cookieStateHash: string | undefined,
  ): Promise<ConsumedOAuthState> {
    if (state === undefined || cookieStateHash === undefined) {
      throw new OAuthStateInvalidError();
    }

    const expectedHash = sha256Hex(state);
    if (!constantTimeEquals(expectedHash, cookieStateHash)) {
      throw new OAuthStateInvalidError('OAuth2 state cookie mismatch');
    }

    const raw = await this.redis.getAndDelete(`${STATE_KEY_PREFIX}${expectedHash}`);
    if (raw === null) {
      throw new OAuthStateInvalidError();
    }

    const parsed = storedStateSchema.safeParse(safeJsonParse(raw));
    if (!parsed.success) {
      throw new OAuthStateInvalidError();
    }

    return parsed.data;
  }

  async createExchangeCode(params: { userId: string; redirectTo: string | null }): Promise<string> {
    const code = randomBytes(32).toString('base64url');
    const codeHash = sha256Hex(code);

    await this.redis.setWithTtl(
      `${EXCHANGE_KEY_PREFIX}${codeHash}`,
      JSON.stringify(params),
      OAUTH_EXCHANGE_TTL_SECONDS,
    );

    return code;
  }

  async consumeExchangeCode(code: string): Promise<ConsumedExchangeCode> {
    const codeHash = sha256Hex(code);
    const raw = await this.redis.getAndDelete(`${EXCHANGE_KEY_PREFIX}${codeHash}`);
    if (raw === null) {
      throw new OAuthExchangeInvalidError();
    }

    const parsed = storedExchangeSchema.safeParse(safeJsonParse(raw));
    if (!parsed.success) {
      throw new OAuthExchangeInvalidError();
    }

    return parsed.data;
  }
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}
