import { Injectable } from '@nestjs/common';
import { and, desc, eq, gt, gte, isNull, lt, lte, ne, or, sql, type SQL } from 'drizzle-orm';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  financialLedgerEntries,
  orders,
  productCertifications,
  products,
  refunds,
  subOrders,
  vendorCertifications,
  vendors,
} from '@/core/database/schema/index.js';

import {
  ADMIN_TIME_ZONE,
  ADMIN_UTC_OFFSET,
  CERTIFICATION_EXPIRY_BANDS_DAYS,
  MS_PER_DAY,
  type CertificationStateFilter,
  type RevenueSeriesGranularity,
} from './admin-insights.constants.js';

/**
 * Every read of the platform-admin dashboards, in one place. Read-only by
 * construction: no `insert`/`update`/`delete` appears in this file.
 *
 * It runs inside `txManager.runAsAdmin`, so the `admin` branch of each RLS
 * policy is what lets it see across shops. The cancellation formula lives here
 * and nowhere else; `/admin/operations` reads it over HTTP
 * (`plan/09-platform-admin.md` §5).
 */

export interface Period {
  from: Date;
  to: Date;
}

export interface SummaryTotalsRow {
  gmvMinor: number;
  paidSubOrderCount: number;
  cancelledSubOrderCount: number;
  refundedSubOrderCount: number;
  activeVendorCount: number;
}

export interface RevenueSeriesRow {
  bucket: string;
  gmvMinor: number;
  subOrderCount: number;
  deliveredSubOrderCount: number;
  cancelledSubOrderCount: number;
}

export interface AccountingRow {
  commissionMinor: number;
  voucherSubsidyMinor: number;
  escrowHoldingMinor: number;
  vendorPayoutMinor: number;
  refundMinor: number;
}

export interface VendorOperationDbRow {
  vendorId: string;
  vendorName: string;
  operationalStatus: 'ONBOARDING' | 'READY_FOR_SALE' | 'OFFLINE';
  isActive: boolean;
  totalSubOrders: number;
  cancelledSubOrders: number;
}

export interface CertificationDbRow {
  id: string;
  kind: 'PRODUCT_OCOP' | 'VENDOR_FACILITY';
  certificateNumber: string;
  issuingAuthority: string;
  expiresAt: Date;
  vendorId: string;
  vendorName: string;
  product: { id: string; name: string; starRating: number } | null;
  hiddenProductCount: number;
}

export interface CertificationFilter {
  now: Date;
  withinDays: number;
  state?: CertificationStateFilter | undefined;
  q?: string | undefined;
}

export interface CertificationStatsRow {
  expiredCount: number;
  expiringWithin30Days: number;
  expiringWithin60Days: number;
  expiringWithin90Days: number;
  hiddenProductCount: number;
}

