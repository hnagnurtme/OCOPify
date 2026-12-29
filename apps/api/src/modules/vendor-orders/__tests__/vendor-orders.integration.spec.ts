import { randomUUID } from 'node:crypto';

import { Test, type TestingModule } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { ClsModule, ClsService } from 'nestjs-cls';
import { PinoLogger } from 'nestjs-pino';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { AuthContext } from '@/common/index.js';
import { getEnv } from '@/config/index.js';
import { DATABASE } from '@/core/database/drizzle.module.js';
import type { AppClsStore } from '@/core/database/request-context.js';
import * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { DisputeRetrievalService } from '@/modules/disputes/index.js';
import { ShipmentReturnsService } from '@/modules/logistics/index.js';
import { FinancialLedgerService } from '@/modules/payments/index.js';
import {
  VendorOrderNotFoundError,
  VendorOrderTransitionError,
} from '@/modules/vendor-orders/errors/vendor-order.errors.js';
import { SubOrderLifecycleService } from '@/modules/vendor-orders/sub-order-lifecycle.service.js';
import { VendorOrdersRepository } from '@/modules/vendor-orders/vendor-orders.repository.js';
import { VendorOrdersService } from '@/modules/vendor-orders/vendor-orders.service.js';

/**
 * The order desk asserted against a real Postgres, connected as
 * `boilerplate_app` through `TransactionManager` — never as the owner, which is
 * not subject to the policies and would let a completely broken
 * `sub_orders_access_policy` pass this file (rule 08 §C2).
 *
 * Two cooperatives, one buyer, one sub-order and one shipment each. What has
 * to hold: A cannot read, step, or even learn the existence of B's sub-order or
 * B's shipment, and a step outside the state machine leaves
 * `order_state_history` untouched (plan/08 §6).
 *
 * `SubOrderLifecycleService` is provided for real rather than stubbed: `confirmation`
 * delegates to it, and a stub would turn the one assertion that matters — that
 * the delegation happens only after the ownership check — into a tautology.
 * It is never reached on B's row, which is the point.
 */
const env = getEnv();

const suffix = randomUUID();
const region = { id: randomUUID(), code: `R${suffix.slice(0, 6)}` };
const province = { id: randomUUID(), code: `P${suffix.slice(0, 6)}` };
const category = { id: randomUUID(), slug: `vo-cat-${suffix}` };
const vendorA = { id: randomUUID(), slug: `vo-a-${suffix}` };
const vendorB = { id: randomUUID(), slug: `vo-b-${suffix}` };
const staffUser = { id: randomUUID(), email: `vo-staff-${suffix}@ocopify.test` };
const buyer = { id: randomUUID(), email: `vo-buyer-${suffix}@ocopify.test` };
const productA = { id: randomUUID(), slug: `vo-prod-a-${suffix}` };
const productB = { id: randomUUID(), slug: `vo-prod-b-${suffix}` };
const variantA = { id: randomUUID(), sku: `vo-sku-a-${suffix}` };
const variantB = { id: randomUUID(), sku: `vo-sku-b-${suffix}` };
const orderA = { id: randomUUID(), code: `OCOP-VO-A-${suffix.slice(0, 8)}` };
const orderB = { id: randomUUID(), code: `OCOP-VO-B-${suffix.slice(0, 8)}` };
const subOrderA = { id: randomUUID(), code: `${orderA.code}-P1` };
const subOrderB = { id: randomUUID(), code: `${orderB.code}-P1` };
const shipmentA = { id: randomUUID(), tracking: `GHTK-VO-A-${suffix.slice(0, 8)}` };
const shipmentB = { id: randomUUID(), tracking: `GHTK-VO-B-${suffix.slice(0, 8)}` };

let appPool: Pool;
let ownerPool: Pool;
let moduleRef: TestingModule;
let service: VendorOrdersService;

/** Enough of the ledger for Nest to resolve `SubOrderLifecycleService`, no more. */
const ledgerDouble = {
  recordCodCollectedByCarrier: vi.fn(),
  recordSubOrderEscrowRelease: vi.fn(),
};

function authFor(vendorId: string): AuthContext {
  return {
    id: staffUser.id,
    email: staffUser.email,
    jti: randomUUID(),
    role: 'VENDOR_STAFF',
    activeVendorId: vendorId,
    activeVendorRole: 'STAFF',
    memberships: [{ vendorId, role: 'STAFF', status: 'ACTIVE' }],
  };
}

