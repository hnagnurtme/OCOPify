import type { paths } from '@repo/api-contract';

import { env } from '@/config/env';

import type { ApiRequestBody, ApiResponseData, InvalidParam, Rfc9457ProblemDetails } from './types';

let tokenProvider: (() => string | null) | null = null;
let unauthorizedHandler: (() => void) | null = null;

const CSRF_COOKIE_NAME = 'csrf_token';
const CSRF_HEADER_NAME = 'x-csrf-token';
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function setTokenProvider(provider: () => string | null): void {
  tokenProvider = provider;
}

export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

export const HTTP_STATUS = {
  OK: 200,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  UNPROCESSABLE_ENTITY: 422,
} as const;

export interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

export interface ApiErrorOptions {
  invalidParams?: InvalidParam[];
  details?: Rfc9457ProblemDetails;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly invalidParams?: InvalidParam[] | undefined;
  public readonly details?: Rfc9457ProblemDetails | undefined;

  constructor(
    message: string,
    options: {
      status: number;
      code: string;
      invalidParams?: InvalidParam[] | undefined;
      details?: Rfc9457ProblemDetails | undefined;
    },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options.status;
    this.code = options.code;
    this.invalidParams = options.invalidParams;
    this.details = options.details;
  }
}

function buildUrl(
  endpoint: string,
  params?: Record<string, string | number | boolean | undefined>,
): string {
  const baseUrl = env.VITE_API_URL.replace(/\/$/, '');
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  let url = `${baseUrl}${cleanEndpoint}`;

  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    }
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }
  return url;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;

  const encodedName = `${encodeURIComponent(name)}=`;
  const cookie = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(encodedName) || entry.startsWith(`${name}=`));

  if (cookie === undefined) return null;

  const separatorIndex = cookie.indexOf('=');
  const value = separatorIndex === -1 ? '' : cookie.slice(separatorIndex + 1);
  return decodeURIComponent(value);
}

function isUnsafeMethod(method: string | undefined): boolean {
  return UNSAFE_METHODS.has((method ?? 'GET').toUpperCase());
}

function buildHeaders(headers?: HeadersInit, isFormData = false, method?: string): Headers {
  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has('Content-Type') && !isFormData) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  if (isUnsafeMethod(method) && !requestHeaders.has(CSRF_HEADER_NAME)) {
    const csrfToken = readCookie(CSRF_COOKIE_NAME);
    if (csrfToken !== null) {
      requestHeaders.set(CSRF_HEADER_NAME, csrfToken);
    }
  }

  const token = tokenProvider ? tokenProvider() : null;
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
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
    unauthorizedHandler?.();
  }

  throw new ApiError(errorMessage, {
    status,
    code: errorCode,
    invalidParams: problem.invalidParams,
    details: problem,
  });
}

export async function rawRequest<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { params, headers, body, ...restOptions } = options;
  const url = buildUrl(endpoint, params);
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const requestHeaders = buildHeaders(headers, isFormData, restOptions.method);

  const fetchOptions: RequestInit = {
    ...restOptions,
    headers: requestHeaders,
    credentials: 'include',
  };
  if (body !== undefined) {
    fetchOptions.body = body;
  }

  const response = await fetch(url, fetchOptions);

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
