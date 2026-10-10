export type AuthorizationParseResult =
  | { status: 'absent' }
  | { status: 'malformed'; error: string }
  | { status: 'bearer'; token: string };

const BEARER_SCHEME = 'bearer';

/**
 * Phân tích Authorization header theo chuẩn RFC 9110 §11.1 và RFC 6750 §2.1.
 *
 * Quy tắc:
 * 1. Không có header (undefined) -> status: 'absent'. Chuỗi rỗng -> status: 'malformed'.
 * 2. Tên scheme không phân biệt hoa thường theo RFC 9110 §11.1 (Bearer, bearer, BEARER).
 * 3. Chuỗi token giữ nguyên tính phân biệt hoa thường, được loại bỏ khoảng trắng thừa đầu/cuối.
 * 4. Hỗ trợ 1 hoặc nhiều ký tự khoảng trắng giữa scheme và token (RFC 9110).
 * 5. Nếu scheme không phải 'bearer' -> status: 'malformed' (Unsupported authorization scheme).
 * 6. Nếu scheme là 'bearer' nhưng thiếu token -> status: 'malformed' (Missing bearer token).
 */
export function parseAuthorizationHeader(
  rawHeader: string | string[] | undefined,
): AuthorizationParseResult {
  if (rawHeader === undefined) {
    return { status: 'absent' };
  }

  const header = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (header === undefined) {
    return { status: 'absent' };
  }

  const trimmed = header.trim();
  if (trimmed.length === 0) {
    return { status: 'malformed', error: 'Empty authorization header' };
  }

  const firstSpaceIndex = trimmed.search(/\s/);
  if (firstSpaceIndex === -1) {
    const scheme = trimmed.toLowerCase();
    if (scheme === BEARER_SCHEME) {
      return { status: 'malformed', error: 'Missing bearer token' };
    }
    return { status: 'malformed', error: 'Malformed authorization header' };
  }

  const scheme = trimmed.slice(0, firstSpaceIndex).toLowerCase();
  const rest = trimmed.slice(firstSpaceIndex).trim();

  if (scheme !== BEARER_SCHEME) {
    return { status: 'malformed', error: 'Unsupported authorization scheme' };
  }

  if (rest.length === 0) {
    return { status: 'malformed', error: 'Missing bearer token' };
  }

  return { status: 'bearer', token: rest };
}
