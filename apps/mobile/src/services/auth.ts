import { ApiError, apiRequest, isRecord } from './api-client';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  vendorId?: string | undefined;
  avatarUrl?: string | null | undefined;
}

export interface AuthSession {
  accessToken: string;
  refreshToken?: string | undefined;
  user: AuthUser;
}

export interface RegistrationChallenge {
  email: string;
  message: string;
  expiresInSeconds: number;
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new ApiError(`Thông tin đăng nhập trả về thiếu ${field}.`);
  }
  return value;
}

function requireData(payload: unknown): Record<string, unknown> {
  if (!isRecord(payload) || !isRecord(payload['data'])) {
    throw new ApiError('Máy chủ trả về dữ liệu xác thực không hợp lệ.');
  }
  return payload['data'];
}

export function parseAuthUser(value: unknown): AuthUser {
  if (!isRecord(value)) {
    throw new ApiError('Máy chủ không trả về thông tin người dùng.');
  }

  const vendorIdValue = value['vendorId'];
  if (vendorIdValue !== undefined && vendorIdValue !== null && typeof vendorIdValue !== 'string') {
    throw new ApiError('Mã gian hàng trong thông tin đăng nhập không hợp lệ.');
  }

  const avatarUrlValue = value['avatarUrl'];
  if (
    avatarUrlValue !== undefined &&
    avatarUrlValue !== null &&
    typeof avatarUrlValue !== 'string'
  ) {
    throw new ApiError('Ảnh đại diện trong thông tin đăng nhập không hợp lệ.');
  }

  return {
    id: requireString(value['id'], 'user.id'),
    email: requireString(value['email'], 'user.email'),
    fullName: requireString(value['fullName'], 'user.fullName'),
    role: requireString(value['role'], 'user.role'),
    vendorId: vendorIdValue ?? undefined,
    avatarUrl: avatarUrlValue,
  };
}

function parseAuthSession(payload: unknown): AuthSession {
  const data = requireData(payload);
  const refreshTokenValue = data['refreshToken'];
  if (refreshTokenValue !== undefined && typeof refreshTokenValue !== 'string') {
    throw new ApiError('Refresh token trong thông tin đăng nhập không hợp lệ.');
  }

  return {
    accessToken: requireString(data['accessToken'], 'accessToken'),
    refreshToken: refreshTokenValue,
    user: parseAuthUser(data['user']),
  };
}

export async function registerWithPassword(input: {
  fullName: string;
  email: string;
  password: string;
}): Promise<RegistrationChallenge> {
  const data = requireData(
    await apiRequest('/auth/register', {
      method: 'POST',
      body: { ...input, agreeTerms: true },
    }),
  );
  const expiresInSeconds = data['expiresInSeconds'];
  if (typeof expiresInSeconds !== 'number' || expiresInSeconds <= 0) {
    throw new ApiError('Thời hạn mã xác minh do máy chủ trả về không hợp lệ.');
  }

  return {
    email: requireString(data['email'], 'email'),
    message: requireString(data['message'], 'message'),
    expiresInSeconds,
  };
}

export async function verifyEmail(email: string, otp: string): Promise<void> {
  const data = requireData(
    await apiRequest('/auth/verify-email', {
      method: 'POST',
      body: { email, otp },
    }),
  );
  parseAuthUser(data['user']);
  requireString(data['message'], 'message');
}

export async function loginWithPassword(email: string, password: string): Promise<AuthSession> {
  return parseAuthSession(
    await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  );
}

export async function exchangeOAuthCode(code: string): Promise<AuthSession> {
  return parseAuthSession(
    await apiRequest('/auth/oauth/exchange', {
      method: 'POST',
      body: { code },
    }),
  );
}

export async function refreshAuthSession(refreshToken: string): Promise<AuthSession> {
  return parseAuthSession(
    await apiRequest('/auth/refresh', {
      method: 'POST',
      body: { refreshToken },
    }),
  );
}
