import { timingSafeEqual } from 'node:crypto';

import { Inject, Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import { CSRF_HEADER } from '@/common/index.js';
import { AppConfig } from '@/config/index.js';
import { CsrfValidationFailedError } from '@/core/errors/index.js';

/** Methods that cannot change state, so there is nothing to forge. */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  // timingSafeEqual throws on a length mismatch, and the lengths themselves are
  // not a secret, so compare them first.
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Double-submit CSRF check for cookie-authenticated requests.
 *
 * The refresh cookie is `SameSite=Lax` rather than `Strict`, because `Strict`
 * drops the cookie when the browser returns from a payment or OAuth redirect
 * and logs the user out mid-checkout. `Lax` buys that back at the cost of
 * needing this check — the two are a package, and shipping one without the
 * other is the security hole (docs/03-auth-flow-va-casl-abac.md 1.4).
 *
 * A bearer-token request carries no cookies, so it cannot be forged this way
 * and is left alone.
 */
@Injectable()
export class CsrfMiddleware implements NestMiddleware {
  constructor(@Inject(AppConfig) private readonly config: AppConfig) {}

  use(request: Request, _response: Response, next: NextFunction): void {
    if (SAFE_METHODS.has(request.method)) {
      next();
      return;
    }

    // Belt and braces: an attacker's page cannot set a matching Origin.
    // Every origin CORS already accepts is allowed here too, so a second web
    // build (preview, mobile shell) is not rejected by a single-origin check.
    const origin = request.get('origin');
    if (origin !== undefined && !this.allowedOrigins().has(origin)) {
      throw new CsrfValidationFailedError();
    }

    const csrfCookieName = this.config.cookie.csrfName;
    const visitorCookieName = this.config.cookie.browsingSessionName;
    const cookies = request.cookies as Record<string, string | undefined> | undefined;
    const cookieToken = cookies?.[csrfCookieName];
    const hasVisitorSession = cookies?.[visitorCookieName] !== undefined;
    const hasRefreshSession = cookies?.['refresh_token'] !== undefined;

    const hasCookieCredentials =
      cookieToken !== undefined || hasVisitorSession || hasRefreshSession;

    // Requests with no cookie-based credentials carry no ambient cookie to forge.
    if (!hasCookieCredentials) {
      next();
      return;
    }

    const headerToken = request.get(CSRF_HEADER);
    if (
      cookieToken === undefined ||
      headerToken === undefined ||
      !constantTimeEquals(cookieToken, headerToken)
    ) {
      throw new CsrfValidationFailedError();
    }

    next();
  }

  private allowedOrigins(): Set<string> {
    return new Set([this.config.webOrigin, ...this.config.corsOrigins]);
  }
}