/** `SUM` over a `bigint` comes back from `pg` as a numeric string. */
function toMinor(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** `ILIKE` metacharacters in user input are literals, not wildcards. */
function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/*
 * What "paid" means for a sub-order — Q40, `TODO(admin-gmv-definition)`.
 *
 * An online order is paid once `orders.paid_at` is set. A COD order is never
 * paid up front (`paid_at` stays null) but its sub-orders are born
 * `AWAITING_CONFIRMATION`, i.e. already committed, so they count from creation.
 * An online order cancelled while still unpaid (`SYSTEM_CRON` in
 * `order-expiration.worker.ts`) has neither, and stays out of every count:
 * Spec §8.3 puts it outside the denominator.
 */
const PAID_SCOPE: SQL = sql`(
  ${orders.paidAt} IS NOT NULL
  OR (${orders.selectedPaymentMethod} = 'COD' AND ${subOrders.status} <> 'PENDING_PAYMENT')
)`;

/** The instant a sub-order entered the paid population. */
const PAID_AT: SQL = sql`COALESCE(${orders.paidAt}, ${subOrders.createdAt})`;

/** Q40 proposal: cancelled and returned sub-orders carry no GMV. */
const REVENUE_BEARING: SQL = sql`${subOrders.status} NOT IN ('CANCELLED', 'RETURNED')`;

/*
 * "Giao hàng thành công" of the dashboard chart (DR-0042, chốt 2026-11-01).
 * The carrier sets `DELIVERED`; the buyer's confirmation (or the escrow timer)
 * moves it on to `COMPLETED`. `DISPUTED` and `RETURNED` also passed through
 * delivery but did not end well, so they are not a success.
 */
const DELIVERED_SUCCESSFULLY: SQL = sql`${subOrders.status} IN ('DELIVERED', 'COMPLETED')`;

/** Same predicate as `cancelledSubOrderCount` of the summary. */
const CANCELLED: SQL = sql`${subOrders.status} = 'CANCELLED'`;

function paidInPeriod(period: Period): SQL | undefined {
  return and(
    PAID_SCOPE,
    sql`${PAID_AT} >= ${period.from.toISOString()}::timestamptz`,
    sql`${PAID_AT} < ${period.to.toISOString()}::timestamptz`,
  );
}

/** The one certificate per product that the storefront function looks at. */
const CURRENT_PRODUCT_CERTIFICATION: SQL = sql`(
  ${productCertifications.isCurrent} = true
  AND ${productCertifications.status} = 'VERIFIED'
  AND ${productCertifications.deletedAt} IS NULL
  AND ${products.deletedAt} IS NULL
)`;

const CURRENT_FACILITY_CERTIFICATION: SQL = sql`(
  ${vendorCertifications.isCurrent} = true
  AND ${vendorCertifications.status} = 'VERIFIED'
  AND ${vendorCertifications.deletedAt} IS NULL
)`;

/*
 * The product is off the storefront *because of this certificate* when it is
 * `PUBLISHED` and the certificate fails the exact clause of
 * `catalog_product_is_public` (migration 0006, line 52-54):
 *   is_current AND status = 'VERIFIED' AND deleted_at IS NULL
 *   AND issued_at <= statement_timestamp() AND expires_at > statement_timestamp()
 * `CURRENT_PRODUCT_CERTIFICATION` already pins the first three, so only the two
 * time comparisons remain. `statement_timestamp()`, not `now()`, to match the
 * policy.
 */
const HIDDEN_BY_THIS_CERTIFICATION: SQL = sql`(
  ${products.status} = 'PUBLISHED'
  AND NOT (
    ${productCertifications.issuedAt} <= statement_timestamp()
    AND ${productCertifications.expiresAt} > statement_timestamp()
  )
)`;

@Injectable()
export class AdminInsightsRepository {
  /** The six headline numbers of one period. */
  async findSummaryTotals(period: Period, tx: Tx): Promise<SummaryTotalsRow> {
    const orderRows = await tx
      .select({
        gmvMinor: sql<string>`COALESCE(SUM(${subOrders.payableMinor}) FILTER (WHERE ${REVENUE_BEARING}), 0)`,
        paid: sql<number>`COUNT(*)::int`,
        cancelled: sql<number>`(COUNT(*) FILTER (WHERE ${subOrders.status} = 'CANCELLED'))::int`,
        activeVendors: sql<number>`(COUNT(DISTINCT ${subOrders.vendorId}) FILTER (WHERE ${REVENUE_BEARING}))::int`,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(paidInPeriod(period));

    const refundRows = await tx
      .select({ refunded: sql<number>`COUNT(DISTINCT ${refunds.subOrderId})::int` })
      .from(refunds)
      .where(
        and(
          eq(refunds.status, 'SUCCEEDED'),
          sql`${refunds.subOrderId} IS NOT NULL`,
          gte(sql`COALESCE(${refunds.processedAt}, ${refunds.createdAt})`, period.from),
          lt(sql`COALESCE(${refunds.processedAt}, ${refunds.createdAt})`, period.to),
        ),
      );

    const row = orderRows[0];

    return {
      gmvMinor: toMinor(row?.gmvMinor),
      paidSubOrderCount: row?.paid ?? 0,
      cancelledSubOrderCount: row?.cancelled ?? 0,
      refundedSubOrderCount: refundRows[0]?.refunded ?? 0,
      activeVendorCount: row?.activeVendors ?? 0,
    };
  }

  /**
   * GMV and sub-order counts per bucket, bucketed in `Asia/Ho_Chi_Minh` by the
   * instant the sub-order entered the paid population — the same population
   * as `findSummaryTotals`, so the buckets of one period add up to its totals.
   *
   * `delivered`/`cancelled` are cohort counts (paid in the bucket, *now* in
   * that status), not event counts: `cancelled_at` is not set on every path
   * that cancels (the carrier's return branch leaves it null), so bucketing by
   * the event instant would silently drop rows.
   */
  async findRevenueSeries(
    period: Period,
    granularity: RevenueSeriesGranularity,
    tx: Tx,
  ): Promise<RevenueSeriesRow[]> {
    /*
     * `sql.raw` for the unit and the zone, not bind parameters: Drizzle renders
     * this fragment in SELECT, GROUP BY and ORDER BY with a distinct
     * placeholder each time, and Postgres then sees three different
     * expressions ("must appear in the GROUP BY clause"). `granularity` is a
     * `z.enum` and the zone/offset are module constants, so nothing a client
     * sends reaches the raw text.
     */
    const bucket = sql<string>`to_char(
      date_trunc('${sql.raw(granularity)}', ${PAID_AT} AT TIME ZONE '${sql.raw(ADMIN_TIME_ZONE)}'),
      'YYYY-MM-DD"T"HH24:MI:SS"${sql.raw(ADMIN_UTC_OFFSET)}"'
    )`;

    const rows = await tx
      .select({
        bucket,
        gmvMinor: sql<string>`COALESCE(SUM(${subOrders.payableMinor}) FILTER (WHERE ${REVENUE_BEARING}), 0)`,
        subOrderCount: sql<number>`(COUNT(*) FILTER (WHERE ${REVENUE_BEARING}))::int`,
        delivered: sql<number>`(COUNT(*) FILTER (WHERE ${DELIVERED_SUCCESSFULLY}))::int`,
        cancelled: sql<number>`(COUNT(*) FILTER (WHERE ${CANCELLED}))::int`,
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(paidInPeriod(period))
      .groupBy(bucket)
      .orderBy(bucket);

    return rows.map((row) => ({
      bucket: row.bucket,
      gmvMinor: toMinor(row.gmvMinor),
      subOrderCount: row.subOrderCount,
      deliveredSubOrderCount: row.delivered,
      cancelledSubOrderCount: row.cancelled,
    }));
  }

  /**
   * The "AccountingDashboard" card, read from `financial_ledger_entries`.
   *
   * The ledger is double-entry, so every `entry_type` appears as two legs of
   * equal amount. Each figure picks exactly one leg by `account_bucket` and
   * `direction`; summing by `entry_type` alone would double it.
   */
  async findAccounting(period: Period, tx: Tx): Promise<AccountingRow> {
    const leg = (entryType: string, bucket: string, direction: 'CREDIT' | 'DEBIT'): SQL =>
      sql`COALESCE(SUM(${financialLedgerEntries.amountMinor}) FILTER (WHERE ${financialLedgerEntries.entryType} = ${entryType} AND ${financialLedgerEntries.accountBucket} = ${bucket} AND ${financialLedgerEntries.direction} = ${direction}), 0)`;

    const flowRows = await tx
      .select({
        commission: sql<string>`${leg('PLATFORM_COMMISSION', 'PLATFORM_REVENUE', 'CREDIT')}`,
        voucherSubsidy: sql<string>`${leg('VOUCHER_SUBSIDY', 'PLATFORM_PROMOTION_EXPENSE', 'CREDIT')}`,
        vendorPayout: sql<string>`${leg('PAYOUT_OUT', 'VENDOR_PAYABLE', 'DEBIT')}`,
        refund: sql<string>`${leg('REFUND_OUT', 'CUSTOMER_REFUND', 'CREDIT')}`,
      })
      .from(financialLedgerEntries)
      .where(
        and(
          gte(financialLedgerEntries.occurredAt, period.from),
          lt(financialLedgerEntries.occurredAt, period.to),
        ),
      );

    // A stock, not a flow: the escrow balance as it stood when the period closed.
    const escrowRows = await tx
      .select({ balanceAfterMinor: financialLedgerEntries.balanceAfterMinor })
      .from(financialLedgerEntries)
      .where(
        and(
          eq(financialLedgerEntries.accountBucket, 'PLATFORM_ESCROW'),
          lt(financialLedgerEntries.occurredAt, period.to),
        ),
      )
      .orderBy(desc(financialLedgerEntries.sequenceNo))
      .limit(1);

    const flow = flowRows[0];

    return {
      commissionMinor: toMinor(flow?.commission),
      voucherSubsidyMinor: toMinor(flow?.voucherSubsidy),
      escrowHoldingMinor: toMinor(escrowRows[0]?.balanceAfterMinor),
      vendorPayoutMinor: toMinor(flow?.vendorPayout),
      refundMinor: toMinor(flow?.refund),
    };
  }

  /**
   * One row per selling shop with its paid and cancelled sub-orders in the
   * window. Shops still `ONBOARDING` are left out: they cannot have sold.
   *
   * The discipline level is deliberately **not** computed here. It is derived
   * once, in `toVendorOperationRow`, and filtered/paginated in memory: the
   * population is the number of cooperatives, and a SQL `CASE` would be a
   * second copy of the threshold formula.
   *
   * `TODO(admin-cancel-attribution)`: `cancelledSubOrders` counts every
   * cancellation after payment, including the ones where the shop merely
   * approved a buyer's request (`mock-carrier.service.ts:428`). Q33 /
   * `sub_orders.cancel_initiator` replaces the predicate below.
   */
  async findVendorOperationRows(
    window: Period,
    q: string | undefined,
    tx: Tx,
  ): Promise<VendorOperationDbRow[]> {
    const paid = tx
      .select({
        vendorId: subOrders.vendorId,
        total: sql<number>`COUNT(*)::int`.as('total'),
        cancelled: sql<number>`(COUNT(*) FILTER (WHERE ${subOrders.status} = 'CANCELLED'))::int`.as(
          'cancelled',
        ),
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(paidInPeriod(window))
      .groupBy(subOrders.vendorId)
      .as('paid');

    const name = sql<string>`COALESCE(${vendors.displayName}, ${vendors.name})`;

    const rows = await tx
      .select({
        vendorId: vendors.id,
        vendorName: name,
        operationalStatus: vendors.operationalStatus,
        isActive: vendors.isActive,
        total: sql<number>`COALESCE(${paid.total}, 0)::int`,
        cancelled: sql<number>`COALESCE(${paid.cancelled}, 0)::int`,
      })
      .from(vendors)
      .leftJoin(paid, eq(paid.vendorId, vendors.id))
      .where(
        and(
          isNull(vendors.deletedAt),
          ne(vendors.operationalStatus, 'ONBOARDING'),
          q === undefined
            ? undefined
            : or(
                sql`${vendors.name} ILIKE ${likePattern(q)}`,
                sql`${vendors.displayName} ILIKE ${likePattern(q)}`,
              ),
        ),
      )
      .orderBy(name);

    return rows.map((row) => ({
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      operationalStatus: row.operationalStatus,
      isActive: row.isActive,
      totalSubOrders: row.total,
      cancelledSubOrders: row.cancelled,
    }));
  }

  /**
   * Current, verified certificates of both kinds that are expired or expire
   * inside the window. Merged, sorted and paginated by the service: the set is
   * bounded by the number of live certificates, not by the order history.
   */
  async findCertificationRows(
    filter: CertificationFilter,
    kinds: readonly ('PRODUCT_OCOP' | 'VENDOR_FACILITY')[],
    tx: Tx,
  ): Promise<CertificationDbRow[]> {
    const [productRows, facilityRows] = await Promise.all([
      kinds.includes('PRODUCT_OCOP') ? this.findProductCertificationRows(filter, tx) : [],
      kinds.includes('VENDOR_FACILITY') ? this.findFacilityCertificationRows(filter, tx) : [],
    ]);

    return [...productRows, ...facilityRows];
  }

  /** KPI strip over both kinds of current, verified certificates. */
  async findCertificationStats(now: Date, tx: Tx): Promise<CertificationStatsRow> {
    const [b30, b60, b90] = CERTIFICATION_EXPIRY_BANDS_DAYS.map(
      (days) => new Date(now.getTime() + days * MS_PER_DAY),
    );
    if (b30 === undefined || b60 === undefined || b90 === undefined) {
      throw new Error('CERTIFICATION_EXPIRY_BANDS_DAYS must hold three bands');
    }

    const bands = (column: SQL) => ({
      expired: sql<number>`(COUNT(*) FILTER (WHERE ${column} <= ${now.toISOString()}::timestamptz))::int`,
      w30: sql<number>`(COUNT(*) FILTER (WHERE ${column} > ${now.toISOString()}::timestamptz AND ${column} <= ${b30.toISOString()}::timestamptz))::int`,
      w60: sql<number>`(COUNT(*) FILTER (WHERE ${column} > ${now.toISOString()}::timestamptz AND ${column} <= ${b60.toISOString()}::timestamptz))::int`,
      w90: sql<number>`(COUNT(*) FILTER (WHERE ${column} > ${now.toISOString()}::timestamptz AND ${column} <= ${b90.toISOString()}::timestamptz))::int`,
    });

    const productStats = await tx
      .select({
        ...bands(sql`${productCertifications.expiresAt}`),
        hidden: sql<number>`(COUNT(*) FILTER (WHERE ${HIDDEN_BY_THIS_CERTIFICATION}))::int`,
      })
      .from(productCertifications)
      .innerJoin(products, eq(products.id, productCertifications.productId))
      .where(CURRENT_PRODUCT_CERTIFICATION);

    const facilityStats = await tx
      .select(bands(sql`${vendorCertifications.expiresAt}`))
      .from(vendorCertifications)
      .where(CURRENT_FACILITY_CERTIFICATION);

    const p = productStats[0];
    const f = facilityStats[0];

    return {
      expiredCount: (p?.expired ?? 0) + (f?.expired ?? 0),
      // Cumulative bands: ≤ 60 includes ≤ 30, as the KPI strip reads them.
      expiringWithin30Days: (p?.w30 ?? 0) + (f?.w30 ?? 0),
      expiringWithin60Days: (p?.w60 ?? 0) + (f?.w60 ?? 0),
      expiringWithin90Days: (p?.w90 ?? 0) + (f?.w90 ?? 0),
      hiddenProductCount: p?.hidden ?? 0,
    };
  }

  private async findProductCertificationRows(
    filter: CertificationFilter,
    tx: Tx,
  ): Promise<CertificationDbRow[]> {
    const vendorName = sql<string>`COALESCE(${vendors.displayName}, ${vendors.name})`;

    const rows = await tx
      .select({
        id: productCertifications.id,
        certificateNumber: productCertifications.certificateNumber,
        issuingAuthority: productCertifications.issuingAuthority,
        expiresAt: productCertifications.expiresAt,
        starRating: productCertifications.starRating,
        productId: products.id,
        productName: products.name,
        vendorId: vendors.id,
        vendorName,
        hidden: sql<boolean>`${HIDDEN_BY_THIS_CERTIFICATION}`,
      })
      .from(productCertifications)
      .innerJoin(products, eq(products.id, productCertifications.productId))
      .innerJoin(vendors, eq(vendors.id, productCertifications.vendorId))
      .where(
        and(
          CURRENT_PRODUCT_CERTIFICATION,
          expiryPredicate(productCertifications.expiresAt, filter),
          filter.q === undefined
            ? undefined
            : or(
                sql`${productCertifications.certificateNumber} ILIKE ${likePattern(filter.q)}`,
                sql`${products.name} ILIKE ${likePattern(filter.q)}`,
                sql`${vendorName} ILIKE ${likePattern(filter.q)}`,
              ),
        ),
      );

    return rows.map((row) => ({
      id: row.id,
      kind: 'PRODUCT_OCOP',
      certificateNumber: row.certificateNumber,
      issuingAuthority: row.issuingAuthority,
      expiresAt: row.expiresAt,
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      product: { id: row.productId, name: row.productName, starRating: row.starRating },
      hiddenProductCount: row.hidden ? 1 : 0,
    }));
  }

  private async findFacilityCertificationRows(
    filter: CertificationFilter,
    tx: Tx,
  ): Promise<CertificationDbRow[]> {
    const vendorName = sql<string>`COALESCE(${vendors.displayName}, ${vendors.name})`;

    const rows = await tx
      .select({
        id: vendorCertifications.id,
        certificateNumber: vendorCertifications.certificateNumber,
        issuingAuthority: vendorCertifications.issuingAuthority,
        expiresAt: vendorCertifications.expiresAt,
        vendorId: vendors.id,
        vendorName,
      })
      .from(vendorCertifications)
      .innerJoin(vendors, eq(vendors.id, vendorCertifications.vendorId))
      .where(
        and(
          CURRENT_FACILITY_CERTIFICATION,
          expiryPredicate(vendorCertifications.expiresAt, filter),
          filter.q === undefined
            ? undefined
            : or(
                sql`${vendorCertifications.certificateNumber} ILIKE ${likePattern(filter.q)}`,
                sql`${vendorName} ILIKE ${likePattern(filter.q)}`,
              ),
        ),
      );

    return rows.map((row) => ({
      id: row.id,
      kind: 'VENDOR_FACILITY',
      certificateNumber: row.certificateNumber,
      issuingAuthority: row.issuingAuthority,
      expiresAt: row.expiresAt,
      vendorId: row.vendorId,
      vendorName: row.vendorName,
      product: null,
      // `catalog_product_is_public` reads product certificates only (0006).
      hiddenProductCount: 0,
    }));
  }
}

function expiryPredicate(
  column: typeof productCertifications.expiresAt | typeof vendorCertifications.expiresAt,
  filter: CertificationFilter,
): SQL | undefined {
  const horizon = new Date(filter.now.getTime() + filter.withinDays * MS_PER_DAY);

  if (filter.state === 'EXPIRED') return lte(column, filter.now);
  if (filter.state === 'EXPIRING') return and(gt(column, filter.now), lte(column, horizon));
  return lte(column, horizon);
}
