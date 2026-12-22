import { createHash } from 'node:crypto';

import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';

import type { ClientInfo } from '@/common/index.js';
import { AppConfig } from '@/config/index.js';
import {
  OAuthAccountDisabledError,
  OAuthAdminAutoLinkDeniedError,
  OAuthEmailNotVerifiedError,
  OAuthNotConfiguredError,
  OAuthProviderError,
  OAuthStateInvalidError,
} from '@/core/errors/index.js';
import { MailService } from '@/core/mail/mail.service.js';
import { RedisService } from '@/core/redis/index.js';
import { GoogleOAuthClient } from '@/integrations/google-oauth/index.js';

import { AuthCookieFactory, OAUTH_STATE_COOKIE_NAME } from './auth-cookie.factory.js';
import { AuthResult, type OAuthRedirectTarget } from './auth.types.js';
import type { GoogleOAuthCallbackQueryDto } from './dto/index.js';
import {
  hasControlChar,
  OAUTH_STATE_TTL_MS,
  OAuthStateService,
  type ConsumedExchangeCode,
  type ConsumedOAuthState,
} from './oauth-state.service.js';
import { OtpService } from './otp.service.js';
import { UserDirectory } from './user-directory.service.js';

const LOGIN_HINT_COOLDOWN_PREFIX = 'auth:oauth-login-hint-cooldown:';
const LOGIN_HINT_COOLDOWN_SECONDS = 900;
const WEB_SCHEMES = new Set(['http:', 'https:', 'javascript:', 'data:', 'file:', 'blob:']);

export type OAuthCallbackErrorCode =
  | 'cancelled'
  | 'not_configured'
  | 'state_invalid'
  | 'email_not_verified'
  | 'account_disabled'
  | 'admin_auto_link_denied'
  | 'provider_error';

/**
 * Orchestrates server-side Google OAuth2 (Authorization Code + PKCE + Nonce +
 * one-time exchange code) and out-of-band security notifications.
 */
@Injectable()
export class OAuthService {
  @Inject(PinoLogger) private readonly logger!: PinoLogger;

  constructor(
    @Inject(AppConfig) private readonly config: AppConfig,
    @Inject(GoogleOAuthClient) private readonly google: GoogleOAuthClient,
    @Inject(OAuthStateService) private readonly oauthState: OAuthStateService,
    @Inject(UserDirectory) private readonly users: UserDirectory,
    @Inject(OtpService) private readonly otpService: OtpService,
    @Inject(MailService) private readonly mailService: MailService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(AuthCookieFactory) private readonly cookies: AuthCookieFactory,
  ) {}

  async initiateGoogle(
    redirectTo?: string,
    appRedirectUri?: string,
  ): Promise<AuthResult<OAuthRedirectTarget>> {
    if (appRedirectUri !== undefined && !this.isAllowedAppRedirect(appRedirectUri)) {
      throw new OAuthStateInvalidError('OAuth2 app redirect URI is not allowed');
    }

    const googleConfig = this.config.googleOauth;
    if (googleConfig === undefined) {
      return this.redirectWithError('not_configured', appRedirectUri ?? null);
    }

    const { state, stateHash, codeChallenge, nonce } = await this.oauthState.createState(
      redirectTo,
      appRedirectUri,
    );
    const authorizationUrl = this.google.buildAuthorizationUrl({
      clientId: googleConfig.clientId,
      redirectUri: googleConfig.callbackUrl,
      state,
      codeChallenge,
      nonce,
    });

    return new AuthResult<OAuthRedirectTarget>(
      { url: authorizationUrl, statusCode: HttpStatus.FOUND },
      [this.cookies.oauthState(stateHash, OAUTH_STATE_TTL_MS)],
    );
  }