const ADDRESS = JSON.stringify({
  name: 'Nguyễn Thị Mai',
  phone: '0900000000',
  addressLine: '12 Lê Lợi',
  wardName: 'Phường 1',
  districtName: 'Quận 1',
  provinceName: 'TP Hồ Chí Minh',
  fullAddressText: '12 Lê Lợi, Phường 1, Quận 1, TP Hồ Chí Minh',
});

async function seedOrder(
  order: { id: string; code: string },
  sub: { id: string; code: string },
  ship: { id: string; tracking: string },
  vendorId: string,
  product: { id: string },
  variant: { id: string; sku: string },
  status: schema.SubOrderStatus,
): Promise<void> {
  await ownerPool.query(
    `INSERT INTO orders
       (id, order_code, numeric_order_code, buyer_id, idempotency_key, status,
        selected_payment_method, merchandise_subtotal_minor, shipping_total_minor,
        grand_total_minor, delivery_address_snapshot, expires_at)
     VALUES ($1, $2, $3, $4, $5, 'PAID', 'COD', 100000, 20000, 120000, $6::jsonb,
             now() + interval '1 day')`,
    [
      order.id,
      order.code,
      Math.floor(Math.random() * 1_000_000_000),
      buyer.id,
      randomUUID(),
      ADDRESS,
    ],
  );

  await ownerPool.query(
    `INSERT INTO sub_orders
       (id, sub_order_code, order_id, vendor_id, buyer_id, package_index, status,
        raw_subtotal_minor, sub_order_value_minor, shipping_fee_minor, payable_minor,
        commission_rate_bps, commission_amount_minor, vendor_net_earning_minor, confirm_by_at)
     VALUES ($1, $2, $3, $4, $5, 1, $6, 100000, 100000, 20000, 120000, 800, 8000, 92000,
             now() - interval '1 hour')`,
    [sub.id, sub.code, order.id, vendorId, buyer.id, status],
  );

  await ownerPool.query(
    `INSERT INTO order_items
       (id, order_id, sub_order_id, vendor_id, buyer_id, product_id, variant_id,
        product_name_snapshot, product_slug_snapshot, variant_name_snapshot, sku_snapshot,
        unit_label_snapshot, unit_price_minor, original_unit_price_minor, quantity,
        line_total_minor)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'Trà shan tuyết', 'tra-shan-tuyet', 'Hộp 250g', $8,
             'hộp', 50000, 50000, 2, 100000)`,
    [randomUUID(), order.id, sub.id, vendorId, buyer.id, product.id, variant.id, variant.sku],
  );

  await ownerPool.query(
    `INSERT INTO shipments
       (id, sub_order_id, order_id, vendor_id, carrier_code, tracking_code, shipping_status,
        cod_status, cod_amount_minor, shipping_fee_minor, weight_grams,
        sender_address_snapshot, recipient_address_snapshot)
     VALUES ($1, $2, $3, $4, 'GHTK', $5, 'READY_TO_PICK', 'UNCOLLECTED', 120000, 20000, 500,
             $6::jsonb, $6::jsonb)`,
    [ship.id, sub.id, order.id, vendorId, ship.tracking, ADDRESS],
  );
}

