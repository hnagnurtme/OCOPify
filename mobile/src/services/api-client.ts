export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  accessToken?: string;
  body?: unknown;
  headers?: Record<string, string>;
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
};

type AccessTokenProvider = () => string | null;
type RefreshSessionHandler = () => Promise<string | null>;

const REQUEST_TIMEOUT_MS = 10_000;
let accessTokenProvider: AccessTokenProvider | undefined;
type UnauthorizedHandler = (failedToken: string | null) => void;
let unauthorizedHandler: UnauthorizedHandler | undefined;
let refreshSessionHandler: RefreshSessionHandler | undefined;
let activeRefreshPromise: Promise<string | null> | null = null;

export function setAccessTokenProvider(provider: AccessTokenProvider): void {
  accessTokenProvider = provider;
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler): void {
  unauthorizedHandler = handler;
}

export function setRefreshSessionHandler(handler: RefreshSessionHandler): void {
  refreshSessionHandler = handler;
}

function isAuthBypassPath(normalizedPath: string): boolean {
  return (
    normalizedPath.startsWith('/auth/login') ||
    normalizedPath.startsWith('/auth/register') ||
    normalizedPath.startsWith('/auth/refresh') ||
    normalizedPath.startsWith('/auth/google')
  );
}

async function tryRefreshAccessToken(): Promise<string | null> {
  if (!refreshSessionHandler) {
    return null;
  }
  if (!activeRefreshPromise) {
    activeRefreshPromise = refreshSessionHandler().finally(() => {
      activeRefreshPromise = null;
    });
  }
  return activeRefreshPromise;
}

function errorMessage(payload: unknown, status: number, statusText: string): string {
  if (isRecord(payload)) {
    const detail = payload['detail'];
    const title = payload['title'];
    const message = payload['message'];

    if (typeof detail === 'string' && detail.length > 0) {
      return detail;
    }
    if (typeof message === 'string' && message.length > 0) {
      return message;
    }
    if (typeof title === 'string' && title.length > 0) {
      return title;
    }
  }

  return statusText || `Yêu cầu thất bại (HTTP ${status}).`;
}

const DEFAULT_PRODUCTION_API_URL = 'https://api.trunganh.tech/api/v1';

export function getApiBaseUrl(): string {
  const configuredBaseUrl = process.env.EXPO_PUBLIC_API_URL || DEFAULT_PRODUCTION_API_URL;
  const trimmedUrl = configuredBaseUrl.replace(/\/+$/, '');
  return trimmedUrl.endsWith('/api/v1')
    ? trimmedUrl
    : trimmedUrl.endsWith('/api')
      ? `${trimmedUrl}/v1`
      : `${trimmedUrl}/api/v1`;
}

export function getApiOrigin(): string {
  return getApiBaseUrl().replace(/\/api\/v1$/, '');
}

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  const origin = getApiOrigin();
  return trimmed.startsWith('/') ? `${origin}${trimmed}` : `${origin}/${trimmed}`;
}

export async function apiRequest<T = unknown>(
  path: string,
  { accessToken, body, headers: customHeaders, method = 'GET' }: RequestOptions = {},
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const normalizedPath = path.startsWith('/api/v1/')
    ? path.slice('/api/v1'.length)
    : path.startsWith('/api/')
      ? path.slice('/api'.length)
      : path.startsWith('/')
        ? path
        : `/${path}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-client-type': 'mobile',
    ...customHeaders,
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  const bearerToken = accessToken ?? accessTokenProvider?.();
  let requestToken = bearerToken ?? null;
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  try {
    if (__DEV__ && ['/auth/login', '/auth/register', '/auth/google'].includes(normalizedPath)) {
      console.log('Calling API:', baseUrl);
    }

    let response = await fetch(`${baseUrl}${normalizedPath}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    if (
      response.status === 401 &&
      !accessToken &&
      !isAuthBypassPath(normalizedPath) &&
      refreshSessionHandler
    ) {
      const refreshedToken = await tryRefreshAccessToken();
      if (refreshedToken) {
        requestToken = refreshedToken;
        headers.Authorization = `Bearer ${refreshedToken}`;
        response = await fetch(`${baseUrl}${normalizedPath}`, {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
          signal: controller.signal,
        });
      }
    }

    const responseText = await response.text();
    let payload: unknown;

    if (responseText.length > 0) {
      try {
        payload = JSON.parse(responseText);
      } catch (error: unknown) {
        if (error instanceof SyntaxError) {
          throw new ApiError('Máy chủ trả về dữ liệu không hợp lệ.', response.status);
        }
        throw error;
      }
    }

    if (!response.ok) {
      if (response.status === 401 && !isAuthBypassPath(normalizedPath)) {
        unauthorizedHandler?.(requestToken);
      }
      throw new ApiError(
        errorMessage(payload, response.status, response.statusText),
        response.status,
      );
    }

    return payload as T;
  } catch (error: unknown) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('Kết nối quá thời gian chờ. Vui lòng thử lại.');
    }

    if (error instanceof TypeError) {
      throw new ApiError('Không thể kết nối máy chủ. Hãy kiểm tra mạng và địa chỉ API.');
    }

    if (error instanceof Error) {
      throw new ApiError(error.message);
    }

    throw new ApiError('Đã xảy ra lỗi không xác định khi gọi máy chủ.');
  } finally {
    clearTimeout(timeout);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
