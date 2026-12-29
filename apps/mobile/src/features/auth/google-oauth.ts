import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { getApiBaseUrl } from '@/services/api-client';
import type { AuthSession } from '@/services/auth';
import { exchangeOAuthCode } from '@/services/auth';

const DEFAULT_APP_SCHEME = 'ocopify';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  cancelled: 'Bạn đã huỷ đăng nhập bằng Google.',
  not_configured: 'Máy chủ chưa bật đăng nhập Google. Vui lòng dùng email và mật khẩu.',
  state_invalid: 'Phiên đăng nhập Google đã hết hạn. Vui lòng thử lại.',
  email_not_verified: 'Email Google của bạn chưa được xác minh.',
  account_disabled: 'Tài khoản này đã bị khoá.',
  admin_auto_link_denied:
    'Tài khoản quản trị không thể đăng nhập bằng Google. Vui lòng dùng email và mật khẩu.',
  provider_error: 'Google không xác thực được tài khoản. Vui lòng thử lại.',
};

const FALLBACK_MESSAGE = 'Đăng nhập bằng Google không thành công. Vui lòng thử lại.';

function resolveAppScheme(): string {
  const configured = Constants.expoConfig?.scheme;
  if (typeof configured === 'string' && configured.length > 0) {
    return configured;
  }
  if (Array.isArray(configured)) {
    const first = configured[0];
    if (typeof first === 'string' && first.length > 0) {
      return first;
    }
  }
  return DEFAULT_APP_SCHEME;
}

/**
 * Resolves the deep-link callback URI passed to `GET /api/v1/auth/oauth/google`.
 *
 * On iOS, `ASWebAuthenticationSession` intercepts `callbackURLScheme` inside the
 * system auth sheet even when running in Expo Go, so using the allowlisted custom
 * scheme (`ocopify://login`) works in Expo Go, iOS Simulator, and standalone builds
 * without exposing an `exp://` redirect prefix on production.
 *
 * On Android, Chrome Custom Tabs returns via an Intent filter, so we keep
 * `Linking.createURL('login')` (`ocopify://login` in native builds; `exp://...` in Expo Go).
 */
export function resolveGoogleAppRedirectUri(): string {
  if (Platform.OS === 'ios') {
    return `${resolveAppScheme()}://login`;
  }
  return Linking.createURL('login');
}

/**
 * Runs the API's server-side Google OAuth flow in an auth browser session.
 *
 * The API redirects back to this app's deep link with a one-time exchange
 * code, which is swapped for a session the same way the web SPA does it.
 * Returns `null` when the user closes the browser without finishing.
 */
export async function signInWithGoogle(): Promise<AuthSession | null> {
  const appRedirectUri = resolveGoogleAppRedirectUri();
  const startUrl = new URL(`${getApiBaseUrl()}/auth/oauth/google`);
  startUrl.searchParams.set('appRedirectUri', appRedirectUri);

  const result = await WebBrowser.openAuthSessionAsync(startUrl.toString(), appRedirectUri);
  if (result.type !== 'success') {
    return null;
  }

  const { queryParams } = Linking.parse(result.url);
  const oauthError = queryParams?.['oauthError'];
  if (typeof oauthError === 'string') {
    if (oauthError === 'cancelled') return null;
    throw new Error(OAUTH_ERROR_MESSAGES[oauthError] ?? FALLBACK_MESSAGE);
  }

  const code = queryParams?.['code'];
  if (typeof code !== 'string' || code.length === 0) {
    throw new Error(FALLBACK_MESSAGE);
  }

  return exchangeOAuthCode(code);
}
