import type { AuthContext } from '@/common/index.js';

import { VendorContextRequiredError } from './errors/vendor-ops.errors.js';

/**
 * The shop bound to this session.
 *
 * Read from `AuthContext.activeVendorId`, which the auth guard resolved from
 * the membership table — never from a request body or a token claim
 * (rule 02 §E3). Shared by every service of the vendor self-serve surface so
 * the refusal reads the same on all of them.
 */
export function requireVendorId(user: AuthContext): string {
  const vendorId = user.activeVendorId;
  if (vendorId === undefined || vendorId === '') throw new VendorContextRequiredError();
  return vendorId;
}
