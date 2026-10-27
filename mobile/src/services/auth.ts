import { ApiError, apiRequest, isRecord } from './api-client';

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  vendorId?: string;
  avatarUrl?: string | null;
};

export type AuthSession = {
  accessToken: string;
  refreshToken?: string;
  user: AuthUser;
};

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ApiError(`Thông tin đăng nhập trả về thiếu ${field}.`);
  }
  return value;
}

function parseAuthSession(payload: unknown): AuthSession {
  if (!isRecord(payload) || !isRecord(payload['data'])) {
    throw new ApiError('Máy chủ trả về thông tin đăng nhập không hợp lệ.');
  }

  const data = payload['data'];
  const userValue = data['user'];
  if (!isRecord(userValue)) {
    throw new ApiError('Máy chủ không trả về thông tin người dùng.');
  }

  const vendorIdValue = userValue['vendorId'];
  if (vendorIdValue !== undefined && typeof vendorIdValue !== 'string') {
    throw new ApiError('Mã gian hàng trong thông tin đăng nhập không hợp lệ.');
  }

  const avatarUrlValue = userValue['avatarUrl'];
  if (avatarUrlValue !== undefined && avatarUrlValue !== null && typeof avatarUrlValue !== 'string') {
    throw new ApiError('Ảnh đại diện trong thông tin đăng nhập không hợp lệ.');
  }

  const refreshTokenValue = data['refreshToken'];
  if (refreshTokenValue !== undefined && typeof refreshTokenValue !== 'string') {
    throw new ApiError('Refresh token trong thông tin đăng nhập không hợp lệ.');
  }

  return {
    accessToken: requireString(data['accessToken'], 'accessToken'),
    refreshToken: refreshTokenValue,
    user: {
      id: requireString(userValue['id'], 'user.id'),
      email: requireString(userValue['email'], 'user.email'),
      fullName: requireString(userValue['fullName'], 'user.fullName'),
      role: requireString(userValue['role'], 'user.role'),
      vendorId: vendorIdValue,
      avatarUrl: avatarUrlValue,
    },
  };
}

export async function loginWithPassword(email: string, password: string): Promise<AuthSession> {
  return parseAuthSession(
    await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  );
}

export async function loginWithGoogleIdToken(idToken: string): Promise<AuthSession> {
  return parseAuthSession(
    await apiRequest('/auth/google', {
      method: 'POST',
      body: { idToken },
    }),
  );
}