  async handleGoogleCallback(
    query: GoogleOAuthCallbackQueryDto,
    cookieStateHash: string | undefined,
    client: ClientInfo,
  ): Promise<AuthResult<OAuthRedirectTarget>> {
    const googleConfig = this.config.googleOauth;
    if (googleConfig === undefined) {
      return this.redirectWithError('not_configured');
    }

    let consumedState: ConsumedOAuthState;
    try {
      consumedState = await this.oauthState.consumeState(query.state, cookieStateHash);
    } catch {
      // Without a valid state the caller's origin is unknown, so the error goes to the SPA.
      return this.redirectWithError(
        query.error === undefined ? 'state_invalid' : this.mapProviderError(query.error),
      );
    }
    const appRedirectUri = consumedState.appRedirectUri;

    if (query.error !== undefined) {
      return this.redirectWithError(this.mapProviderError(query.error), appRedirectUri);
    }

    if (query.code === undefined) {
      return this.redirectWithError('state_invalid', appRedirectUri);
    }

    try {
      const idToken = await this.google.exchangeCodeForIdToken({
        code: query.code,
        clientId: googleConfig.clientId,
        clientSecret: googleConfig.clientSecret,
        redirectUri: googleConfig.callbackUrl,
        codeVerifier: consumedState.codeVerifier,
      });

      const profile = await this.google.verifyIdToken({
        idToken,
        clientId: googleConfig.clientId,
        expectedNonce: consumedState.nonce,
      });

      const resolution = await this.users.resolveGoogleIdentity(profile, client);

      if (resolution.outcome === 'claimed_unverified') {
        await this.otpService.clearRegistrationOtp(profile.email);
      }

      if (resolution.outcome === 'auto_linked') {
        void this.sendAutoLinkedNotice(resolution.user.email, resolution.user.fullName, client);
      }

      const exchangeCode = await this.oauthState.createExchangeCode({
        userId: resolution.user.id,
        redirectTo: consumedState.redirectTo,
      });

      const callbackUrl =
        appRedirectUri === null
          ? new URL('/auth/oauth/callback', this.config.webOrigin)
          : new URL(appRedirectUri);
      callbackUrl.searchParams.set('code', exchangeCode);

      return new AuthResult<OAuthRedirectTarget>(
        { url: callbackUrl.toString(), statusCode: HttpStatus.FOUND },
        [],
        [OAUTH_STATE_COOKIE_NAME],
      );
    } catch (error: unknown) {
      const mapped = this.mapCallbackError(error, client);
      return this.redirectWithError(mapped, appRedirectUri);
    }
  }

  async consumeExchangeCode(code: string): Promise<ConsumedExchangeCode> {
    return this.oauthState.consumeExchangeCode(code);
  }

  /**
   * A1+ Out-of-Band Hint: when a Google-only account tries email+password login,
   * the HTTP response remains a generic 401 while the mailbox owner receives a
   * rate-limited (15 min) reminder email.
   */
  async sendOAuthOnlyLoginHint(email: string, fullName: string): Promise<void> {
    try {
      const key = `${LOGIN_HINT_COOLDOWN_PREFIX}${createHash('sha256').update(email).digest('hex')}`;
      const acquired = await this.redis.setIfNotExistsWithTtl(
        key,
        '1',
        LOGIN_HINT_COOLDOWN_SECONDS,
      );
      if (!acquired) return;

      await this.mailService.sendNotificationMail({
        toEmail: email,
        recipientName: fullName,
        subject: `[${this.config.appName}] Nhắc nhở phương thức đăng nhập tài khoản`,
        preheader: 'Tài khoản của bạn hiện sử dụng Đăng nhập bằng Google và chưa có mật khẩu.',
        headline: 'Tài khoản của bạn đăng nhập bằng Google',
        body: 'Chúng tôi ghi nhận một nỗ lực đăng nhập bằng mật khẩu vào tài khoản OCOPify của bạn. Hiện tại tài khoản này được tạo bằng Google và chưa thiết lập mật khẩu. Bạn có thể bấm "Đăng nhập bằng Google", hoặc chọn "Quên mật khẩu?" để tạo mật khẩu đăng nhập mới. Nếu không phải bạn thực hiện, vui lòng bỏ qua email này.',
        facts: [
          { label: 'Phương thức hiện tại', value: 'Google OAuth2' },
          { label: 'Mật khẩu OCOPify', value: 'Chưa thiết lập' },
        ],
        ctaLabel: 'Quay lại trang đăng nhập',
        ctaPath: '/login',
      });
    } catch (error: unknown) {
      this.logger.warn({ err: error }, 'Failed to send OAuth-only login hint email');
    }
  }

