import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClsService } from 'nestjs-cls';

import type { UserContext } from '@repo/shared-types';

import { IS_PUBLIC_KEY, type AuthContext } from '@/common/index.js';
import { AccessTokenService, type AccessTokenPayload } from '@/core/auth/access-token.service.js';
import { AuthorizationContextService } from '@/core/auth/authorization-context.service.js';
import { parseAuthorizationHeader } from '@/core/auth/parse-authorization-header.js';
import { CLS_KEYS, type AccessContext, type AppClsStore } from '@/core/database/request-context.js';
import { UnauthenticatedError } from '@/core/errors/index.js';

interface RequestLike {
  headers: { authorization?: string | undefined };
  user?: AuthContext;
  /** Epoch milliseconds; read by `@AccessTokenExpiry()`. */
  accessTokenExpiresAt?: number;
}

/**
 * Derives the RLS access mode from the caller's role.
 *
 * This is the one place the two authorization systems meet: CASL decides which
 * actions a role may attempt, and this decides how much of the table Postgres
 * will show them in the first place.
 */
export function accessContextFor(
  payload: AccessTokenPayload,
  userContext?: UserContext,
): AccessContext {
  if (payload.role === 'PLATFORM_ADMIN') {
    // The desk goes into the audit reason so a read can be traced to the desk
    // that made it; RLS itself stays `admin` for every desk (DR-0043, Q44).
    const desk = userContext?.platformDesk;
    return {
      accessMode: 'admin',
      reason:
        desk === undefined
          ? `platform-admin:${payload.sub}`
          : `platform-admin:${desk}:${payload.sub}`,
    };
  }

  if (userContext?.activeVendorId) {
    return { accessMode: 'vendor', vendorId: userContext.activeVendorId };
  }

  return { accessMode: 'customer', userId: payload.sub };
}

/**
 * Registered globally, so a route is protected unless it says otherwise with
 * `@Public()`. The fail-safe direction matters: forgetting the decorator locks
 * an endpoint down rather than opening it up
 * (docs/rules/07-security.md B5).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(AccessTokenService) private readonly accessTokens: AccessTokenService,
    @Inject(AuthorizationContextService)
    private readonly authorizationContext: AuthorizationContextService,
    @Inject(ClsService) private readonly cls: ClsService<AppClsStore>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<RequestLike>();
    const parsed = parseAuthorizationHeader(request.headers.authorization);
    const token = parsed.status === 'bearer' ? parsed.token : undefined;
    const payload = token === undefined ? undefined : await this.accessTokens.verify(token);

    if (payload !== undefined) {
      const userContext = await this.authorizationContext.resolveUserContext(
        payload.sub,
        payload.role,
        payload.vendorId,
      );
      bindIdentity(request, payload, userContext);
      if (payload.exp !== undefined) request.accessTokenExpiresAt = payload.exp * 1000;
      this.rememberIdentity(payload, userContext);
      return true;
    }

    if (isPublic) {
      // An anonymous (or badly-authenticated) caller on a public route is not
      // an error — they simply see the storefront's published data.
      this.cls.set(CLS_KEYS.accessContext, { accessMode: 'public' });
      return true;
    }

    throw new UnauthenticatedError(
      parsed.status === 'absent'
        ? 'Missing bearer token'
        : parsed.status === 'malformed'
          ? parsed.error
          : 'Access token is invalid or expired',
    );
  }

  private rememberIdentity(payload: AccessTokenPayload, userContext: UserContext): void {
    this.cls.set(CLS_KEYS.userId, payload.sub);
    this.cls.set(CLS_KEYS.vendorId, userContext.activeVendorId);
    this.cls.set(CLS_KEYS.accessContext, accessContextFor(payload, userContext));
    this.cls.set(CLS_KEYS.authContext, { ...toAuthContext(payload), ...userContext });
  }
}

function toAuthContext(payload: AccessTokenPayload): AuthContext {
  return {
    id: payload.sub,
    email: payload.email,
    role: payload.role,
    jti: payload.jti,
  };
}

/** Written through a local alias so the parameter itself is never reassigned. */
function bindIdentity(
  request: RequestLike,
  payload: AccessTokenPayload,
  userContext: UserContext,
): void {
  const target = request;
  target.user = { ...toAuthContext(payload), ...userContext };
  // Prefer the DB-resolved active vendor over the raw token claim; token vendorId
  // is only a hint and must not be trusted for RLS/CASL without membership check.
  if (userContext.activeVendorId) target.user.vendorId = userContext.activeVendorId;
}
