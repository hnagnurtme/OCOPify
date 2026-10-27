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
