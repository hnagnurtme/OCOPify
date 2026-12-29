import { createHash } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';
import { aliasedTable, and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { STORAGE_PROVIDER, type StorageProvider } from '@/integrations/storage/index.js';
import { MS_PER_DAY } from '@/modules/admin-finance/admin-finance.constants.js';
import { paymentOrderCodeOf } from '@/modules/admin-finance/finance-payouts.service.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';

import {
  DEFAULT_DEMO_BATCH,
  defaultDemoSeedConfig,
  DEMO_NOTE,
  DEMO_SEED_AUDIT_ACTION,
  type DemoSeedConfig,
} from './demo-seed.config.js';
import {
  buildDemoPlan,
  type CatalogueProduct,
  type DemoCatalogue,
  type DemoEvent,
  type DemoPlan,
  localDay,
  type PlannedOrder,
  type PlannedPayoutBatch,
} from './demo-seed.plan.js';
import {
  type LedgerBaseline,
  readLedgerBaseline,
  verifyDatabase,
  verifyPlan,
} from './demo-seed.verify.js';

const INSERT_CHUNK = 200;
const PERIOD_MS = 7 * MS_PER_DAY;

export interface DemoSeedOptions {
  apply: boolean;
  batch?: string | undefined;
  asOf?: Date | undefined;
  /** Overrides for tests. */
  config?: Partial<Pick<DemoSeedConfig, 'buyerCount' | 'ordersPerMonth'>> | undefined;
  /** Restricts the catalogue to these shops; used by tests. */
  vendorIds?: readonly string[] | undefined;
  onProgress?: ((message: string) => void) | undefined;
}

export interface DemoSeedReport {
  plan: DemoPlan;
  /** The batch had been started before; its cut-off was kept. */
  resumed: boolean;
  applied: boolean;
  problems: string[];
}

/** What the first run of a batch leaves in the audit log, and later runs read back. */
interface BatchMarker {
  asOf: string;
  fingerprint: string;
  baseline: LedgerBaseline;
}

/**
 * Writes the simulated orders, reviews and money movements of plan/17.
 *
 * Money goes through `FinancialLedgerService` in the order it moved, one
 * transaction per week of data so live payments never wait long for the ledger
 * lock. Ids depend only on the batch, so a run that stopped halfway can be
 * repeated: what exists is skipped. It raises no outbox event, calls no gateway
 * or carrier, and takes no stock.
 */
@Injectable()
export class DemoSeedService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(FinancialLedgerService) private readonly ledger: FinancialLedgerService,
    @Inject(STORAGE_PROVIDER) private readonly storage: StorageProvider,
  ) {}

  async run(options: DemoSeedOptions): Promise<DemoSeedReport> {
    const batch = options.batch ?? DEFAULT_DEMO_BATCH;
    const { catalogue, marker, adminId, baseline } = await this.txManager.runAsAdmin(
      'demo-seed:read',
      async (tx) => ({
        catalogue: await this.readCatalogue(tx, options.vendorIds),
        marker: await this.readMarker(tx, batch),
        adminId: await this.readApprover(tx),
        baseline: await readLedgerBaseline(tx),
      }),
    );
    const asOf = marker === null ? (options.asOf ?? new Date()) : new Date(marker.asOf);
    const plan = buildDemoPlan(catalogue, {
      ...defaultDemoSeedConfig(asOf, batch),
      ...options.config,
    });
    const report: DemoSeedReport = {
      plan,
      resumed: marker !== null,
      applied: false,
      problems: verifyPlan(plan),
    };
    const fingerprint = fingerprintOf(plan);
    if (marker !== null && marker.fingerprint !== fingerprint) {
      report.problems.push('The catalogue changed since this batch started; it cannot be resumed');
    }
    if (!options.apply || report.problems.length > 0) return report;

    const start: BatchMarker = marker ?? { asOf: asOf.toISOString(), fingerprint, baseline };
    await this.txManager.runAsAdmin('demo-seed:buyers', async (tx) => {
      await insertAll(
        plan.buyers.map(({ user }) => user),
        (rows) => tx.insert(schema.users).values(rows).onConflictDoNothing(),
      );
      await insertAll(
        plan.buyers.map(({ address }) => address),
        (rows) => tx.insert(schema.userAddresses).values(rows).onConflictDoNothing(),
      );
      if (marker === null) {
        await tx.insert(schema.auditLogs).values({
          action: DEMO_SEED_AUDIT_ACTION,
          resourceType: 'DemoSeed',
          resourceId: batch,
          afterState: {
            ...start,
            buyers: plan.buyers.length,
            orders: plan.orders.length,
            reviews: plan.reviews.length,
            payoutBatches: plan.payoutBatches.length,
          },
        });
      }
    });

    for (const events of byPeriod(plan.events)) {
      await this.txManager.runAsAdmin('demo-seed:period', (tx) =>
        this.writePeriod(tx, events, adminId),
      );
      const first = events[0];
      if (first !== undefined) {
        options.onProgress?.(`week of ${localDay(first.at)}: ${String(events.length)} events`);
      }
    }

    report.applied = true;
    report.problems = await this.txManager.runAsAdmin('demo-seed:verify', (tx) =>
      verifyDatabase(tx, plan, start.baseline),
    );
    return report;
  }

  private async writePeriod(tx: Tx, events: DemoEvent[], adminId: string): Promise<void> {
    const placed = events.flatMap((event) => (event.kind === 'ORDER_PLACED' ? [event.order] : []));
    await insertOrders(tx, placed);
    await insertAll(
      events.flatMap((event) => (event.kind === 'REVIEW' ? [event.review] : [])),
      (rows) => tx.insert(schema.productReviews).values(rows).onConflictDoNothing(),
    );
    // One at a time: the ledger is a chain, so the order of the entries matters.
    for (const event of events) await this.writeMoney(tx, event, adminId);
  }

  private async writeMoney(tx: Tx, event: DemoEvent, adminId: string): Promise<void> {
    const occurredAt = event.at;
    switch (event.kind) {
      case 'ORDER_PLACED':
      case 'REVIEW':
        return;
      case 'PAYMENT_IN': {
        const { order, payment } = event.order;
        if (payment === null) return;
        await this.ledger.recordOrderPaymentInEscrow(tx, {
          order,
          payment,
          webhookEventId: null,
          bankStatementDetails: { transferDescription: DEMO_NOTE },
          occurredAt,
        });
        return;
      }
      case 'REFUND_OUT': {
        const { order, refund } = event.order;
        if (refund === null) return;
        await this.ledger.recordCustomerRefundOut(tx, { order, refund, occurredAt });
        return;
      }
      case 'COD_COLLECTED':
        await this.ledger.recordCodCollectedByCarrier(tx, {
          order: event.order.order,
          subOrder: event.pack.subOrder,
          shipment: event.pack.shipment,
          codAmountMinor: event.pack.shipment.codAmountMinor,
          occurredAt,
        });
        return;
      case 'RECONCILIATION_CREATED': {
        const { row, parcels } = event.reconciliation;
        await tx.insert(schema.carrierReconciliations).values(row).onConflictDoNothing();
        await tx
          .update(schema.shipments)
          .set({ reconciliationId: row.id, updatedAt: occurredAt })
          .where(
            and(
              inArray(
                schema.shipments.id,
                parcels.map(({ pack }) => pack.shipment.id),
              ),
              isNull(schema.shipments.reconciliationId),
            ),
          );
        return;
      }
      case 'RECONCILIATION_SETTLED': {
        const { row, parcels } = event.reconciliation;
        await this.ledger.recordCarrierReconciliationSettlement(tx, {
          reconciliation: row,
          shipments: parcels.map(({ order, pack }) => ({
            order: order.order,
            subOrder: pack.subOrder,
            shipment: pack.shipment,
          })),
          occurredAt,
        });
        return;
      }
      case 'PAYOUT_DRAWN':
        await this.drawPayout(tx, event.batch, adminId);
        return;
      case 'PAYOUT_PAID':
        await this.payPayout(tx, event.batch, occurredAt);
        return;
    }
  }

  /** The batch goes in with its final status; the packages follow it as `PROCESSING`. */
  private async drawPayout(tx: Tx, batch: PlannedPayoutBatch, adminId: string): Promise<void> {
    const inserted = await tx
      .insert(schema.payoutBatches)
      .values({
        id: batch.id,
        batchCode: batch.code,
        periodStart: batch.periodStart,
        periodEnd: batch.periodEnd,
        status: batch.status,
        itemCount: batch.lines.length,
        totalNetMinor: batch.lines.reduce((sum, line) => sum + line.netMinor, 0),
        lockedAt: batch.lockedAt,
        lockedByUserId: batch.lockedAt === null ? null : adminId,
        approvedAt: batch.paidAt,
        approvedByUserId: batch.paidAt === null ? null : adminId,
        paidAt: batch.paidAt,
        note: DEMO_NOTE,
        createdAt: batch.createdAt,
        updatedAt: batch.paidAt ?? batch.lockedAt ?? batch.createdAt,
      })
      .onConflictDoNothing({ target: schema.payoutBatches.id })
      .returning({ id: schema.payoutBatches.id });
    // Already drawn by an earlier run: an accountant may have moved it on since.
    if (inserted.length === 0) return;

    const accounts = await tx
      .select()
      .from(schema.vendorPayoutAccounts)
      .where(
        and(
          eq(schema.vendorPayoutAccounts.status, 'ACTIVE'),
          inArray(
            schema.vendorPayoutAccounts.vendorId,
            batch.lines.map((line) => line.vendorId),
          ),
        ),
      );
    const accountOf = new Map(accounts.map((account) => [account.vendorId, account]));
    for (const line of batch.lines) {
      const account = accountOf.get(line.vendorId);
      const isPaid = batch.paidAt !== null;
      await tx.insert(schema.payoutItems).values({
        id: line.id,
        batchId: batch.id,
        vendorId: line.vendorId,
        status: isPaid ? 'PAID' : 'PENDING',
        orderCount: line.packages.length,
        grossAmountMinor: line.grossMinor,
        commissionAmountMinor: line.commissionMinor,
        deductionAmountMinor: 0,
        netAmountMinor: line.netMinor,
        sourceApplicationId: account?.sourceApplicationId ?? null,
        beneficiaryBankCode: account?.bankCode ?? null,
        beneficiaryBankName: account?.bankName ?? null,
        beneficiaryAccountNumber: account?.accountNumber ?? null,
        beneficiaryAccountHolder: account?.accountHolder ?? null,
        paymentOrderCode: isPaid ? paymentOrderCodeOf(batch.code, line.id) : null,
        approvedAt: batch.paidAt,
        approvedByUserId: isPaid ? adminId : null,
        paidAt: batch.paidAt,
        createdAt: batch.createdAt,
        updatedAt: batch.paidAt ?? batch.createdAt,
      });
      await tx.insert(schema.payoutItemSubOrders).values(
        line.packages.map(({ pack }) => ({
          payoutItemId: line.id,
          subOrderId: pack.subOrder.id,
          vendorId: line.vendorId,
          netAmountMinor: pack.subOrder.vendorNetEarningMinor,
          createdAt: batch.createdAt,
        })),
      );
      await tx
        .update(schema.subOrders)
        .set({ payoutStatus: 'PROCESSING', updatedAt: batch.createdAt })
        .where(
          and(
            inArray(
              schema.subOrders.id,
              line.packages.map(({ pack }) => pack.subOrder.id),
            ),
            inArray(schema.subOrders.payoutStatus, ['HOLDING', 'ELIGIBLE']),
          ),
        );
    }
  }

  private async payPayout(tx: Tx, batch: PlannedPayoutBatch, occurredAt: Date): Promise<void> {
    for (const line of batch.lines) {
      const bankTransferRef = paymentOrderCodeOf(batch.code, line.id);
      for (const { order, pack } of line.packages) {
        const { subOrder } = pack;
        await tx
          .update(schema.subOrders)
          .set({ payoutStatus: 'PAID', escrowStatus: 'RELEASED', updatedAt: occurredAt })
          .where(
            and(
              eq(schema.subOrders.id, subOrder.id),
              eq(schema.subOrders.payoutStatus, 'PROCESSING'),
            ),
          );
        await this.ledger.recordSubOrderEscrowRelease(tx, {
          order: order.order,
          subOrder,
          occurredAt,
        });
        await this.ledger.recordVendorPayout(tx, {
          subOrder,
          bankTransferRef,
          recipientBankSnapshot: { payoutBatchCode: batch.code, note: DEMO_NOTE },
          occurredAt,
        });
      }
    }
  }

  private async readMarker(tx: Tx, batch: string): Promise<BatchMarker | null> {
    const [row] = await tx
      .select({ state: schema.auditLogs.afterState })
      .from(schema.auditLogs)
      .where(
        and(
          eq(schema.auditLogs.action, DEMO_SEED_AUDIT_ACTION),
          eq(schema.auditLogs.resourceId, batch),
        ),
      )
      .limit(1);
    return row === undefined ? null : (row.state as BatchMarker);
  }

  /** The database requires a named approver on paid batches: the oldest full platform admin. */
  private async readApprover(tx: Tx): Promise<string> {
    const [row] = await tx
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(
          eq(schema.users.role, 'PLATFORM_ADMIN'),
          isNull(schema.users.platformDesk),
          isNull(schema.users.deletedAt),
        ),
      )
      .orderBy(asc(schema.users.createdAt))
      .limit(1);
    if (row === undefined) throw new Error('No platform admin to approve the payout batches');
    return row.id;
  }

  private async readCatalogue(
    tx: Tx,
    vendorIds: readonly string[] | undefined,
  ): Promise<DemoCatalogue> {
    const parents = aliasedTable(schema.categories, 'parent_categories');
    const rows = await tx
      .select({
        product: schema.products,
        variant: schema.productVariants,
        vendor: schema.vendors,
        provinceName: schema.provinces.name,
        regionId: schema.provinces.regionId,
        categorySlug: schema.categories.slug,
        parentCategorySlug: parents.slug,
        thumbnailKey: schema.mediaAssets.storageKey,
        starRating: schema.productCertifications.starRating,
        certificateNumber: schema.productCertifications.certificateNumber,
      })
      .from(schema.products)
      .innerJoin(
        schema.productVariants,
        and(
          eq(schema.productVariants.productId, schema.products.id),
          eq(schema.productVariants.isActive, true),
          isNull(schema.productVariants.deletedAt),
        ),
      )
      .innerJoin(schema.vendors, eq(schema.vendors.id, schema.products.vendorId))
      .leftJoin(schema.provinces, eq(schema.provinces.id, schema.vendors.provinceId))
      .leftJoin(schema.categories, eq(schema.categories.id, schema.products.categoryId))
      .leftJoin(parents, eq(parents.id, schema.categories.parentId))
      .leftJoin(
        schema.productImages,
        and(
          eq(schema.productImages.productId, schema.products.id),
          eq(schema.productImages.sortOrder, 0),
          isNull(schema.productImages.deletedAt),
        ),
      )
      .leftJoin(schema.mediaAssets, eq(schema.mediaAssets.id, schema.productImages.assetId))
      .leftJoin(
        schema.productCertifications,
        and(
          eq(schema.productCertifications.productId, schema.products.id),
          eq(schema.productCertifications.isCurrent, true),
          eq(schema.productCertifications.status, 'VERIFIED'),
          isNull(schema.productCertifications.deletedAt),
        ),
      )
      .where(
        and(
          eq(schema.products.status, 'PUBLISHED'),
          isNull(schema.products.deletedAt),
          eq(schema.vendors.isActive, true),
          isNull(schema.vendors.deletedAt),
          vendorIds === undefined ? undefined : inArray(schema.vendors.id, [...vendorIds]),
        ),
      )
      .orderBy(asc(schema.products.slug), asc(schema.productVariants.sku));

    const accounts = await tx
      .select({ vendorId: schema.vendorPayoutAccounts.vendorId })
      .from(schema.vendorPayoutAccounts)
      .where(eq(schema.vendorPayoutAccounts.status, 'ACTIVE'));
    const payable = new Set(accounts.map(({ vendorId }) => vendorId));

    const products = new Map<string, CatalogueProduct>();
    for (const row of rows) {
      const product = products.get(row.product.id) ?? {
        id: row.product.id,
        slug: row.product.slug,
        name: row.product.name,
        thumbnailUrl:
          row.thumbnailKey === null ? null : this.storage.getPublicUrl(row.thumbnailKey),
        categorySlug: row.categorySlug,
        parentCategorySlug: row.parentCategorySlug,
        starRating: row.starRating,
        certificateNumber: row.certificateNumber,
        vendor: {
          id: row.vendor.id,
          name: row.vendor.name,
          slug: row.vendor.slug,
          provinceId: row.vendor.provinceId,
          provinceName: row.provinceName,
          regionId: row.regionId,
          canBePaid: payable.has(row.vendor.id),
        },
        variants: [],
      };
      if (!product.variants.some(({ id }) => id === row.variant.id)) {
        product.variants.push({
          id: row.variant.id,
          sku: row.variant.sku,
          name: row.variant.name,
          priceMinor: Number(row.variant.priceMinor),
          attributes: row.variant.attributes,
          shelfLifeDays: row.variant.shelfLifeDays,
        });
      }
      products.set(product.id, product);
    }

    const provinces = await tx
      .select({
        id: schema.provinces.id,
        code: schema.provinces.code,
        name: schema.provinces.name,
        regionId: schema.provinces.regionId,
        wards: sql<string[]>`array_agg(${schema.wards.name} ORDER BY ${schema.wards.code})`,
      })
      .from(schema.provinces)
      .innerJoin(
        schema.wards,
        and(eq(schema.wards.provinceId, schema.provinces.id), eq(schema.wards.isActive, true)),
      )
      .where(eq(schema.provinces.isActive, true))
      .groupBy(schema.provinces.id)
      .orderBy(asc(schema.provinces.code));

    return { products: [...products.values()], provinces };
  }
}

