import { Inject, Injectable } from '@nestjs/common';

import type { AuthContext, ClientInfo } from '@/common/index.js';
import { UnauthenticatedError } from '@/core/errors/index.js';

import { AuthCookieFactory } from './auth-cookie.factory.js';
import { AuthResult, type AuthBody, type PublicUser } from './auth.types.js';
import type { LoginDto } from './dto/index.js';
import { SessionService, type IssuedSession } from './session.service.js';
import { UserDirectory } from './user-directory.service.js';

/**
 * Orchestrates the auth endpoints. Deliberately thin: every decision of
 * substance lives in `UserDirectory` (who you are), `SessionService` (what your
 * login is worth) or `AuthCookieFactory` (how the browser is told).
 */
@Injectable()
export class AuthService {
  constructor(
    @Inject(UserDirectory) private readonly users: UserDirectory,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AuthCookieFactory) private readonly cookies: AuthCookieFactory,
  ) {}

  async login(dto: LoginDto, client: ClientInfo): Promise<AuthResult<AuthBody>> {
    const user = await this.users.authenticate(dto);
    const issued = await this.sessions.issue({ user, client });

    return this.deliver(user, issued, client);
  }

  async refresh(
    presentedToken: string | undefined,
    client: ClientInfo,
  ): Promise<AuthResult<AuthBody>> {
    const issued = await this.sessions.rotate(presentedToken, client);

    return this.deliver(issued.user, issued, client);
  }

  async logout(
    presentedToken: string | undefined,
    actor: AuthContext | undefined,
  ): Promise<AuthResult<null>> {
    await this.sessions.revokeByRefreshToken(presentedToken);
    await this.revokeAccessToken(actor);

    return new AuthResult<null>(null, [], this.cookies.clearedNames());
  }

  async logoutAll(actor: AuthContext): Promise<AuthResult<null>> {
    await this.sessions.revokeEverySession(actor.id);
    await this.revokeAccessToken(actor);

    return new AuthResult<null>(null, [], this.cookies.clearedNames());
  }

  async getProfile(userId: string): Promise<PublicUser> {
    const user = await this.users.findActive(userId);
    if (user === undefined) throw new UnauthenticatedError('Account is no longer active');

    return user;
  }

  /**
   * Mobile has a hardware keystore and no cookie jar; the browser has a cookie
   * jar and nowhere safe for JavaScript to keep a long-lived secret. Those are
   * the only two answers, and they are not interchangeable.
   */
  private deliver(
    user: PublicUser,
    issued: IssuedSession,
    client: ClientInfo,
  ): AuthResult<AuthBody> {
    if (client.isMobile) {
      return new AuthResult<AuthBody>({
        accessToken: issued.accessToken,
        user,
        refreshToken: issued.refreshToken,
      });
    }

    const csrfToken = this.sessions.issueCsrfToken();

    return new AuthResult<AuthBody>({ accessToken: issued.accessToken, user, csrfToken }, [
      this.cookies.refresh(issued.refreshToken, issued.refreshTtlMs),
      this.cookies.csrf(csrfToken, issued.refreshTtlMs),
    ]);
  }

  private async revokeAccessToken(actor: AuthContext | undefined): Promise<void> {
    if (actor !== undefined) await this.sessions.revokeAccessToken(actor.jti);
  }
}
