import type { paths } from '@repo/api-contract';

import { env } from '@/config/env';

import type { ApiRequestBody, ApiResponseData, Rfc9457ProblemDetails } from './types';

export const HTTP_STATUS = {
  OK: 200,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  UNPROCESSABLE_ENTITY: 422,
} as const;

const REQUEST_TIMEOUT_MS = 10_000;

type HeadersInit = ConstructorParameters<typeof Headers>[0];

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

export interface ApiErrorOptions {
  details?: Rfc9457ProblemDetails | undefined;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Rfc9457ProblemDetails | undefined;

  constructor(
    message: string,
    options: {
      status: number;
      code: string;
      details?: Rfc9457ProblemDetails | undefined;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
  }
}

let tokenProvider: (() => string | null) | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setTokenProvider(provider: () => string | null): void {
  tokenProvider = provider;
}

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

function buildUrl(
  endpoint: string,
  params?: Record<string, string | number | boolean | undefined>,
): string {
  const baseUrl = env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  let url = `${baseUrl}${cleanEndpoint}`;

  if (params) {
    const queryParts: string[] = [];
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        queryParts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
      }
    }
    if (queryParts.length > 0) {
      url += `?${queryParts.join('&')}`;
    }
  }
  return url;
}

function buildHeaders(headers?: HeadersInit, method?: string): Headers {
  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  requestHeaders.set('x-client-type', 'mobile');
  requestHeaders.set('x-app-env', env.EXPO_PUBLIC_APP_ENV);

  const token = tokenProvider ? tokenProvider() : null;
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  if (method === 'GET') {
    requestHeaders.set('Accept', 'application/json');
  }

  return requestHeaders;
}

async function parsePayload(response: Response): Promise<unknown> {
  if (response.status === HTTP_STATUS.NO_CONTENT) {
    return undefined;
  }
  return response.json().catch(() => null);
}

function handleError(status: number, payload: unknown): never {
  const problem = (payload ?? {}) as Rfc9457ProblemDetails;
  const errorCode = problem.code ?? 'UNKNOWN_ERROR';
  const errorMessage = problem.detail ?? problem.title ?? 'Unknown error occurred';

  if (status === HTTP_STATUS.UNAUTHORIZED) {
    const handler = unauthorizedHandler;
    if (handler) {
      handler();
    }
  }

  throw new ApiError(errorMessage, {
    status,
    code: errorCode,
    details: problem,
  });
}

async function requestWithTimeout(url: string, fetchOptions: RequestInit): Promise<Response> {
  const abortController = new AbortController();

  const timer = setTimeout(() => {
    abortController.abort();
  }, REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, {
      ...fetchOptions,
      signal: abortController.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function rawRequest<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { params, headers, body, ...restOptions } = options;
  const url = buildUrl(endpoint, params);
  const requestHeaders = buildHeaders(headers, restOptions.method);

  const fetchOptions: RequestInit = {
    ...restOptions,
    headers: requestHeaders,
  };
  if (body !== undefined) {
    fetchOptions.body = body;
  }

  const response = await requestWithTimeout(url, fetchOptions);

  const payload = await parsePayload(response);

  if (!response.ok) {
    handleError(response.status, payload);
  }

  const result = payload as { data?: T } | T;
  if (result && typeof result === 'object' && 'data' in result && result.data !== undefined) {
    return result.data;
  }
  return result as T;
}

export const apiClient = {
  get: <P extends keyof paths>(
    endpoint: P,
    options?: RequestOptions,
  ): Promise<ApiResponseData<P, 'get'>> =>
    rawRequest<ApiResponseData<P, 'get'>>(endpoint, { ...options, method: 'GET' }),

  post: <P extends keyof paths>(
    endpoint: P,
    body?: ApiRequestBody<P, 'post'>,
    options?: RequestOptions,
  ): Promise<ApiResponseData<P, 'post'>> =>
    rawRequest<ApiResponseData<P, 'post'>>(endpoint, {
      ...options,
      method: 'POST',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),

  put: <P extends keyof paths>(
    endpoint: P,
    body?: ApiRequestBody<P, 'put'>,
    options?: RequestOptions,
  ): Promise<ApiResponseData<P, 'put'>> =>
    rawRequest<ApiResponseData<P, 'put'>>(endpoint, {
      ...options,
      method: 'PUT',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),

  delete: <P extends keyof paths>(
    endpoint: P,
    options?: RequestOptions,
  ): Promise<ApiResponseData<P, 'delete'>> =>
    rawRequest<ApiResponseData<P, 'delete'>>(endpoint, { ...options, method: 'DELETE' }),
};