async function insertOrders(tx: Tx, placed: readonly PlannedOrder[]): Promise<void> {
  const packages = placed.flatMap((planned) => planned.packages);
  await insertAll(
    placed.map(({ order }) => order),
    (rows) =>
      tx.insert(schema.orders).values(rows).onConflictDoNothing({ target: schema.orders.id }),
  );
  await insertAll(
    packages.map(({ subOrder }) => subOrder),
    (rows) =>
      tx.insert(schema.subOrders).values(rows).onConflictDoNothing({ target: schema.subOrders.id }),
  );
  // The statement does not exist yet; it links its parcels when it is created.
  await insertAll(
    packages.map(({ shipment }) => ({ ...shipment, reconciliationId: null })),
    (rows) =>
      tx.insert(schema.shipments).values(rows).onConflictDoNothing({ target: schema.shipments.id }),
  );
  await insertAll(
    packages.flatMap(({ items }) => items),
    (rows) =>
      tx
        .insert(schema.orderItems)
        .values(rows)
        .onConflictDoNothing({ target: schema.orderItems.id }),
  );
  await insertAll(
    placed.flatMap(({ payment }) => (payment === null ? [] : [payment])),
    (rows) =>
      tx.insert(schema.payments).values(rows).onConflictDoNothing({ target: schema.payments.id }),
  );
  await insertAll(
    placed.flatMap(({ refund }) => (refund === null ? [] : [refund])),
    (rows) =>
      tx.insert(schema.refunds).values(rows).onConflictDoNothing({ target: schema.refunds.id }),
  );
  await insertAll(
    placed.flatMap(({ history }) => history),
    (rows) => tx.insert(schema.orderStateHistory).values(rows).onConflictDoNothing(),
  );
}

async function insertAll<T>(
  rows: readonly T[],
  insert: (chunk: T[]) => PromiseLike<unknown>,
): Promise<void> {
  for (let index = 0; index < rows.length; index += INSERT_CHUNK) {
    await insert(rows.slice(index, index + INSERT_CHUNK));
  }
}

function byPeriod(events: readonly DemoEvent[]): DemoEvent[][] {
  const periods = new Map<number, DemoEvent[]>();
  for (const event of events) {
    const key = Math.floor(event.at.getTime() / PERIOD_MS);
    const period = periods.get(key) ?? [];
    period.push(event);
    periods.set(key, period);
  }
  return [...periods.values()];
}

function fingerprintOf(plan: DemoPlan): string {
  const hash = createHash('sha256');
  for (const { order } of plan.orders) {
    hash.update(`${order.id}|${order.status}|${String(order.grandTotalMinor)}\n`);
  }
  for (const review of plan.reviews) hash.update(`${review.id}|${review.content}\n`);
  return hash.digest('hex');
}
