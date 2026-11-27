import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import type { AuthorizationContextService } from '@/core/auth/authorization-context.service.js';
import { InvalidOtpError } from '@/core/errors/index.js';
import type { MailService } from '@/core/mail/index.js';
import type { AuthCookieFactory } from '@/modules/auth/auth-cookie.factory.js';
import { AuthService } from '@/modules/auth/auth.service.js';
import type { PublicUser } from '@/modules/auth/auth.types.js';
import type { OAuthService } from '@/modules/auth/oauth.service.js';
import type { OtpService } from '@/modules/auth/otp.service.js';
import type { SessionService } from '@/modules/auth/session.service.js';
import type { UserDirectory } from '@/modules/auth/user-directory.service.js';
import type { BrowsingSessionsService } from '@/modules/browsing-sessions/index.js';

interface MockUsers {
  authenticate: Mock;
  registerUser: Mock;
  activateEmail: Mock;
  findByEmail: Mock;
  findActive: Mock;
  findPasswordlessActive: Mock;
  resetPassword: Mock;
  changePassword: Mock;
  setInitialPassword: Mock;
}

interface MockSessions {
  issue: Mock;
  rotate: Mock;
  revokeByRefreshToken: Mock;
  revokeEverySession: Mock;
  revokeAccessToken: Mock;
  issueCsrfToken: Mock;
}

interface MockOtpService {
  generateAndStoreOtp: Mock;
  verifyOtp: Mock;
  assertCanResend: Mock;
  generateResetPasswordOtp: Mock;
  verifyResetPasswordOtp: Mock;
  generateSetPasswordOtp: Mock;
  verifySetPasswordOtp: Mock;
}

interface MockMailService {
  sendOtpMail: Mock;
  sendResetPasswordMail: Mock;
  sendSetPasswordOtpMail: Mock;
  sendMail: Mock;
}

interface MockOAuthService {
  initiateGoogle: Mock;
  handleGoogleCallback: Mock;
  consumeExchangeCode: Mock;
  sendOAuthOnlyLoginHint: Mock;
  sendInitialPasswordSetNotice: Mock;
}

