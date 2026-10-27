import type { VendorOrderStatus } from '@/features/vendor-orders/types';
import type { BadgeTone } from '@/shared/ui';

/**
 * One tone per status, decided once and read by both screens.
 *
 * It lived inside `order-table-columns.tsx` while only the table used it, and
 * the detail page meanwhile hard-coded `tone="info"` for every status — so the
 * same order was amber in the list and blue one click later. A map in a file of
 * its own is what stops the two surfaces from drifting again.
 *
 * `AWAITING_CONFIRMATION` is the only warning: it is the single state where the
 * clock is running against the shop. The three states in which a package is
 * already moving share `info`, because telling `CONFIRMED` from `PACKING` by
 * colour matters far less than telling either from "something went wrong".
 */
export const STATUS_TONE: Record<VendorOrderStatus, BadgeTone> = {
  PENDING_PAYMENT: 'neutral',
  AWAITING_CONFIRMATION: 'warning',
  CONFIRMED: 'info',
  PACKING: 'info',
  SHIPPING: 'info',
  DELIVERED: 'success',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
  DISPUTED: 'danger',
  RETURNED: 'danger',
};
