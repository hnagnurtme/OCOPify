import { timingSafeEqual } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';

import { OAuthProviderError } from '@/core/errors/index.js';

const GOOGLE_AUTHORIZATION_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_JWKS_URI = new URL('https://www.googleapis.com/oauth2/v3/certs');
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const TOKEN_EXCHANGE_TIMEOUT_MS = 5_000;

const tokenResponseSchema = z.object({
  id_token: z.string().min(1),
});

const tokenErrorResponseSchema = z.object({
  error: z.string().optional(),
  error_description: z.string().optional(),
});

const googleIdTokenClaimsSchema = z.object({
  sub: z.string().min(1),
  email: z.string().email(),
  email_verified: z.boolean().optional().default(false),
  name: z.string().trim().min(1).optional(),
  given_name: z.string().trim().min(1).optional(),
  picture: z.string().url().optional(),
  nonce: z.string().min(1).optional(),
});

export interface GoogleAuthorizationUrlParams {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  nonce: string;
}

export interface GoogleTokenExchangeParams {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  codeVerifier: string;
}

export interface GoogleVerifyIdTokenParams {
  idToken: string;
  clientId: string;
  expectedNonce: string;
}

export interface GoogleIdentityProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  avatarUrl: string | null;
}

function constantTimeEquals(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Outbound adapter for Google OAuth2 / OIDC.
 *
 * Lives in `integrations/` so `modules/auth` never performs raw outbound HTTP
 * (docs/rules/02-backend-nestjs.md A1, 07-security.md G3).
 */
@Injectable()
export class GoogleOAuthClient {
  private readonly jwks = createRemoteJWKSet(GOOGLE_JWKS_URI);

  buildAuthorizationUrl(params: GoogleAuthorizationUrlParams): string {
    const url = new URL(GOOGLE_AUTHORIZATION_ENDPOINT);
    url.searchParams.set('client_id', params.clientId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', params.state);
    url.searchParams.set('nonce', params.nonce);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
  }

  async exchangeCodeForIdToken(params: GoogleTokenExchangeParams): Promise<string> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    });

    let response: Response;
    try {
      response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
        signal: AbortSignal.timeout(TOKEN_EXCHANGE_TIMEOUT_MS),
      });
    } catch {
      throw new OAuthProviderError('Failed to reach Google token endpoint');
    }

    if (!response.ok) {
      const errBody: unknown = await response.json().catch(() => null);
      const parsedErr = tokenErrorResponseSchema.safeParse(errBody);
      const reason = parsedErr.success
        ? [parsedErr.data.error, parsedErr.data.error_description].filter(Boolean).join(': ')
        : undefined;
      throw new OAuthProviderError(
        reason
          ? `Google rejected the authorization code (${reason})`
          : `Google rejected the authorization code (HTTP ${String(response.status)})`,
      );
    }

    const raw: unknown = await response.json().catch(() => null);
    const parsed = tokenResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new OAuthProviderError('Google token response did not contain an id_token');
    }

    return parsed.data.id_token;
  }

  async verifyIdToken(params: GoogleVerifyIdTokenParams): Promise<GoogleIdentityProfile> {
    let payload: unknown;
    try {
      const verified = await jwtVerify(params.idToken, this.jwks, {
        issuer: GOOGLE_ISSUERS,
        audience: params.clientId,
        algorithms: ['RS256'],
        clockTolerance: 30,
      });
      payload = verified.payload;
    } catch {
      throw new OAuthProviderError('Google ID token signature or claims are invalid');
    }

    const parsed = googleIdTokenClaimsSchema.safeParse(payload);
    if (!parsed.success) {
      throw new OAuthProviderError('Google ID token is missing required identity claims');
    }

    const claims = parsed.data;
    if (claims.nonce === undefined || !constantTimeEquals(claims.nonce, params.expectedNonce)) {
      throw new OAuthProviderError('Google ID token nonce mismatch');
    }

    const normalizedEmail = claims.email.toLowerCase().trim();
    const fallbackName = normalizedEmail.split('@')[0] ?? 'OCOPify User';
    const fullName = claims.name ?? claims.given_name ?? fallbackName;

    return {
      sub: claims.sub,
      email: normalizedEmail,
      emailVerified: claims.email_verified,
      fullName: fullName.slice(0, 100),
      avatarUrl: claims.picture ?? null,
    };
  }
}
