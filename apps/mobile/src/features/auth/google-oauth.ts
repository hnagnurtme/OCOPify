import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { getApiBaseUrl } from '@/services/api-client';
import type { AuthSession } from '@/services/auth';
import { exchangeOAuthCode } from '@/services/auth';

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

/**
 * Runs the API's server-side Google OAuth flow in an auth browser session.
 *
 * The API redirects back to this app's deep link with a one-time exchange
 * code, which is swapped for a session the same way the web SPA does it.
 * Returns `null` when the user closes the browser without finishing.
 */
export async function signInWithGoogle(): Promise<AuthSession | null> {
  const appRedirectUri = Linking.createURL('login');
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
