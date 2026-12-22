import { Inject, Injectable } from '@nestjs/common';

import type { SessionContext } from '@repo/shared-types';

import type { AuthContext, ClientInfo } from '@/common/index.js';
import { AuthorizationContextService } from '@/core/auth/authorization-context.service.js';
import {
  ResourceConflictError,
  ResourceNotFoundError,
  UnauthenticatedError,
} from '@/core/errors/index.js';
import { MailService } from '@/core/mail/mail.service.js';
import { BrowsingSessionsService } from '@/modules/browsing-sessions/index.js';

import { AuthCookieFactory } from './auth-cookie.factory.js';
import {
  AuthResult,
  type AuthBody,
  type ChangePasswordResponse,
  type MeBody,
  type ForgotPasswordResponse,
  type OAuthExchangeBody,
  type OAuthRedirectTarget,
  type PublicUser,
  type RegisterResponse,
  type RequestSetPasswordOtpResponse,
  type ResendOtpResponse,
  type ResetPasswordResponse,
  type VerifyEmailResponse,
} from './auth.types.js';
import type {
  ChangePasswordDto,
  ForgotPasswordDto,
  GoogleOAuthCallbackQueryDto,
  LoginDto,
  OAuthExchangeDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  SetPasswordDto,
  VerifyEmailDto,
} from './dto/index.js';
import { OAuthService } from './oauth.service.js';
import { OtpService } from './otp.service.js';
import { SessionService, type IssuedSession } from './session.service.js';
import { UserDirectory } from './user-directory.service.js';

/**
 * Orchestrates the auth endpoints. Deliberately thin: every decision of
 * substance lives in `UserDirectory` (who you are), `SessionService` (what your
 * login is worth), `OAuthService` (external identity) or `AuthCookieFactory`
 * (how the browser is told).
 */
@Injectable()
export class AuthService {
  constructor(
    @Inject(UserDirectory) private readonly users: UserDirectory,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(AuthCookieFactory) private readonly cookies: AuthCookieFactory,
    @Inject(OtpService) private readonly otpService: OtpService,
    @Inject(MailService) private readonly mailService: MailService,
    @Inject(BrowsingSessionsService) private readonly browsingSessions: BrowsingSessionsService,
    @Inject(AuthorizationContextService)
    private readonly authorizationContext: AuthorizationContextService,
    @Inject(OAuthService) private readonly oauth: OAuthService,
  ) {}

  async login(
    dto: LoginDto,
    client: ClientInfo,
    visitorToken?: string,
  ): Promise<AuthResult<AuthBody>> {
    const user = await this.users.authenticate(dto, ({ email, fullName }) => {
      void this.oauth.sendOAuthOnlyLoginHint(email, fullName);
    });
    const issued = await this.sessions.issue({ user, client });

    if (visitorToken) {
      await this.browsingSessions.revokeSessionByToken(visitorToken);
    }

    return this.deliver(user, issued, client);
  }

  async initiateGoogleOAuth(
    redirectTo?: string,
    appRedirectUri?: string,
  ): Promise<AuthResult<OAuthRedirectTarget>> {
    return this.oauth.initiateGoogle(redirectTo, appRedirectUri);
  }

  async handleGoogleOAuthCallback(
    query: GoogleOAuthCallbackQueryDto,
    cookieStateHash: string | undefined,
    client: ClientInfo,
  ): Promise<AuthResult<OAuthRedirectTarget>> {
    return this.oauth.handleGoogleCallback(query, cookieStateHash, client);
  }

  async exchangeOAuthCode(
    dto: OAuthExchangeDto,
    client: ClientInfo,
    visitorToken?: string,
  ): Promise<AuthResult<OAuthExchangeBody>> {
    const { userId, redirectTo } = await this.oauth.consumeExchangeCode(dto.code);
    const user = await this.users.findActive(userId);
    if (user === undefined) throw new UnauthenticatedError('Account is no longer active');

    const issued = await this.sessions.issue({ user, client });

    if (visitorToken) {
      await this.browsingSessions.revokeSessionByToken(visitorToken);
    }

    const base = await this.deliver(user, issued, client);
    return new AuthResult<OAuthExchangeBody>(
      { ...base.body, redirectTo },
      base.cookies,
      base.clearCookies,
    );
  }