describe('AuthService', () => {
  let authService: AuthService;
  let mockUsers: MockUsers;
  let mockSessions: MockSessions;
  let mockOtpService: MockOtpService;
  let mockMailService: MockMailService;
  let mockOAuthService: MockOAuthService;
  let mockBrowsingSessions: { revokeSessionByToken: Mock };
  let mockCookies: Partial<AuthCookieFactory>;
  let mockAuthorizationContext: { resolveUserContext: Mock };

  const mockPublicUser: PublicUser = {
    id: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
    email: 'khachhang@ocopify.vn',
    fullName: 'Nguyễn Văn A',
    role: 'CUSTOMER',
    vendorId: undefined,
    hasPassword: true,
  };

  beforeEach(() => {
    mockUsers = {
      authenticate: vi.fn(),
      registerUser: vi.fn(),
      activateEmail: vi.fn(),
      findByEmail: vi.fn(),
      findActive: vi.fn(),
      findPasswordlessActive: vi.fn(),
      resetPassword: vi.fn(),
      changePassword: vi.fn(),
      setInitialPassword: vi.fn(),
    };

    mockSessions = {
      issue: vi.fn(),
      rotate: vi.fn(),
      revokeByRefreshToken: vi.fn(),
      revokeEverySession: vi.fn(),
      revokeAccessToken: vi.fn(),
      issueCsrfToken: vi.fn(),
    };

    mockOtpService = {
      generateAndStoreOtp: vi.fn(),
      verifyOtp: vi.fn(),
      assertCanResend: vi.fn(),
      generateResetPasswordOtp: vi.fn(),
      verifyResetPasswordOtp: vi.fn(),
      generateSetPasswordOtp: vi.fn(),
      verifySetPasswordOtp: vi.fn(),
    };

    mockMailService = {
      sendOtpMail: vi.fn(),
      sendResetPasswordMail: vi.fn(),
      sendSetPasswordOtpMail: vi.fn(),
      sendMail: vi.fn(),
    };

    mockOAuthService = {
      initiateGoogle: vi.fn(),
      handleGoogleCallback: vi.fn(),
      consumeExchangeCode: vi.fn(),
      sendOAuthOnlyLoginHint: vi.fn().mockResolvedValue(undefined),
      sendInitialPasswordSetNotice: vi.fn().mockResolvedValue(undefined),
    };

    mockBrowsingSessions = {
      revokeSessionByToken: vi.fn(),
    };

    mockCookies = {
      refresh: vi.fn().mockReturnValue({
        name: 'refresh_token',
        value: 'r',
        maxAgeMs: 1000,
        httpOnly: true,
        path: '/',
      }),
      csrf: vi.fn().mockReturnValue({
        name: 'csrf_token',
        value: 'c',
        maxAgeMs: 1000,
        httpOnly: false,
        path: '/',
      }),
      clearedNames: vi.fn().mockReturnValue(['refresh_token', 'csrf_token', 'visitor_session']),
      browsingSessionCookieName: vi.fn().mockReturnValue('visitor_session'),
    };

    /*
     * The same resolver `JwtAuthGuard` uses. A customer with no membership is
     * the default, so a test that does not care about vendors gets the shape it
     * would see in production rather than `undefined`.
     */
    mockAuthorizationContext = {
      resolveUserContext: vi.fn().mockResolvedValue({
        id: mockPublicUser.id,
        role: mockPublicUser.role,
        isCustomer: true,
        memberships: [],
      }),
    };

    authService = new AuthService(
      mockUsers as unknown as UserDirectory,
      mockSessions as unknown as SessionService,
      mockCookies as unknown as AuthCookieFactory,
      mockOtpService as unknown as OtpService,
      mockMailService as unknown as MailService,
      mockBrowsingSessions as unknown as BrowsingSessionsService,
      mockAuthorizationContext as unknown as AuthorizationContextService,
      mockOAuthService as unknown as OAuthService,
    );
  });

  describe('forgotPassword()', () => {
    it('gửi OTP khôi phục mật khẩu nếu email tồn tại và đã kích hoạt', async () => {
      mockUsers.findByEmail.mockResolvedValue({
        id: mockPublicUser.id,
        email: mockPublicUser.email,
        fullName: mockPublicUser.fullName,
        isEmailVerified: true,
        isActive: true,
      });
      mockOtpService.generateResetPasswordOtp.mockResolvedValue('888999');
      mockMailService.sendResetPasswordMail.mockResolvedValue(undefined);

      const res = await authService.forgotPassword({ email: mockPublicUser.email });

      expect(mockOtpService.generateResetPasswordOtp).toHaveBeenCalledWith(mockPublicUser.email);
      expect(mockMailService.sendResetPasswordMail).toHaveBeenCalledWith({
        toEmail: mockPublicUser.email,
        recipientName: mockPublicUser.fullName,
        otp: '888999',
        ttlMinutes: 5,
      });
      expect(res.expiresInSeconds).toBe(300);
    });

    it('không gửi mail nhưng vẫn trả về success message nếu email không tồn tại (chống dò email)', async () => {
      mockUsers.findByEmail.mockResolvedValue(undefined);

      const res = await authService.forgotPassword({ email: 'nonexistent@ocopify.vn' });

      expect(mockOtpService.generateResetPasswordOtp).not.toHaveBeenCalled();
      expect(mockMailService.sendResetPasswordMail).not.toHaveBeenCalled();
      expect(res.expiresInSeconds).toBe(300);
    });
  });

  describe('resetPassword()', () => {
    it('xác thực OTP -> cập nhật mật khẩu mới -> hủy tất cả session cũ', async () => {
      mockOtpService.verifyResetPasswordOtp.mockResolvedValue(true);
      mockUsers.resetPassword.mockResolvedValue(mockPublicUser.id);
      mockSessions.revokeEverySession.mockResolvedValue(undefined);

      const res = await authService.resetPassword({
        email: mockPublicUser.email,
        otp: '888999',
        newPassword: 'NewStrongPassword123!',
      });

      expect(mockOtpService.verifyResetPasswordOtp).toHaveBeenCalledWith(
        mockPublicUser.email,
        '888999',
      );
      expect(mockUsers.resetPassword).toHaveBeenCalledWith(
        mockPublicUser.email,
        'NewStrongPassword123!',
      );
      expect(mockSessions.revokeEverySession).toHaveBeenCalledWith(mockPublicUser.id);
      expect(res.message).toContain('successfully');
    });

    it('ném lỗi InvalidOtpError khi OTP reset không chính xác', async () => {
      mockOtpService.verifyResetPasswordOtp.mockRejectedValue(
        new InvalidOtpError('Mã không hợp lệ'),
      );

      await expect(
        authService.resetPassword({
          email: mockPublicUser.email,
          otp: '000000',
          newPassword: 'NewStrongPassword123!',
        }),
      ).rejects.toThrow(InvalidOtpError);

      expect(mockUsers.resetPassword).not.toHaveBeenCalled();
    });
  });

  describe('changePassword()', () => {
    it('đổi mật khẩu thành công và hủy các session khác', async () => {
      mockUsers.changePassword.mockResolvedValue(undefined);
      mockSessions.revokeEverySession.mockResolvedValue(undefined);

      const res = await authService.changePassword(mockPublicUser.id, {
        currentPassword: 'OldPassword123!',
        newPassword: 'NewPassword123!',
      });

      expect(mockUsers.changePassword).toHaveBeenCalledWith(
        mockPublicUser.id,
        'OldPassword123!',
        'NewPassword123!',
      );
      expect(mockSessions.revokeEverySession).toHaveBeenCalledWith(mockPublicUser.id);
      expect(res.message).toBe('Password changed successfully.');
    });
  });

  /*
   * The SPA builds its CASL ability from this field. If the API stops sending
   * it, every `can(..., { vendorId })` silently becomes false and a gian hàng
   * owner sees a customer's interface — with no error anywhere.
   */
  describe('session context', () => {
    function issueSession(): void {
      mockUsers.authenticate.mockResolvedValue(mockPublicUser);
      mockSessions.issue.mockResolvedValue({
        accessToken: 'access-jwt',
        refreshToken: 'refresh-jwt',
        refreshTtlMs: 604800000,
        user: mockPublicUser,
      });
      mockSessions.issueCsrfToken.mockReturnValue('csrf-val');
    }

    const client = { userAgent: 'test-agent', ipAddress: '127.0.0.1', isMobile: false };

    it('login trả context cho tài khoản chưa thuộc gian hàng nào', async () => {
      issueSession();

      const res = await authService.login(
        { email: mockPublicUser.email, password: 'password123' },
        client,
      );

      expect(res.body.context).toEqual({
        activeVendorId: null,
        activeVendorRole: null,
        memberships: [],
        platformDesk: null,
      });
    });

    it('login trả gian hàng đang thao tác và danh sách membership', async () => {
      issueSession();
      mockAuthorizationContext.resolveUserContext.mockResolvedValue({
        id: mockPublicUser.id,
        role: mockPublicUser.role,
        activeVendorId: 'vendor-a',
        activeVendorRole: 'OWNER',
        memberships: [{ vendorId: 'vendor-a', role: 'OWNER', status: 'ACTIVE' }],
      });

      const res = await authService.login(
        { email: mockPublicUser.email, password: 'password123' },
        client,
      );

      expect(res.body.context).toEqual({
        activeVendorId: 'vendor-a',
        activeVendorRole: 'OWNER',
        memberships: [{ vendorId: 'vendor-a', role: 'OWNER', status: 'ACTIVE' }],
        platformDesk: null,
      });
    });

    it('login trả bàn của nhân sự sàn (DR-0043)', async () => {
      issueSession();
      mockAuthorizationContext.resolveUserContext.mockResolvedValue({
        id: mockPublicUser.id,
        role: 'PLATFORM_ADMIN',
        isCustomer: false,
        platformDesk: 'COMPLIANCE',
      });

      const res = await authService.login(
        { email: mockPublicUser.email, password: 'password123' },
        client,
      );

      expect(res.body.context).toEqual({
        activeVendorId: null,
        activeVendorRole: null,
        memberships: [],
        platformDesk: 'COMPLIANCE',
      });
    });

    it('tính context bằng đúng hàm và đầu vào mà JwtAuthGuard dùng', async () => {
      issueSession();

      await authService.login({ email: mockPublicUser.email, password: 'password123' }, client);

      // Same three arguments as jwt-auth.guard.ts, so the ability the client
      // builds cannot disagree with the one the API enforces.
      expect(mockAuthorizationContext.resolveUserContext).toHaveBeenCalledWith(
        mockPublicUser.id,
        mockPublicUser.role,
        mockPublicUser.vendorId,
      );
    });

    it('refresh cũng trả context, nên F5 không mất quyền vendor', async () => {
      mockSessions.rotate.mockResolvedValue({
        accessToken: 'access-jwt-2',
        refreshToken: 'refresh-jwt-2',
        refreshTtlMs: 604800000,
        user: mockPublicUser,
      });
      mockSessions.issueCsrfToken.mockReturnValue('csrf-val');
      mockAuthorizationContext.resolveUserContext.mockResolvedValue({
        id: mockPublicUser.id,
        role: mockPublicUser.role,
        activeVendorId: 'vendor-a',
        activeVendorRole: 'OWNER',
        memberships: [{ vendorId: 'vendor-a', role: 'OWNER', status: 'ACTIVE' }],
      });

      const res = await authService.refresh('refresh-jwt', client);

      expect(res.body.context.activeVendorId).toBe('vendor-a');
    });

    it('client mobile cũng nhận context', async () => {
      issueSession();

      const res = await authService.login(
        { email: mockPublicUser.email, password: 'pw123456' },
        {
          ...client,
          isMobile: true,
        },
      );

      expect(res.body.context).toBeDefined();
      expect(res.body.refreshToken).toBe('refresh-jwt');
    });

    it('/auth/me trả context bên cạnh thông tin người dùng', async () => {
      mockUsers.findActive.mockResolvedValue(mockPublicUser);
      mockAuthorizationContext.resolveUserContext.mockResolvedValue({
        id: mockPublicUser.id,
        role: mockPublicUser.role,
        activeVendorId: 'vendor-a',
        activeVendorRole: 'STAFF',
        memberships: [{ vendorId: 'vendor-a', role: 'STAFF', status: 'ACTIVE' }],
      });

      const me = await authService.getProfile(mockPublicUser.id);

      expect(me.email).toBe(mockPublicUser.email);
      expect(me.context.activeVendorRole).toBe('STAFF');
    });
  });

  describe('login() & visitor session lifecycle', () => {
    it('thu hồi session visitor và clear visitor cookie khi đăng nhập', async () => {
      mockUsers.authenticate.mockResolvedValue(mockPublicUser);
      mockSessions.issue.mockResolvedValue({
        accessToken: 'access-jwt',
        refreshToken: 'refresh-jwt',
        refreshTtlMs: 604800000,
        user: mockPublicUser,
      });
      mockSessions.issueCsrfToken.mockReturnValue('csrf-val');

      const res = await authService.login(
        { email: mockPublicUser.email, password: 'password123' },
        { userAgent: 'test-agent', ipAddress: '127.0.0.1', isMobile: false },
        'visitor-raw-token-123',
      );

      expect(mockBrowsingSessions.revokeSessionByToken).toHaveBeenCalledWith(
        'visitor-raw-token-123',
      );
      expect(res.clearCookies).toContain('visitor_session');
      expect(res.body.accessToken).toBe('access-jwt');
    });

    it('không gọi revokeSessionByToken nếu không có visitorToken nhưng vẫn dọn visitor cookie', async () => {
      mockUsers.authenticate.mockResolvedValue(mockPublicUser);
      mockSessions.issue.mockResolvedValue({
        accessToken: 'access-jwt',
        refreshToken: 'refresh-jwt',
        refreshTtlMs: 604800000,
        user: mockPublicUser,
      });
      mockSessions.issueCsrfToken.mockReturnValue('csrf-val');

      const res = await authService.login(
        { email: mockPublicUser.email, password: 'password123' },
        { userAgent: 'test-agent', ipAddress: '127.0.0.1', isMobile: false },
      );

      expect(mockBrowsingSessions.revokeSessionByToken).not.toHaveBeenCalled();
      expect(res.clearCookies).toContain('visitor_session');
    });

    it('logout dọn sạch cả refresh token, csrf và visitor cookie', async () => {
      mockSessions.revokeByRefreshToken.mockResolvedValue(undefined);
      mockSessions.revokeAccessToken.mockResolvedValue(undefined);

      const res = await authService.logout('some-refresh-token', {
        id: mockPublicUser.id,
        email: mockPublicUser.email,
        role: mockPublicUser.role,
        jti: 'jti-123',
      });

      expect(res.clearCookies).toEqual(['refresh_token', 'csrf_token', 'visitor_session']);
      expect(mockBrowsingSessions.revokeSessionByToken).not.toHaveBeenCalled();
    });

    it('logout thu hồi browsing session nếu có visitorToken', async () => {
      mockSessions.revokeByRefreshToken.mockResolvedValue(undefined);
      mockSessions.revokeAccessToken.mockResolvedValue(undefined);

      const res = await authService.logout(
        'some-refresh-token',
        {
          id: mockPublicUser.id,
          email: mockPublicUser.email,
          role: mockPublicUser.role,
          jti: 'jti-123',
        },
        'visitor-token-456',
      );

      expect(mockBrowsingSessions.revokeSessionByToken).toHaveBeenCalledWith('visitor-token-456');
      expect(res.clearCookies).toEqual(['refresh_token', 'csrf_token', 'visitor_session']);
    });

    it('logoutAll thu hồi browsing session nếu có visitorToken', async () => {
      mockSessions.revokeEverySession.mockResolvedValue(undefined);
      mockSessions.revokeAccessToken.mockResolvedValue(undefined);

      const res = await authService.logoutAll(
        {
          id: mockPublicUser.id,
          email: mockPublicUser.email,
          role: mockPublicUser.role,
          jti: 'jti-123',
        },
        'visitor-token-789',
      );

      expect(mockBrowsingSessions.revokeSessionByToken).toHaveBeenCalledWith('visitor-token-789');
      expect(res.clearCookies).toEqual(['refresh_token', 'csrf_token', 'visitor_session']);
    });
  });

  describe('OAuth2 exchange & initial password setup (B1)', () => {
    const client = { userAgent: 'test-agent', ipAddress: '127.0.0.1', isMobile: false };

    it('exchangeOAuthCode đổi one-time code thành session và trả redirectTo', async () => {
      mockOAuthService.consumeExchangeCode.mockResolvedValue({
        userId: mockPublicUser.id,
        redirectTo: '/profile/password',
      });
      mockUsers.findActive.mockResolvedValue({ ...mockPublicUser, hasPassword: false });
      mockSessions.issue.mockResolvedValue({
        accessToken: 'oauth-access',
        refreshToken: 'oauth-refresh',
        refreshTtlMs: 604800000,
        user: { ...mockPublicUser, hasPassword: false },
      });
      mockSessions.issueCsrfToken.mockReturnValue('csrf-oauth');

      const res = await authService.exchangeOAuthCode(
        { code: 'valid-exchange-code-123456' },
        client,
        'visitor-tok',
      );

      expect(res.body.accessToken).toBe('oauth-access');
      expect(res.body.user.hasPassword).toBe(false);
      expect(res.body.redirectTo).toBe('/profile/password');
      expect(mockBrowsingSessions.revokeSessionByToken).toHaveBeenCalledWith('visitor-tok');
    });

    it('requestSetPasswordOtp sinh OTP và gửi mail xác thực cho tài khoản chưa có mật khẩu', async () => {
      mockUsers.findPasswordlessActive.mockResolvedValue({ ...mockPublicUser, hasPassword: false });
      mockOtpService.generateSetPasswordOtp.mockResolvedValue('654321');
      mockMailService.sendSetPasswordOtpMail.mockResolvedValue(undefined);

      const res = await authService.requestSetPasswordOtp(mockPublicUser.id);

      expect(mockOtpService.generateSetPasswordOtp).toHaveBeenCalledWith(mockPublicUser.email);
      expect(mockMailService.sendSetPasswordOtpMail).toHaveBeenCalledWith({
        toEmail: mockPublicUser.email,
        recipientName: mockPublicUser.fullName,
        otp: '654321',
        ttlMinutes: 5,
      });
      expect(res.expiresInSeconds).toBe(300);
      expect(res.cooldownSeconds).toBe(60);
    });

    it('setPassword xác thực OTP -> lưu mật khẩu -> thu hồi session cũ -> cấp session mới', async () => {
      const passwordlessUser = { ...mockPublicUser, hasPassword: false };
      const hybridUser = { ...mockPublicUser, hasPassword: true };
      mockUsers.findPasswordlessActive.mockResolvedValue(passwordlessUser);
      mockOtpService.verifySetPasswordOtp.mockResolvedValue(true);
      mockUsers.setInitialPassword.mockResolvedValue(hybridUser);
      mockSessions.revokeEverySession.mockResolvedValue(undefined);
      mockSessions.issue.mockResolvedValue({
        accessToken: 'fresh-access',
        refreshToken: 'fresh-refresh',
        refreshTtlMs: 604800000,
        user: hybridUser,
      });
      mockSessions.issueCsrfToken.mockReturnValue('csrf-fresh');

      const res = await authService.setPassword(
        mockPublicUser.id,
        { otp: '654321', newPassword: 'NewHybridPassword123!' },
        client,
      );

      expect(mockOtpService.verifySetPasswordOtp).toHaveBeenCalledWith(
        passwordlessUser.email,
        '654321',
      );
      expect(mockUsers.setInitialPassword).toHaveBeenCalledWith(
        mockPublicUser.id,
        'NewHybridPassword123!',
        client,
      );
      expect(mockSessions.revokeEverySession).toHaveBeenCalledWith(mockPublicUser.id);
      expect(mockOAuthService.sendInitialPasswordSetNotice).toHaveBeenCalledWith(
        hybridUser.email,
        hybridUser.fullName,
        client,
      );
      expect(res.body.accessToken).toBe('fresh-access');
      expect(res.body.user.hasPassword).toBe(true);
    });
  });
});
