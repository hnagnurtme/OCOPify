import { defineAbilityFor } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';

import type { RealtimeViewer } from './order-event.js';

/** The identity of one stream, from the DB-verified `AuthContext`. */
export function viewerFor(user: AuthContext): RealtimeViewer {
  return {
    userId: user.id,
    vendorId: user.activeVendorId,
    seesAll: seesEveryOrder(user),
  };
}

/**
 * The role check is not redundant: customers and gian hàng members also pass
 * `can('read', 'Order')` on the bare type, because their rules are conditional.
 * Only platform staff hold these rules unconditionally.
 */
function seesEveryOrder(user: AuthContext): boolean {
  if (user.role !== 'PLATFORM_ADMIN') return false;
  const ability = defineAbilityFor(user);
  return ability.can('read', 'Order') || ability.can('manage', 'DisputeDesk');
}
