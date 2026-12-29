/**
 * The shop's order desk: the queue of sub-orders and one order read in full.
 *
 * Only pages are exported. `router.tsx` imports from here, and a component
 * reachable from outside the feature is a component two features will end up
 * sharing without anybody deciding to (rule 04 §A2) — which is exactly the
 * boundary plan/08 §5 draws between this lane and `vendor-finance`.
 */
export { VendorOrderDetailPage } from './pages/vendor-order-detail-page';
export { VendorOrdersPage } from './pages/vendor-orders-page';

/*
 * The overview screen reads these two queries rather than adding a third
 * endpoint of its own (plan/08 §4.3), and `features/vendor-dashboard` may only
 * reach this feature through this file. Hooks and types only: no component
 * crosses the boundary, so the rule above still holds.
 */
export { useVendorOrders, useVendorOrderStats } from './api/use-vendor-orders';
// Key roots only, so `app` can refetch these queries when an order changes.
export { vendorOrdersKeys } from './api/keys';
export type {
  VendorOrderQuery,
  VendorOrderStats,
  VendorOrderStatus,
  VendorOrderSummary,
} from './types';