beforeAll(async () => {
  appPool = new Pool({ connectionString: env.DATABASE_URL, max: 4 });
  ownerPool = new Pool({ connectionString: env.MIGRATION_DATABASE_URL, max: 1 });

  await ownerPool.query(
    `INSERT INTO regions (id, code, slug, name, is_active) VALUES ($1, $2, $3, 'VO Region', true)`,
    [region.id, region.code, `vo-region-${suffix}`],
  );
  await ownerPool.query(
    `INSERT INTO provinces (id, code, name, region_id, is_active)
     VALUES ($1, $2, 'VO Province', $3, true)`,
    [province.id, province.code, region.id],
  );
  await ownerPool.query(
    `INSERT INTO categories (id, name, slug, is_active) VALUES ($1, 'VO Category', $2, true)`,
    [category.id, category.slug],
  );
  await ownerPool.query(
    `INSERT INTO vendors (id, name, slug, is_active)
     VALUES ($1, 'VO A', $2, true), ($3, 'VO B', $4, true)`,
    [vendorA.id, vendorA.slug, vendorB.id, vendorB.slug],
  );
  await ownerPool.query(
    `INSERT INTO users (id, email, password_hash, full_name, role, vendor_id)
     VALUES ($1, $2, 'x', 'VO Staff', 'VENDOR_STAFF', $3),
            ($4, $5, 'x', 'VO Buyer', 'CUSTOMER', NULL)`,
    [staffUser.id, staffUser.email, vendorA.id, buyer.id, buyer.email],
  );
  await ownerPool.query(
    `INSERT INTO products (id, vendor_id, category_id, origin_province_id, name, slug, status, published_at)
     VALUES ($1, $2, $3, $4, 'VO Product A', $5, 'PUBLISHED', now()),
            ($6, $7, $3, $4, 'VO Product B', $8, 'PUBLISHED', now())`,
    [
      productA.id,
      vendorA.id,
      category.id,
      province.id,
      productA.slug,
      productB.id,
      vendorB.id,
      productB.slug,
    ],
  );
  await ownerPool.query(
    `INSERT INTO product_variants
       (id, product_id, vendor_id, sku, name, price_minor, stock_quantity, is_active, is_default)
     VALUES ($1, $2, $3, $4, 'Hộp 250g', 50000, 10, true, true),
            ($5, $6, $7, $8, 'Hộp 250g', 50000, 10, true, true)`,
    [
      variantA.id,
      productA.id,
      vendorA.id,
      variantA.sku,
      variantB.id,
      productB.id,
      vendorB.id,
      variantB.sku,
    ],
  );

  await seedOrder(orderA, subOrderA, shipmentA, vendorA.id, productA, variantA, 'CONFIRMED');
  await seedOrder(orderB, subOrderB, shipmentB, vendorB.id, productB, variantB, 'CONFIRMED');

  moduleRef = await Test.createTestingModule({
    imports: [ClsModule.forRoot()],
    providers: [
      TransactionManager,
      VendorOrdersRepository,
      VendorOrdersService,
      SubOrderLifecycleService,
      ShipmentReturnsService,
      // No dispute retrieval is open in this suite (DR-0057 B3).
      {
        provide: DisputeRetrievalService,
        useValue: { hasOpenRetrieval: vi.fn().mockResolvedValue(false), receive: vi.fn() },
      },
      { provide: DATABASE, useValue: drizzle(appPool, { schema, casing: 'snake_case' }) },
      { provide: PinoLogger, useValue: { setContext: vi.fn(), warn: vi.fn() } },
      // The ledger is only reached from the shipment and payout paths, neither
      // of which this suite exercises; `confirmSubOrder` and
      // `reviewCancelRequest` never touch it.
      { provide: FinancialLedgerService, useValue: ledgerDouble },
    ],
  }).compile();

  service = moduleRef.get(VendorOrdersService);
  moduleRef.get<ClsService<AppClsStore>>(ClsService);
});

afterAll(async () => {
  await moduleRef.close();
  await ownerPool.query('DELETE FROM order_state_history WHERE order_id = ANY($1)', [
    [orderA.id, orderB.id],
  ]);
  await ownerPool.query('DELETE FROM shipments WHERE order_id = ANY($1)', [[orderA.id, orderB.id]]);
  await ownerPool.query('DELETE FROM order_items WHERE order_id = ANY($1)', [
    [orderA.id, orderB.id],
  ]);
  await ownerPool.query('DELETE FROM sub_orders WHERE order_id = ANY($1)', [
    [orderA.id, orderB.id],
  ]);
  await ownerPool.query('DELETE FROM orders WHERE id = ANY($1)', [[orderA.id, orderB.id]]);
  await ownerPool.query('DELETE FROM product_variants WHERE vendor_id = ANY($1)', [
    [vendorA.id, vendorB.id],
  ]);
  await ownerPool.query('DELETE FROM products WHERE vendor_id = ANY($1)', [
    [vendorA.id, vendorB.id],
  ]);
  await ownerPool.query('DELETE FROM users WHERE id = ANY($1)', [[staffUser.id, buyer.id]]);
  await ownerPool.query('DELETE FROM vendors WHERE id = ANY($1)', [[vendorA.id, vendorB.id]]);
  await ownerPool.query('DELETE FROM categories WHERE id = $1', [category.id]);
  await ownerPool.query('DELETE FROM provinces WHERE id = $1', [province.id]);
  await ownerPool.query('DELETE FROM regions WHERE id = $1', [region.id]);
  await Promise.all([appPool.end(), ownerPool.end()]);
});

