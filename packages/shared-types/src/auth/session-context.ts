import type { PlatformDesk, VendorMembershipRole, VendorMembershipSummary } from './ability.js';

export interface SessionContext {
  activeVendorId: string | null;
  activeVendorRole: VendorMembershipRole | null;
  /** Chỉ membership có status ACTIVE. */
  memberships: VendorMembershipSummary[];
  /** Bàn của nhân sự sàn (`users.platform_desk`); `null` cho quản trị tổng và mọi người khác. */
  platformDesk: PlatformDesk | null;
}
