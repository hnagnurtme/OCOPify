/**
 * The only public surface of the module. `VendorFinanceRepository` is not
 * exported: a repository reachable from outside is a repository another module
 * will query without going through the access checks above it
 * (`docs/rules/02-backend-nestjs.md`).
 */
export { VendorFinanceModule } from './vendor-finance.module.js';
export { VendorFinanceService } from './vendor-finance.service.js';
export type {
  VendorFinanceSummary,
  VendorLedgerEntryView,
  VendorPayout,
  VendorRevenueSeries,
} from './vendor-finance.mapper.js';
