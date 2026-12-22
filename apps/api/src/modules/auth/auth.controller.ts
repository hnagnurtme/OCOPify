import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Query,
  Redirect,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle, seconds } from '@nestjs/throttler';

import {
  ApiProblemResponses,
  ClientInfoParam,
  CurrentUser,
  NoEnvelope,
  Public,
  type AuthContext,
  type ClientInfo,
} from '@/common/index.js';
import { VisitorCookie } from '@/modules/browsing-sessions/index.js';

import { AuthCookieInterceptor } from './auth-cookie.interceptor.js';
import {
  ACCESS_TOKEN_SECURITY_SCHEME,
  ApiAuthBodyResponse,
  ApiForgotPasswordResponse,
  ApiMessageResponse,
  ApiOAuthExchangeResponse,
  ApiPublicUserResponse,
  ApiRegisterResponse,
  ApiRequestSetPasswordOtpResponse,
  ApiResendOtpResponse,
  ApiVerifyEmailResponse,
} from './auth.openapi.js';
import { AuthService } from './auth.service.js';
import type {
  AuthBody,
  AuthResult,
  ChangePasswordResponse,
  ForgotPasswordResponse,
  MeBody,
  OAuthExchangeBody,
  OAuthRedirectTarget,
  RegisterResponse,
  RequestSetPasswordOtpResponse,
  ResendOtpResponse,
  ResetPasswordResponse,
  VerifyEmailResponse,
} from './auth.types.js';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  GoogleOAuthCallbackQueryDto,
  GoogleOAuthStartQueryDto,
  LoginDto,
  OAuthExchangeDto,
  RefreshDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  SetPasswordDto,
  VerifyEmailDto,
} from './dto/index.js';
import { OAuthStateCookie } from './oauth-state.decorator.js';
import { RefreshCookie } from './refresh-token.decorator.js';

const LOGIN_LIMIT = 5;
const REFRESH_LIMIT = 30;
const WINDOW_SECONDS = 60;
const OTP_LIMIT = 5;
const REGISTER_LIMIT = 5;
const OAUTH_REDIRECT_LIMIT = 20;
const OAUTH_EXCHANGE_LIMIT = 10;

