import type { ClsStore } from 'nestjs-cls';

import type { AuthContext } from '@/common/index.js';

/**
 * Keys in the request-scoped CLS (AsyncLocalStorage) namespace.
 *
 * Constants rather than inline strings because a typo in `cls.get` returns
 * `undefined` instead of failing — and a missing access context is exactly the
 * condition that must never pass silently.
 */
export const CLS_KEYS = {
  accessContext: 'accessContext',
  authContext: 'authContext',
  userId: 'userId',
  vendorId: 'vendorId',
  traceId: 'traceId',
} as const;

/**
 * The access mode every transaction must declare. There is no default: an
 * unset `app.access_mode` makes every branch of every RLS policy false, so the
 * query returns zero rows instead of leaking across vendors
 * (docs/02-backend-core-va-drizzle-rls.md 2.2).
 *
 * A discriminated union rather than `{ accessMode, vendorId? }` so 'vendor'
 * cannot be requested without a vendor, and 'admin' cannot be requested
 * without saying why.
 */
export type AccessContext =
  | { accessMode: 'vendor'; vendorId: string }
  | { accessMode: 'customer'; userId: string }
  | { accessMode: 'visitor'; visitorId: string }
  | { accessMode: 'public' }
  | { accessMode: 'admin'; reason: string };

export interface AppClsStore extends ClsStore {
  [CLS_KEYS.accessContext]?: AccessContext;
  [CLS_KEYS.authContext]?: AuthContext;
  [CLS_KEYS.userId]?: string;
  [CLS_KEYS.vendorId]?: string;
  [CLS_KEYS.traceId]?: string;
}

/** Transaction-local Postgres settings every RLS policy reads. */
export const ACCESS_MODE_SETTING = 'app.access_mode';
export const VENDOR_SETTING = 'app.vendor_id';
export const USER_SETTING = 'app.user_id';
export const VISITOR_SETTING = 'app.visitor_id';
