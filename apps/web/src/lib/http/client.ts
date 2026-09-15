let tokenProvider: (() => string | null) | null = null;
let unauthorizedHandler: (() => void) | null = null;
export function setTokenProvider(provider: () => string | null): void {
  tokenProvider = provider;
}
export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

const API_BASE_URL = import.meta.env['VITE_API_URL'] || 'http://localhost:3000';

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Standardized HTTP Client Fetch, automatically attaches Bearer token and HttpOnly credentials
 */
export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { params, headers, ...restOptions } = options;

  let url = `${API_BASE_URL.replace(/\/$/, '')}/${endpoint.replace(/^\//, '')}`;
  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) searchParams.append(key, String(value));
    }
    const queryString = searchParams.toString();
    if (queryString) url += `?${queryString}`;
  }

  const token = tokenProvider ? tokenProvider() : null;

  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has('Content-Type') && !(restOptions.body instanceof FormData)) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...restOptions,
    headers: requestHeaders,
    credentials: 'include', // Attach HttpOnly cookie containing refresh token
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    // Normalize error to RFC 9457 format
    const errorCode = payload?.code || 'UNKNOWN_ERROR';
    const errorMessage = payload?.detail || payload?.message || 'Unknown error, please try again';

    // If token expire (401), remove login session
    if (response.status === 401) {
      unauthorizedHandler?.();
    }

    throw new ApiError(response.status, errorCode, errorMessage, payload?.invalidParams);
  }

  return (payload?.data !== undefined ? payload.data : payload) as T;
}