  async register(dto: RegisterDto): Promise<RegisterResponse> {
    // Check Cooldown 60s to prevent spamming email
    await this.otpService.assertCanResend(dto.email);

    // Save/Update info into DB
    const user = await this.users.registerUser(dto);

    // Generate OTP 6 digits save to Redis
    const otp = await this.otpService.generateAndStoreOtp(user.email);

    // Send email to verify
    void this.mailService.sendOtpMail({
      toEmail: user.email,
      recipientName: user.fullName,
      otp,
      ttlMinutes: 5,
    });

    return {
      email: user.email,
      message: 'Please verify your email to activate your account within 5 minutes.',
      expiresInSeconds: 300,
    };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<VerifyEmailResponse> {
    // Check OTP in Redis
    await this.otpService.verifyOtp(dto.email, dto.otp);

    // Activate account in DB
    const user = await this.users.activateEmail(dto.email);

    return {
      user,
      message: 'Account activated successfully. You can login now.',
    };
  }

  async resendOtp(dto: ResendOtpDto): Promise<ResendOtpResponse> {
    // Check account in DB
    const user = await this.users.findByEmail(dto.email);
    if (!user) {
      throw new ResourceNotFoundError('Account', dto.email);
    }
    if (user.isEmailVerified) {
      throw new ResourceConflictError('Email has been verified already.');
    }

    // Generate new OTP
    const otp = await this.otpService.generateAndStoreOtp(user.email);

    // Send email to verify
    void this.mailService.sendOtpMail({
      toEmail: user.email,
      recipientName: user.fullName,
      otp,
      ttlMinutes: 5,
    });

    return {
      email: user.email,
      message: 'New OTP code has been sent to your email',
      cooldownSeconds: 60,
    };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<ForgotPasswordResponse> {
    const user = await this.users.findByEmail(dto.email);

    if (user && user.isEmailVerified && user.isActive) {
      const otp = await this.otpService.generateResetPasswordOtp(user.email);
      await this.mailService.sendResetPasswordMail({
        toEmail: user.email,
        recipientName: user.fullName,
        otp,
        ttlMinutes: 5,
      });
    }

    return {
      message: 'If this email address exists in our system, a password reset code has been sent.',
      expiresInSeconds: 300,
    };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<ResetPasswordResponse> {
    await this.otpService.verifyResetPasswordOtp(dto.email, dto.otp);
    const userId = await this.users.resetPassword(dto.email, dto.newPassword);

    await this.sessions.revokeEverySession(userId);

    return { message: 'Password reset successfully. Please log in with your new password.' };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<ChangePasswordResponse> {
    await this.users.changePassword(userId, dto.currentPassword, dto.newPassword);
    await this.sessions.revokeEverySession(userId);

    return { message: 'Password changed successfully.' };
  }

  /**
   * Sends a 6-digit OTP to authorize initial password setup on an OAuth-only
   * account (docs/rules/07-security.md D7).
   */
  async requestSetPasswordOtp(userId: string): Promise<RequestSetPasswordOtpResponse> {
    const user = await this.users.findPasswordlessActive(userId);
    const otp = await this.otpService.generateSetPasswordOtp(user.email);

    void this.mailService.sendSetPasswordOtpMail({
      toEmail: user.email,
      recipientName: user.fullName,
      otp,
      ttlMinutes: 5,
    });

    return {
      email: user.email,
      message: 'Verification code sent to your email. Valid for 5 minutes.',
      expiresInSeconds: 300,
      cooldownSeconds: 60,
    };
  }

  /**
   * Sets the initial password on an OAuth-only account after OTP verification.
   * Revokes all existing sessions and issues a fresh session for the caller so
   * this device stays logged in with `hasPassword: true`.
   */
  async setPassword(
    userId: string,
    dto: SetPasswordDto,
    client: ClientInfo,
  ): Promise<AuthResult<AuthBody>> {
    const current = await this.users.findPasswordlessActive(userId);
    await this.otpService.verifySetPasswordOtp(current.email, dto.otp);

    const updated = await this.users.setInitialPassword(userId, dto.newPassword, client);
    await this.sessions.revokeEverySession(userId);

    const issued = await this.sessions.issue({ user: updated, client });
    void this.oauth.sendInitialPasswordSetNotice(updated.email, updated.fullName, client);

    return this.deliver(updated, issued, client);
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
    visitorToken?: string,
  ): Promise<AuthResult<null>> {
    await this.sessions.revokeByRefreshToken(presentedToken);
    await this.revokeAccessToken(actor);
    if (visitorToken) {
      await this.browsingSessions.revokeSessionByToken(visitorToken);
    }

    return new AuthResult<null>(null, [], this.cookies.clearedNames());
  }

  async logoutAll(actor: AuthContext, visitorToken?: string): Promise<AuthResult<null>> {
    await this.sessions.revokeEverySession(actor.id);
    await this.revokeAccessToken(actor);
    if (visitorToken) {
      await this.browsingSessions.revokeSessionByToken(visitorToken);
    }

    return new AuthResult<null>(null, [], this.cookies.clearedNames());
  }

  async getProfile(userId: string): Promise<MeBody> {
    const user = await this.users.findActive(userId);
    if (user === undefined) throw new UnauthenticatedError('Account is no longer active');

    return { ...user, context: await this.sessionContextFor(user) };
  }

  /**
   * Mobile has a hardware keystore and no cookie jar; the browser has a cookie
   * jar and nowhere safe for JavaScript to keep a long-lived secret. Those are
   * the only two answers, and they are not interchangeable.
   */
  /**
   * Narrows the guard's `UserContext` to the four fields the SPA needs.
   *
   * It calls the same `resolveUserContext` with the same inputs as
   * `JwtAuthGuard`, so a membership the API will honour is a membership the
   * client was told about. Deriving it here from the user's own row instead of
   * trusting a client-supplied vendor id is the point: `activeVendorId` decides
   * which vendor's data CASL will unlock.
   */
  private async sessionContextFor(user: PublicUser): Promise<SessionContext> {
    const resolved = await this.authorizationContext.resolveUserContext(
      user.id,
      user.role,
      user.vendorId,
    );

    return {
      activeVendorId: resolved.activeVendorId ?? null,
      activeVendorRole: resolved.activeVendorRole ?? null,
      memberships: resolved.memberships ?? [],
      platformDesk: resolved.platformDesk ?? null,
    };
  }

  private async deliver(
    user: PublicUser,
    issued: IssuedSession,
    client: ClientInfo,
  ): Promise<AuthResult<AuthBody>> {
    const context = await this.sessionContextFor(user);

    if (client.isMobile) {
      return new AuthResult<AuthBody>({
        accessToken: issued.accessToken,
        user,
        context,
        refreshToken: issued.refreshToken,
      });
    }

    const csrfToken = this.sessions.issueCsrfToken();

    return new AuthResult<AuthBody>(
      { accessToken: issued.accessToken, user, context, csrfToken },
      [
        this.cookies.refresh(issued.refreshToken, issued.refreshTtlMs),
        this.cookies.csrf(csrfToken, issued.refreshTtlMs),
      ],
      [this.cookies.browsingSessionCookieName()],
    );
  }

  private async revokeAccessToken(actor: AuthContext | undefined): Promise<void> {
    if (actor !== undefined) await this.sessions.revokeAccessToken(actor.jti);
  }
}
