import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, gt, gte, isNull, lt, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import { type Tx } from '@/core/database/drizzle.module.js';
import {
  orders,
  productCertifications,
  products,
  refunds,
  subOrders,
  vendorCertifications,
  vendorSuspensions,
  vendors,
} from '@/core/database/schema/index.js';

import {
  ADMIN_TIME_ZONE,
  ADMIN_UTC_OFFSET,
  CERTIFICATION_EXPIRY_BANDS_DAYS,
  DISCIPLINE_LEVEL_SEVERITY,
  DISCIPLINE_LEVELS,
  DISCIPLINE_THRESHOLDS,
  MS_PER_DAY,
  SHOP_ATTRIBUTABLE_CANCEL_INITIATORS,
  type CertificationStateFilter,
  type DisciplineLevel,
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

export interface VendorOperationDbRow {
  vendorId: string;
  vendorName: string;
  operationalStatus: 'ONBOARDING' | 'READY_FOR_SALE' | 'OFFLINE';
  isActive: boolean;
  totalSubOrders: number;
  cancelledSubOrders: number;
  /** The open suspension (`lifted_at IS NULL`), at most one per shop. */
  activeSuspension: { id: string; startsAt: Date; minLiftedAt: Date } | null;
}

export interface VendorOperationQuery {
  q?: string | undefined;
  level?: DisciplineLevel | undefined;
  page: number;
  limit: number;
}

export interface PageQuery {
  page: number;
  limit: number;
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

function toVendorOperationDbRow(row: {
  vendorId: string;
  vendorName: string;
  operationalStatus: VendorOperationDbRow['operationalStatus'];
  isActive: boolean;
  total: number;
  cancelled: number;
  suspensionId: string | null;
  suspensionStartsAt: Date | null;
  suspensionMinLiftedAt: Date | null;
}): VendorOperationDbRow {
  return {
    vendorId: row.vendorId,
    vendorName: row.vendorName,
    operationalStatus: row.operationalStatus,
    isActive: row.isActive,
    totalSubOrders: row.total,
    cancelledSubOrders: row.cancelled,
    activeSuspension:
      row.suspensionId === null ||
      row.suspensionStartsAt === null ||
      row.suspensionMinLiftedAt === null
        ? null
        : {
            id: row.suspensionId,
            startsAt: row.suspensionStartsAt,
            minLiftedAt: row.suspensionMinLiftedAt,
          },
  };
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

/**
 * Q40 proposal: cancelled and returned sub-orders carry no GMV. Neither does a
 * sub-order whose escrow went back to the buyer: a refund approved without a
 * return ends `COMPLETED` + `REFUNDED` (DR-0057).
 */
const REVENUE_BEARING: SQL = sql`${subOrders.status} NOT IN ('CANCELLED', 'RETURNED') AND ${subOrders.escrowStatus} <> 'REFUNDED'`;

/*
 * "Giao hàng thành công" of the dashboard chart (DR-0042, chốt 2026-11-01).
 * The carrier sets `DELIVERED`; the buyer's confirmation (or the escrow timer)
 * moves it on to `COMPLETED`. `DISPUTED` and `RETURNED` also passed through
 * delivery but did not end well, so they are not a success.
 */
const DELIVERED_SUCCESSFULLY: SQL = sql`${subOrders.status} IN ('DELIVERED', 'COMPLETED')`;

/*
 * Every cancelled sub-order, whoever cancelled it. This is the statistic of
 * the dashboard — the summary's `cancelledSubOrderCount`/`cancellationRateBps`
 * and the "Đơn hàng bị huỷ" line of the chart describe what happened on the
 * platform, not what a shop is penalised for, so the buyer's own cancellations
 * belong in them.
 */
const CANCELLED: SQL = sql`${subOrders.status} = 'CANCELLED'`;

/*
 * The penalty predicate of `/admin/operations` (Q33): cancelled, and the shop
 * is answerable for it — see `SHOP_ATTRIBUTABLE_CANCEL_INITIATORS`. A null
 * `cancel_initiator` (a cancellation the backfill of migration 0032 could not
 * attribute) is not held against the shop.
 */
const SHOP_ATTRIBUTABLE_CANCELLED: SQL = sql`(
  ${subOrders.status} = 'CANCELLED'
  AND ${subOrders.cancelInitiator} IN (${sql.join(
    SHOP_ATTRIBUTABLE_CANCEL_INITIATORS.map((initiator) => sql`${initiator}`),
    sql`, `,
  )})
)`;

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
        cancelled: sql<number>`(COUNT(*) FILTER (WHERE ${CANCELLED}))::int`,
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
   * One row per selling shop with its paid and cancelled sub-orders in the
   * window. Shops still `ONBOARDING` are left out: they cannot have sold.
   * Unpaged: the strip of counts above the table needs every shop.
   *
   * `cancelledSubOrders` counts only `SHOP_ATTRIBUTABLE_CANCELLED` (Q33); the
   * denominator stays every paid sub-order of the shop in the window.
   */
  async findVendorOperationRows(
    window: Period,
    q: string | undefined,
    tx: Tx,
  ): Promise<VendorOperationDbRow[]> {
    const ops = this.vendorOperations(window, q, tx);
    const rows = await tx.select().from(ops).orderBy(asc(ops.vendorName), asc(ops.vendorId));

    return rows.map(toVendorOperationDbRow);
  }

  /**
   * One page of the same population, filtered, ordered and cut in SQL. The
   * order is the table's: worst level first, then higher rate, more paid
   * sub-orders, name. `total` counts the rows that survive the filters, not
   * the page, so it stays right when the page is past the end.
   */
  async findVendorOperationPage(
    window: Period,
    query: VendorOperationQuery,
    tx: Tx,
  ): Promise<{ rows: VendorOperationDbRow[]; total: number }> {
    const ops = this.vendorOperations(window, query.q, tx);
    const where = query.level === undefined ? undefined : eq(ops.level, query.level);

    const [rows, totals] = await Promise.all([
      tx
        .select()
        .from(ops)
        .where(where)
        .orderBy(
          asc(ops.severity),
          sql`${ops.rateBps} DESC`,
          sql`${ops.total} DESC`,
          asc(ops.vendorName),
          asc(ops.vendorId),
        )
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
      tx.select({ value: count() }).from(ops).where(where),
    ]);

    return { rows: rows.map(toVendorOperationDbRow), total: totals[0]?.value ?? 0 };
  }

  /**
   * The shops plus their derived discipline columns, as a sub-query so the
   * level can be filtered and sorted on. The `CASE` below is the SQL half of
   * `deriveDisciplineLevel` (admin-insights.mapper.ts): both read
   * `DISCIPLINE_THRESHOLDS`, and the integration spec holds them to the same
   * answer. Thresholds go in as parameters, not as copied numbers.
   */
  private vendorOperations(window: Period, q: string | undefined, tx: Tx) {
    const paid = tx
      .select({
        vendorId: subOrders.vendorId,
        total: sql<number>`COUNT(*)::int`.as('total'),
        cancelled: sql<number>`(COUNT(*) FILTER (WHERE ${SHOP_ATTRIBUTABLE_CANCELLED}))::int`.as(
          'cancelled',
        ),
      })
      .from(subOrders)
      .innerJoin(orders, eq(orders.id, subOrders.orderId))
      .where(paidInPeriod(window))
      .groupBy(subOrders.vendorId)
      .as('paid');

    const paidTotal = sql`COALESCE(${paid.total}, 0)`;
    const paidCancelled = sql`COALESCE(${paid.cancelled}, 0)`;
    // `ROUND` on numeric rounds half away from zero, as `Math.round` does for
    // the non-negative rates here.
    const rateBps = sql`(CASE WHEN ${paidTotal} > 0 THEN ROUND(${paidCancelled} * 10000::numeric / ${paidTotal}) ELSE 0 END)`;
    const level = sql`(CASE
      WHEN ${paidTotal} < ${DISCIPLINE_THRESHOLDS.minSampleSize}::int THEN ${'INSUFFICIENT_DATA'}::text
      WHEN ${rateBps} > ${DISCIPLINE_THRESHOLDS.violationAboveBps}::int THEN ${'VIOLATION'}::text
      WHEN ${rateBps} >= ${DISCIPLINE_THRESHOLDS.warningFromBps}::int THEN ${'WARNING'}::text
      ELSE ${'NORMAL'}::text
    END)`;
    const severity = sql`(CASE ${level} ${sql.join(
      DISCIPLINE_LEVELS.map(
        (name) => sql`WHEN ${name}::text THEN ${DISCIPLINE_LEVEL_SEVERITY[name]}::int`,
      ),
      sql` `,
    )} END)`;

    return (
      tx
        .select({
          vendorId: sql<string>`${vendors.id}`.as('vendor_id'),
          vendorName: sql<string>`COALESCE(${vendors.displayName}, ${vendors.name})`.as(
            'vendor_name',
          ),
          operationalStatus: vendors.operationalStatus,
          isActive: vendors.isActive,
          total: sql<number>`${paidTotal}::int`.as('paid_total'),
          cancelled: sql<number>`${paidCancelled}::int`.as('paid_cancelled'),
          rateBps: sql<number>`${rateBps}::int`.as('rate_bps'),
          level: sql<DisciplineLevel>`${level}`.as('discipline_level'),
          severity: sql<number>`${severity}`.as('severity'),
          suspensionId: sql<string | null>`${vendorSuspensions.id}`.as('suspension_id'),
          suspensionStartsAt: sql<Date | null>`${vendorSuspensions.startsAt}`
            .mapWith(vendorSuspensions.startsAt)
            .as('suspension_starts_at'),
          suspensionMinLiftedAt: sql<Date | null>`${vendorSuspensions.minLiftedAt}`
            .mapWith(vendorSuspensions.minLiftedAt)
            .as('suspension_min_lifted_at'),
        })
        .from(vendors)
        .leftJoin(paid, eq(paid.vendorId, vendors.id))
        // At most one open suspension per shop (`uq_vendor_suspensions_open_vendor`),
        // so the join never multiplies a row.
        .leftJoin(
          vendorSuspensions,
          and(eq(vendorSuspensions.vendorId, vendors.id), isNull(vendorSuspensions.liftedAt)),
        )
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
        .as('ops')
    );
  }

  /**
   * Current, verified certificates of both kinds; without a `state`, those
   * expired or expiring inside the window. Soonest to lapse first (the already-expired lead,
   * oldest lapse on top). Unpaged; the page read below is the one the screen
   * uses.
   */
  async findCertificationRows(
    filter: CertificationFilter,
    kinds: readonly ('PRODUCT_OCOP' | 'VENDOR_FACILITY')[],
    tx: Tx,
  ): Promise<CertificationDbRow[]> {
    const source = certificationSource(filter, kinds);
    if (source === null) return [];

    const result = await tx.execute(
      sql`SELECT * FROM (${source}) AS certs ORDER BY expires_at ASC, id ASC`,
    );
    return result.rows.map((row) => toCertificationDbRow(CertificationSqlRowSchema.parse(row)));
  }

  /**
   * One page of the same set: product and facility certificates are merged
   * with `UNION ALL`, then filtered, ordered and cut in SQL. `total` is a
   * separate count over the same source so it stays right past the last page.
   */
  async findCertificationPage(
    filter: CertificationFilter,
    kinds: readonly ('PRODUCT_OCOP' | 'VENDOR_FACILITY')[],
    page: PageQuery,
    tx: Tx,
  ): Promise<{ rows: CertificationDbRow[]; total: number }> {
    const source = certificationSource(filter, kinds);
    if (source === null) return { rows: [], total: 0 };

    const [result, counted] = await Promise.all([
      tx.execute(sql`
        SELECT * FROM (${source}) AS certs
        ORDER BY expires_at ASC, id ASC
        LIMIT ${page.limit} OFFSET ${(page.page - 1) * page.limit}
      `),
      tx.execute(sql`SELECT COUNT(*)::int AS total FROM (${source}) AS certs`),
    ]);

    return {
      rows: result.rows.map((row) => toCertificationDbRow(CertificationSqlRowSchema.parse(row))),
      total: CertificationCountSchema.parse(counted.rows[0]).total,
    };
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
}

const CertificationSqlRowSchema = z.object({
  id: z.string(),
  kind: z.enum(['PRODUCT_OCOP', 'VENDOR_FACILITY']),
  certificate_number: z.string(),
  issuing_authority: z.string(),
  expires_at: z.coerce.date(),
  vendor_id: z.string(),
  vendor_name: z.string(),
  product_id: z.string().nullable(),
  product_name: z.string().nullable(),
  star_rating: z.number().nullable(),
  hidden: z.boolean(),
});

const CertificationCountSchema = z.object({ total: z.number() });

function toCertificationDbRow(row: z.infer<typeof CertificationSqlRowSchema>): CertificationDbRow {
  return {
    id: row.id,
    kind: row.kind,
    certificateNumber: row.certificate_number,
    issuingAuthority: row.issuing_authority,
    expiresAt: row.expires_at,
    vendorId: row.vendor_id,
    vendorName: row.vendor_name,
    product:
      row.product_id === null || row.product_name === null || row.star_rating === null
        ? null
        : { id: row.product_id, name: row.product_name, starRating: row.star_rating },
    hiddenProductCount: row.hidden ? 1 : 0,
  };
}

/**
 * Product and facility certificates under one column list, filtered. `null`
 * when no kind was asked for. `q` matches the certificate number, the vendor
 * and, for product papers, the product name.
 *
 * `hidden` is the product-only `HIDDEN_BY_THIS_CERTIFICATION`; facility papers
 * are not read by `catalog_product_is_public` (migration 0006), so false.
 */
function certificationSource(
  filter: CertificationFilter,
  kinds: readonly ('PRODUCT_OCOP' | 'VENDOR_FACILITY')[],
): SQL | null {
  const branches: SQL[] = [];

  if (kinds.includes('PRODUCT_OCOP')) {
    const vendorName = sql`COALESCE(${vendors.displayName}, ${vendors.name})`;
    branches.push(sql`
      SELECT ${productCertifications.id} AS id,
             'PRODUCT_OCOP'::text AS kind,
             ${productCertifications.certificateNumber} AS certificate_number,
             ${productCertifications.issuingAuthority} AS issuing_authority,
             ${productCertifications.expiresAt} AS expires_at,
             ${vendors.id} AS vendor_id,
             ${vendorName} AS vendor_name,
             ${products.id} AS product_id,
             ${products.name} AS product_name,
             ${productCertifications.starRating}::int AS star_rating,
             ${HIDDEN_BY_THIS_CERTIFICATION} AS hidden
      FROM ${productCertifications}
      INNER JOIN ${products} ON ${products.id} = ${productCertifications.productId}
      INNER JOIN ${vendors} ON ${vendors.id} = ${productCertifications.vendorId}
      WHERE ${and(
        CURRENT_PRODUCT_CERTIFICATION,
        expiryPredicate(productCertifications.expiresAt, filter),
        filter.q === undefined
          ? undefined
          : or(
              sql`${productCertifications.certificateNumber} ILIKE ${likePattern(filter.q)}`,
              sql`${products.name} ILIKE ${likePattern(filter.q)}`,
              sql`${vendorName} ILIKE ${likePattern(filter.q)}`,
            ),
      )}`);
  }

  if (kinds.includes('VENDOR_FACILITY')) {
    const vendorName = sql`COALESCE(${vendors.displayName}, ${vendors.name})`;
    branches.push(sql`
      SELECT ${vendorCertifications.id} AS id,
             'VENDOR_FACILITY'::text AS kind,
             ${vendorCertifications.certificateNumber} AS certificate_number,
             ${vendorCertifications.issuingAuthority} AS issuing_authority,
             ${vendorCertifications.expiresAt} AS expires_at,
             ${vendors.id} AS vendor_id,
             ${vendorName} AS vendor_name,
             NULL::uuid AS product_id,
             NULL::text AS product_name,
             NULL::int AS star_rating,
             false AS hidden
      FROM ${vendorCertifications}
      INNER JOIN ${vendors} ON ${vendors.id} = ${vendorCertifications.vendorId}
      WHERE ${and(
        CURRENT_FACILITY_CERTIFICATION,
        expiryPredicate(vendorCertifications.expiresAt, filter),
        filter.q === undefined
          ? undefined
          : or(
              sql`${vendorCertifications.certificateNumber} ILIKE ${likePattern(filter.q)}`,
              sql`${vendorName} ILIKE ${likePattern(filter.q)}`,
            ),
      )}`);
  }

  return branches.length === 0 ? null : sql.join(branches, sql` UNION ALL `);
}

function expiryPredicate(
  column: typeof productCertifications.expiresAt | typeof vendorCertifications.expiresAt,
  filter: CertificationFilter,
): SQL | undefined {
  if (filter.state === 'ALL') return undefined;

  const horizon = new Date(filter.now.getTime() + filter.withinDays * MS_PER_DAY);

  if (filter.state === 'VALID') return gt(column, horizon);
  if (filter.state === 'EXPIRED') return lte(column, filter.now);
  if (filter.state === 'EXPIRING') return and(gt(column, filter.now), lte(column, horizon));
  return lte(column, horizon);
}