const {
  UNAUTHORIZED,
  FORBIDDEN,
  UNPROCESSABLE_ENTITY,
  TOO_MANY_REQUESTS,
  CONFLICT,
  BAD_REQUEST,
  NOT_FOUND,
} = HttpStatus;

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
@UseInterceptors(AuthCookieInterceptor)
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: LOGIN_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Exchange credentials for a token pair' })
  @ApiBody({ type: LoginDto })
  @ApiAuthBodyResponse('Authenticated')
  @ApiProblemResponses(FORBIDDEN, UNAUTHORIZED, UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  login(
    @Body() dto: LoginDto,
    @ClientInfoParam() client: ClientInfo,
    @VisitorCookie() visitorToken?: string,
  ): Promise<AuthResult<AuthBody>> {
    return this.auth.login(dto, client, visitorToken);
  }

  @Get('oauth/google')
  @Public()
  @NoEnvelope()
  @Redirect()
  @Throttle({ default: { limit: OAUTH_REDIRECT_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Initiate Google OAuth2 authorization code flow with PKCE' })
  @ApiResponse({ status: HttpStatus.FOUND, description: 'Redirect to Google OAuth consent screen' })
  @ApiProblemResponses(UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  initiateGoogleOAuth(
    @Query() query: GoogleOAuthStartQueryDto,
  ): Promise<AuthResult<OAuthRedirectTarget>> {
    return this.auth.initiateGoogleOAuth(query.redirectTo, query.appRedirectUri);
  }

  @Get('oauth/google/callback')
  @Public()
  @NoEnvelope()
  @Redirect()
  @Throttle({ default: { limit: OAUTH_REDIRECT_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Handle Google OAuth2 callback and issue a one-time exchange code' })
  @ApiResponse({
    status: HttpStatus.FOUND,
    description: 'Redirect back to SPA OAuth callback with a one-time exchange code or error',
  })
  @ApiProblemResponses(TOO_MANY_REQUESTS)
  googleOAuthCallback(
    @Query() query: GoogleOAuthCallbackQueryDto,
    @OAuthStateCookie() cookieStateHash: string | undefined,
    @ClientInfoParam() client: ClientInfo,
  ): Promise<AuthResult<OAuthRedirectTarget>> {
    return this.auth.handleGoogleOAuthCallback(query, cookieStateHash, client);
  }

  @Post('oauth/exchange')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: OAUTH_EXCHANGE_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Exchange a one-time OAuth2 code for a session token pair' })
  @ApiBody({ type: OAuthExchangeDto })
  @ApiOAuthExchangeResponse('Authenticated via OAuth2')
  @ApiProblemResponses(UNAUTHORIZED, FORBIDDEN, UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  exchangeOAuthCode(
    @Body() dto: OAuthExchangeDto,
    @ClientInfoParam() client: ClientInfo,
    @VisitorCookie() visitorToken?: string,
  ): Promise<AuthResult<OAuthExchangeBody>> {
    return this.auth.exchangeOAuthCode(dto, client, visitorToken);
  }

  @Post('register')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: REGISTER_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Register a new customer account and send verification OTP email' })
  @ApiBody({ type: RegisterDto })
  @ApiRegisterResponse('OTP verification code sent to email')
  @ApiProblemResponses(CONFLICT, UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  register(@Body() dto: RegisterDto): Promise<RegisterResponse> {
    return this.auth.register(dto);
  }

  @Post('verify-email')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: OTP_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Verify 6-digit OTP code and activate account' })
  @ApiBody({ type: VerifyEmailDto })
  @ApiVerifyEmailResponse('Account activated successfully')
  @ApiProblemResponses(BAD_REQUEST, CONFLICT, UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  verifyEmail(@Body() dto: VerifyEmailDto): Promise<VerifyEmailResponse> {
    return this.auth.verifyEmail(dto);
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: REFRESH_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Rotate a refresh token for a new pair' })
  @ApiBody({ type: RefreshDto })
  @ApiAuthBodyResponse('Rotated')
  @ApiProblemResponses(UNAUTHORIZED, FORBIDDEN, UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  refresh(
    @Body() dto: RefreshDto,
    @RefreshCookie() cookieToken: string | undefined,
    @ClientInfoParam() client: ClientInfo,
  ): Promise<AuthResult<AuthBody>> {
    return this.auth.refresh(dto.refreshToken ?? cookieToken, client);
  }

  @Post('resend-otp')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: OTP_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Resend verification OTP email (subject to 60s cooldown)' })
  @ApiBody({ type: ResendOtpDto })
  @ApiResendOtpResponse('New OTP sent to email')
  @ApiProblemResponses(NOT_FOUND, CONFLICT, UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  resendOtp(@Body() dto: ResendOtpDto): Promise<ResendOtpResponse> {
    return this.auth.resendOtp(dto);
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: OTP_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Request password reset OTP via email' })
  @ApiBody({ type: ForgotPasswordDto })
  @ApiForgotPasswordResponse('Password reset code sent')
  @ApiProblemResponses(UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<ForgotPasswordResponse> {
    return this.auth.forgotPassword(dto);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: OTP_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiOperation({ summary: 'Reset password using OTP code' })
  @ApiBody({ type: ResetPasswordDto })
  @ApiMessageResponse('Password reset successful')
  @ApiProblemResponses(BAD_REQUEST, NOT_FOUND, UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  resetPassword(@Body() dto: ResetPasswordDto): Promise<ResetPasswordResponse> {
    return this.auth.resetPassword(dto);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth(ACCESS_TOKEN_SECURITY_SCHEME)
  @ApiOperation({ summary: 'Change password for currently authenticated user' })
  @ApiBody({ type: ChangePasswordDto })
  @ApiMessageResponse('Password changed successfully')
  @ApiProblemResponses(UNAUTHORIZED, FORBIDDEN, UNPROCESSABLE_ENTITY)
  changePassword(
    @CurrentUser() actor: AuthContext,
    @Body() dto: ChangePasswordDto,
  ): Promise<ChangePasswordResponse> {
    return this.auth.changePassword(actor.id, dto);
  }

  @Post('set-password/request-otp')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: OTP_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiBearerAuth(ACCESS_TOKEN_SECURITY_SCHEME)
  @ApiOperation({
    summary:
      'Request an email OTP to authorize setting an initial password on an OAuth-only account',
  })
  @ApiRequestSetPasswordOtpResponse('Verification code sent to email')
  @ApiProblemResponses(UNAUTHORIZED, CONFLICT, TOO_MANY_REQUESTS)
  requestSetPasswordOtp(@CurrentUser() actor: AuthContext): Promise<RequestSetPasswordOtpResponse> {
    return this.auth.requestSetPasswordOtp(actor.id);
  }

  @Post('set-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: OTP_LIMIT, ttl: seconds(WINDOW_SECONDS) } })
  @ApiBearerAuth(ACCESS_TOKEN_SECURITY_SCHEME)
  @ApiOperation({ summary: 'Set an initial password on an OAuth-only account using email OTP' })
  @ApiBody({ type: SetPasswordDto })
  @ApiAuthBodyResponse('Initial password set and fresh session issued')
  @ApiProblemResponses(BAD_REQUEST, UNAUTHORIZED, CONFLICT, UNPROCESSABLE_ENTITY, TOO_MANY_REQUESTS)
  setPassword(
    @CurrentUser() actor: AuthContext,
    @Body() dto: SetPasswordDto,
    @ClientInfoParam() client: ClientInfo,
  ): Promise<AuthResult<AuthBody>> {
    return this.auth.setPassword(actor.id, dto, client);
  }

  @Post('logout')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke the current login' })
  @ApiBody({ type: RefreshDto })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Session revoked' })
  @ApiProblemResponses(FORBIDDEN, UNPROCESSABLE_ENTITY)
  logout(
    @Body() dto: RefreshDto,
    @RefreshCookie() cookieToken: string | undefined,
    @CurrentUser() actor: AuthContext | undefined,
    @VisitorCookie() visitorToken?: string,
  ): Promise<AuthResult<null>> {
    return this.auth.logout(dto.refreshToken ?? cookieToken, actor, visitorToken);
  }

  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth(ACCESS_TOKEN_SECURITY_SCHEME)
  @ApiOperation({ summary: 'Revoke every login of the current user' })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'All sessions revoked' })
  @ApiProblemResponses(UNAUTHORIZED, FORBIDDEN)
  logoutAll(
    @CurrentUser() actor: AuthContext,
    @VisitorCookie() visitorToken?: string,
  ): Promise<AuthResult<null>> {
    return this.auth.logoutAll(actor, visitorToken);
  }

  @Get('me')
  @ApiBearerAuth(ACCESS_TOKEN_SECURITY_SCHEME)
  @ApiOperation({ summary: 'The currently authenticated user' })
  @ApiPublicUserResponse('The caller')
  @ApiProblemResponses(UNAUTHORIZED)
  me(@CurrentUser() actor: AuthContext): Promise<MeBody> {
    return this.auth.getProfile(actor.id);
  }
}
