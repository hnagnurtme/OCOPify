import { createParamDecorator, type ExecutionContext } from '@nestjs/common';

import { OAUTH_STATE_COOKIE_NAME } from './auth-cookie.factory.js';

interface RequestWithCookies {
  cookies?: Record<string, string | undefined>;
}

/**
 * Reads the short-lived httpOnly OAuth state-binding cookie without injecting `@Req()`.
 */
export const OAuthStateCookie = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | undefined =>
    context.switchToHttp().getRequest<RequestWithCookies>().cookies?.[OAUTH_STATE_COOKIE_NAME],
);
