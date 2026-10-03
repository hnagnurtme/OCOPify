import type { VendorMembershipRole, VendorMembershipSummary } from './ability.js';

export interface SessionContext {
  activeVendorId: string | null;
  activeVendorRole: VendorMembershipRole | null;
  /** Chỉ membership có status ACTIVE. */
  memberships: VendorMembershipSummary[];
}
