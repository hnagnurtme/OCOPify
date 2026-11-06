import { ApiError } from '@/lib/http/client';

/**
 * Error copy is chosen from the error *code* and the action that failed, never
 * from the backend's message (plan/03 §6.5): three of its 409s are Vietnamese
 * sentences written in a service, one of them listing eight conditions and the
 * raw word `READY_FOR_SALE`. Matching on that text would be a contract nobody
 * knows is a contract.
 */
export type VendorActionContext = 'operation' | 'profile' | 'featured' | 'load';

/** Code of `VendorSuspendedError`: `READY_FOR_SALE` is refused while a suspension is open (Q32). */
const SUSPENDED_CODE = 'VENDOR_SUSPENDED';

export function isSuspendedError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409 && error.code === SUSPENDED_CODE;
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** A key under the `adminVendors` namespace. */
export function vendorErrorKey(error: unknown, context: VendorActionContext): string {
  if (!(error instanceof ApiError)) return 'errors.generic';
  if (isSuspendedError(error)) return 'errors.suspended';
  if (error.status === 404) return 'errors.notFound';
  if (error.status === 403) return 'errors.forbidden';
  if (error.status === 400) return 'errors.invalid';
  if (error.status === 409) {
    if (context === 'operation') return 'errors.operationConflict';
    if (context === 'profile') return 'errors.profileConflict';
  }
  return 'errors.generic';
}
