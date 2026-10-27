/**
 * The period every figure on the overview is counted over: whatever the server
 * defaults to, which is the last thirty days.
 *
 * Empty on purpose. `plan/08` §4.3 forbids a new endpoint, and DR-0038 already
 * decided that the range is the server's to choose: a date picker here would
 * put a second definition of "kỳ" on a screen that deliberately has none, and
 * the two screens would then disagree about what "doanh thu kỳ" means.
 *
 * A module constant rather than an inline `{}` so the TanStack Query key stays
 * referentially stable across renders.
 */
export const DASHBOARD_PERIOD = {} as const;
