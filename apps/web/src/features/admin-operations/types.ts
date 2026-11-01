import type { components } from '@repo/api-contract';

/*
 * Every shape starts at the generated contract. The one thing restated is
 * nullability: `openapi-typescript` renders a nullable object as `T | unknown`,
 * which collapses to `unknown`, so `activeSuspension` and `product` arrive
 * unusable. `normalize.ts` narrows them at runtime, the way
 * `features/admin-products` does.
 */

type RawVendorOperationsPage = components['schemas']['VendorOperationsPageResponseDto'];
type RawVendorOperationRow = RawVendorOperationsPage['data'][number];
type RawCertificationPage = components['schemas']['CertificationExpiryPageResponseDto'];
type RawCertificationRow = RawCertificationPage['data'][number];

export type VendorOperationsMeta = RawVendorOperationsPage['meta'];
export type VendorOperationsStats =
  components['schemas']['VendorOperationsStatsResponseDto']['data'];
export type DisciplineThresholds = VendorOperationsMeta['thresholds'];
export type CertificationExpiryStats =
  components['schemas']['CertificationExpiryStatsResponseDto']['data'];
export type CertificationPageMeta = RawCertificationPage['meta'];

/** Worst first: the order of the level filter. */
export const DISCIPLINE_LEVELS = ['VIOLATION', 'WARNING', 'NORMAL', 'INSUFFICIENT_DATA'] as const;
export type DisciplineLevel = (typeof DISCIPLINE_LEVELS)[number];

export function toDisciplineLevel(value: string | null): DisciplineLevel | undefined {
  return DISCIPLINE_LEVELS.find((candidate) => candidate === value);
}

export interface ActiveSuspension {
  id: string;
  startsAt: string;
  minLiftedAt: string;
}

export interface VendorOperationRow extends Omit<RawVendorOperationRow, 'activeSuspension'> {
  /** The open suspension (`vendor_suspensions`, Q32); `null` when the shop is not locked. */
  activeSuspension: ActiveSuspension | null;
}

export type SuspendVendorBody = components['schemas']['CreateVendorSuspensionDto'];
/** The suspension just opened. Only `minLiftedAt` and the ids are read; the nullable fields stay raw. */
export type VendorSuspensionRecord = components['schemas']['VendorSuspensionResponseDto']['data'];
export type LiftVendorSuspensionBody = components['schemas']['LiftVendorSuspensionDto'];

type RawSuspensionLift = components['schemas']['VendorSuspensionLiftResponseDto']['data'];

/** What lifting answered: the lift always stands, reopening may not have. */
export interface SuspensionLiftResult {
  reopened: boolean;
  operationalStatus: RawSuspensionLift['operationalStatus'];
  /** Why the shop stayed `OFFLINE`; `null` when it reopened. */
  reopenBlockedReason: string | null;
}

export interface VendorOperationsPage {
  items: VendorOperationRow[];
  meta: VendorOperationsMeta;
}

export interface VendorOperationsQuery {
  page: number;
  limit: number;
  level?: DisciplineLevel | undefined;
  q?: string | undefined;
}

export interface CertificationProduct {
  id: string;
  name: string;
  starRating: number;
}

export interface CertificationExpiryRow extends Omit<RawCertificationRow, 'product'> {
  /** `null` for a facility certificate (`VENDOR_FACILITY`). */
  product: CertificationProduct | null;
}

export type CertificationKind = CertificationExpiryRow['kind'];
export type CertificationValidityState = CertificationExpiryRow['validityState'];

export interface CertificationExpiryPage {
  items: CertificationExpiryRow[];
  meta: CertificationPageMeta;
}

export const CERTIFICATION_KINDS = ['PRODUCT_OCOP', 'VENDOR_FACILITY'] as const;
export const CERTIFICATION_STATES = ['EXPIRED', 'EXPIRING'] as const;
export type CertificationStateFilter = (typeof CERTIFICATION_STATES)[number];

/**
 * The "30 / 60 / 90" switch of the table (DR-0042 §7). The default is 90 —
 * Lệch #39: Figma draws "30 ngày tới", Q41 proposes the admin watches 90.
 */
export const CERTIFICATION_WINDOWS = [30, 60, 90] as const;
export type CertificationWindow = (typeof CERTIFICATION_WINDOWS)[number];
export const DEFAULT_CERTIFICATION_WINDOW: CertificationWindow = 90;

export function toCertificationWindow(value: string | null): CertificationWindow {
  return (
    CERTIFICATION_WINDOWS.find((candidate) => String(candidate) === value) ??
    DEFAULT_CERTIFICATION_WINDOW
  );
}

export function toCertificationKind(value: string | null): CertificationKind | undefined {
  return CERTIFICATION_KINDS.find((candidate) => candidate === value);
}

export function toCertificationState(value: string | null): CertificationStateFilter | undefined {
  return CERTIFICATION_STATES.find((candidate) => candidate === value);
}

/** The filters the list and the CSV export share; the page is not one of them. */
export interface CertificationFilter {
  withinDays: CertificationWindow;
  kind?: CertificationKind | undefined;
  state?: CertificationStateFilter | undefined;
  q?: string | undefined;
}

export interface CertificationExpiryQuery extends CertificationFilter {
  page: number;
  limit: number;
}