async function historyCount(subOrderId: string): Promise<number> {
  const result = await ownerPool.query<{ total: string }>(
    'SELECT COUNT(*)::text AS total FROM order_state_history WHERE sub_order_id = $1',
    [subOrderId],
  );
  return Number(result.rows[0]?.total ?? '0');
}

describe('VendorOrdersService — cách ly hai hợp tác xã', () => {
  it('chỉ liệt kê đơn hàng con của gian hàng trong phiên', async () => {
    const result = await service.listOrders(
      { page: 1, limit: 50, sortOrder: 'desc' },
      authFor(vendorA.id),
    );

    const codes = result.items.map((item) => item.subOrderCode);
    expect(codes).toContain(subOrderA.code);
    expect(codes).not.toContain(subOrderB.code);
  });

  it('không đọc được chi tiết đơn hàng con của gian hàng khác', async () => {
    await expect(service.getOrder(subOrderB.code, authFor(vendorA.id))).rejects.toBeInstanceOf(
      VendorOrderNotFoundError,
    );
  });

  it('không nhìn thấy vận đơn của gian hàng khác trong chi tiết đơn của mình', async () => {
    const detail = await service.getOrder(subOrderA.code, authFor(vendorA.id));

    expect(detail.shipment?.trackingCode).toBe(shipmentA.tracking);
    expect(detail.shipment?.trackingCode).not.toBe(shipmentB.tracking);
    expect(detail.items).toHaveLength(1);
  });

  it('đếm thống kê chỉ trên đơn của gian hàng trong phiên', async () => {
    const [statsA, statsB] = await Promise.all([
      service.getStats(authFor(vendorA.id)),
      service.getStats(authFor(vendorB.id)),
    ]);

    expect(statsA.total).toBe(1);
    expect(statsB.total).toBe(1);
  });

  it('không chuyển được trạng thái đơn hàng con của gian hàng khác', async () => {
    const before = await historyCount(subOrderB.id);

    await expect(service.startPacking(subOrderB.code, authFor(vendorA.id))).rejects.toBeInstanceOf(
      VendorOrderNotFoundError,
    );

    expect(await historyCount(subOrderB.id)).toBe(before);
  });
});

describe('VendorOrdersService — luật chuyển trạng thái trên dữ liệu thật', () => {
  it('bước ngoài luật không ghi dòng order_state_history nào', async () => {
    const before = await historyCount(subOrderA.id);

    // CONFIRMED is not AWAITING_CONFIRMATION, so confirming again is refused.
    await expect(service.confirmOrder(subOrderA.code, authFor(vendorA.id))).rejects.toBeInstanceOf(
      VendorOrderTransitionError,
    );
    // And it is not PACKING either, so a handover is refused as well.
    await expect(service.handOver(subOrderA.code, {}, authFor(vendorA.id))).rejects.toBeInstanceOf(
      VendorOrderTransitionError,
    );

    expect(await historyCount(subOrderA.id)).toBe(before);
  });

  it('đóng gói rồi bàn giao: mỗi bước đúng một dòng lịch sử, vận đơn sang PICKED', async () => {
    const before = await historyCount(subOrderA.id);

    const packed = await service.startPacking(subOrderA.code, authFor(vendorA.id));
    expect(packed.status).toBe('PACKING');
    expect(await historyCount(subOrderA.id)).toBe(before + 1);

    const shipped = await service.handOver(
      subOrderA.code,
      { carrierNotes: 'Giao buổi sáng' },
      authFor(vendorA.id),
    );
    expect(shipped.status).toBe('SHIPPING');
    expect(shipped.shipment?.shippingStatus).toBe('PICKED');
    expect(shipped.shipment?.carrierNotes).toBe('Giao buổi sáng');
    expect(shipped.shippedAt).not.toBeNull();
    expect(await historyCount(subOrderA.id)).toBe(before + 2);
  });

  it('bàn giao lần hai bị từ chối và không ghi thêm lịch sử', async () => {
    const before = await historyCount(subOrderA.id);

    await expect(service.handOver(subOrderA.code, {}, authFor(vendorA.id))).rejects.toBeInstanceOf(
      VendorOrderTransitionError,
    );

    expect(await historyCount(subOrderA.id)).toBe(before);
  });
});