  async sendAutoLinkedNotice(email: string, fullName: string, client: ClientInfo): Promise<void> {
    try {
      await this.mailService.sendNotificationMail({
        toEmail: email,
        recipientName: fullName,
        subject: `[${this.config.appName}] Cảnh báo bảo mật: Tài khoản đã liên kết Google`,
        preheader: 'Tài khoản OCOPify của bạn vừa được liên kết tự động với Google.',
        headline: 'Tài khoản của bạn vừa liên kết với Google',
        body: 'Tài khoản OCOPify của bạn vừa đăng nhập thành công qua Google và đã được tự động liên kết. Từ giờ bạn có thể đăng nhập bằng cả Google lẫn Email và mật khẩu. Nếu bạn không thực hiện thao tác này, hãy đổi mật khẩu ngay và đăng xuất tất cả thiết bị.',
        facts: [
          { label: 'Phương thức mới', value: 'Google OAuth2' },
          { label: 'Địa chỉ IP', value: client.ipAddress ?? 'Không xác định' },
        ],
        ctaLabel: 'Kiểm tra bảo mật tài khoản',
        ctaPath: '/profile/password',
      });
    } catch (error: unknown) {
      this.logger.warn({ err: error }, 'Failed to send OAuth auto-link security notice');
    }
  }

  async sendInitialPasswordSetNotice(
    email: string,
    fullName: string,
    client: ClientInfo,
  ): Promise<void> {
    try {
      await this.mailService.sendNotificationMail({
        toEmail: email,
        recipientName: fullName,
        subject: `[${this.config.appName}] Mật khẩu đăng nhập đã được thiết lập`,
        preheader: 'Bạn giờ có thể đăng nhập bằng cả Email + Mật khẩu và Google.',
        headline: 'Thiết lập mật khẩu thành công',
        body: 'Mật khẩu đăng nhập cho tài khoản OCOPify của bạn đã được thiết lập thành công và các phiên đăng nhập cũ trên thiết bị khác đã được thu hồi. Từ bây giờ bạn có thể đăng nhập bằng cả Google lẫn Email & Mật khẩu.',
        facts: [
          { label: 'Trạng thái', value: 'Hybrid (Google + Email & Mật khẩu)' },
          { label: 'Địa chỉ IP', value: client.ipAddress ?? 'Không xác định' },
        ],
        ctaLabel: 'Quản lý tài khoản',
        ctaPath: '/profile/password',
      });
    } catch (error: unknown) {
      this.logger.warn({ err: error }, 'Failed to send initial password setup notice');
    }
  }

  private mapCallbackError(error: unknown, client: ClientInfo): OAuthCallbackErrorCode {
    if (error instanceof OAuthNotConfiguredError) return 'not_configured';
    if (error instanceof OAuthStateInvalidError) return 'state_invalid';
    if (error instanceof OAuthEmailNotVerifiedError) return 'email_not_verified';
    if (error instanceof OAuthAccountDisabledError) return 'account_disabled';
    if (error instanceof OAuthAdminAutoLinkDeniedError) {
      this.logger.warn(
        { ip: client.ipAddress, userAgent: client.userAgent },
        'Blocked Google OAuth auto-link attempt for PLATFORM_ADMIN account',
      );
      return 'admin_auto_link_denied';
    }
    if (error instanceof OAuthProviderError) {
      this.logger.warn({ err: error }, 'Google OAuth provider verification failed');
      return 'provider_error';
    }

    this.logger.error({ err: error }, 'Unexpected error during Google OAuth callback');
    return 'provider_error';
  }

  private mapProviderError(error: string): OAuthCallbackErrorCode {
    return error === 'access_denied' ? 'cancelled' : 'provider_error';
  }

  /**
   * A native app redirect must start with an allowlisted prefix and use a
   * non-web scheme: an `https://` target would turn the callback into an open
   * redirect that hands the exchange code to any site.
   */
  private isAllowedAppRedirect(uri: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(uri);
    } catch {
      return false;
    }
    if (WEB_SCHEMES.has(parsed.protocol)) return false;
    if (uri.includes('\\') || hasControlChar(uri)) return false;
    return this.config.oauthAppRedirectPrefixes.some(
      (prefix) => prefix.length > 0 && uri.startsWith(prefix),
    );
  }

  private redirectWithError(
    code: OAuthCallbackErrorCode,
    appRedirectUri: string | null = null,
  ): AuthResult<OAuthRedirectTarget> {
    const loginUrl =
      appRedirectUri === null ? new URL('/login', this.config.webOrigin) : new URL(appRedirectUri);
    loginUrl.searchParams.set('oauthError', code);

    return new AuthResult<OAuthRedirectTarget>(
      { url: loginUrl.toString(), statusCode: HttpStatus.FOUND },
      [],
      [OAUTH_STATE_COOKIE_NAME],
    );
  }
}
