import { guestSession } from '@/lib/storage/guest-session';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  accessToken?: string;
  body?: unknown;
  method?: 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT';
};

const REQUEST_TIMEOUT_MS = 10_000;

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

export async function apiRequest(path: string, options: RequestOptions = {}): Promise<unknown> {
  let sessionId: string;
  try {
    sessionId = await guestSession.getId();
  } catch {
    throw new ApiError('Không thể lưu phiên giỏ hàng trên thiết bị. Vui lòng thử lại.');
  }
  try {
    return await sendApiRequest(path, options, sessionId);
  } catch (error: unknown) {
    if (
      !options.accessToken &&
      (path === '/cart' || path.startsWith('/cart/')) &&
      error instanceof ApiError &&
      error.status === 410 &&
      (error.code === 'BROWSING_SESSION_EXPIRED' || error.code === 'BROWSING_SESSION_REVOKED')
    ) {
      const renewedId = await guestSession.renewId(sessionId);
      return sendApiRequest(path, options, renewedId);
    }
    throw error;
  }
}

async function sendApiRequest(
  path: string,
  { accessToken, body, method = 'GET' }: RequestOptions,
  sessionId: string,
): Promise<unknown> {
  const configuredBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
  if (!configuredBaseUrl) {
    throw new ApiError('Chưa cấu hình EXPO_PUBLIC_API_BASE_URL trong file .env.');
  }

  const baseUrl = configuredBaseUrl.replace(/\/+$/, '');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-client-type': 'mobile',
    'X-Session-Id': sessionId,
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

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
      const code =
        isRecord(payload) && typeof payload['code'] === 'string' ? payload['code'] : undefined;
      throw new ApiError(
        errorMessage(payload, response.status, response.statusText),
        response.status,
        code,
      );
    }

    return payload;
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
