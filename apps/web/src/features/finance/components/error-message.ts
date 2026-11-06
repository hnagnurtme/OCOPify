import type { ApiError } from '@/lib/http/client';

/**
 * The server's Vietnamese `detail` when it sent one (a 409 explains which
 * rule refused), else the caller's generic line.
 */
export function messageOf(error: ApiError | null, fallback: string): string {
  if (error === null) return fallback;
  return error.message !== '' && error.message !== 'Unknown error occurred'
    ? error.message
    : fallback;
}
