/**
 * The only public surface of the module. `VendorOrdersRepository` is
 * deliberately absent: a repository reachable from another module is a
 * repository whose `WHERE vendor_id` predicate someone will eventually run
 * outside a vendor-mode transaction (rule 02 §D4, plan/08 §5).
 */
export { VendorOrdersModule } from './vendor-orders.module.js';
export { VendorOrdersService, type VendorOrderListResult } from './vendor-orders.service.js';
export type {
  VendorOrderDetail,
  VendorOrderStats,
  VendorOrderSummary,
} from './vendor-orders.response.js';
