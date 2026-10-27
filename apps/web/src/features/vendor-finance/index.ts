/**
 * "Doanh số & Đối soát" — the shop's money surface.
 *
 * Only the page is exported: `router.tsx` imports from here, and a component
 * reachable from outside the feature is a component two features will end up
 * sharing without anybody deciding to (rule 04 §A2).
 */
export { VendorFinancePage } from './pages/vendor-finance-page';

/*
 * The overview screen reads the summary and the revenue series rather than
 * adding a third endpoint of its own (plan/08 §4.3), and
 * `features/vendor-dashboard` may only reach this feature through this file.
 * Hooks and types only: no component crosses the boundary.
 */
export { useFinanceSummary, useRevenueSeries } from './api/use-finance';
export type { RevenueGranularity, VendorFinanceSummary, VendorRevenueSeries } from './types';
