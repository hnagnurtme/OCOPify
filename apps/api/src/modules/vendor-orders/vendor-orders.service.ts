import { subject } from '@casl/ability';
import { Inject, Injectable } from '@nestjs/common';

import { defineAbilityFor, type PaginationMeta } from '@repo/shared-types';

import type { AuthContext } from '@/common/index.js';
import type { Tx } from '@/core/database/drizzle.module.js';
import type * as schema from '@/core/database/schema/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';
import { DisputeRetrievalService } from '@/modules/disputes/index.js';
import { ShipmentReturnsService } from '@/modules/logistics/index.js';
import {
  deriveOrderCodeFromSubOrderCode,
  insertOrderLifecycleNotification,
} from '@/modules/user-profile/index.js';

import type { QueryVendorOrdersDto } from './dto/query-vendor-orders.dto.js';
import type {
  HandoverSubOrderDto,
  ReturnReceiptDto,
  ReviewVendorCancelDto,
} from './dto/vendor-order-action.dto.js';
import {
  VendorOrderContextRequiredError,
  VendorOrderNotFoundError,
  VendorOrderShipmentMissingError,
  VendorOrderTransitionError,
} from './errors/vendor-order.errors.js';
import { SubOrderLifecycleService } from './sub-order-lifecycle.service.js';
import { toVendorOrderDetail, toVendorOrderSummary } from './vendor-order.mapper.js';
import { VendorOrdersRepository, type VendorSubOrderRow } from './vendor-orders.repository.js';
import type {
  VendorOrderDetail,
  VendorOrderStats,
  VendorOrderSummary,
} from './vendor-orders.response.js';

export interface VendorOrderListResult {
  items: VendorOrderSummary[];
  meta: PaginationMeta;
}

/**
 * The two steps this module performs itself.
 *
 * Deliberately not a second copy of a bigger matrix: `confirmation` and
 * `cancel-review` are executed by `SubOrderLifecycleService`, which owns their
 * rules, and the shipping side of `handover` is checked against the shipment's
 * own `READY_TO_PICK` state. The courier cannot take that step itself (DR-0068). What is left is
 * exactly the two edges `plan/08-vendor-orders-finance-dashboard.md` §4.1
 * names, and both are inside `ck_sub_orders_status`.
 */
const VENDOR_ACTION_TRANSITIONS = {
  packing: { from: 'CONFIRMED', to: 'PACKING' },
  handover: { from: 'PACKING', to: 'SHIPPING' },
} as const satisfies Record<string, { from: schema.SubOrderStatus; to: schema.SubOrderStatus }>;

const EMPTY_STATUS_COUNTS: VendorOrderStats['byStatus'] = {
  PENDING_PAYMENT: 0,
  AWAITING_CONFIRMATION: 0,
  CONFIRMED: 0,
  PACKING: 0,
  SHIPPING: 0,
  DELIVERED: 0,
  COMPLETED: 0,
  CANCELLED: 0,
  DISPUTED: 0,
  RETURNED: 0,
};

/**
 * "Quản lý đơn hàng": the cooperative's own sub-orders, and the four steps it
 * may take on them.
 *
 * Three layers hold the line, in this order (plan/08 §4.1):
 *
 * 1. `@CheckPolicies((ability) => ability.can('manage', 'Order'))` on the
 *    controller — a type-level question, true for any ACTIVE shop membership.
 * 2. `assertOwns` here, which asks the same question again with
 *    `subject('Order', row)`. The string form ignores every condition and
 *    answers `true`; only the subject form compares `vendorId`.
 * 3. `sub_orders_access_policy`, because every statement runs inside
 *    `runInVendorContext`.
 *
 * Layer 3 would be enough on its own, which is the point: when one of the
 * other two is wrong the request still fails closed.
 */
@Injectable()
export class VendorOrdersService {
  constructor(
    @Inject(VendorOrdersRepository) private readonly repo: VendorOrdersRepository,
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(SubOrderLifecycleService) private readonly lifecycle: SubOrderLifecycleService,
    @Inject(ShipmentReturnsService) private readonly returnsService: ShipmentReturnsService,
    @Inject(DisputeRetrievalService) private readonly retrievals: DisputeRetrievalService,
  ) {}

  async listOrders(query: QueryVendorOrdersDto, user: AuthContext): Promise<VendorOrderListResult> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const { rows, total } = await this.repo.findForVendor(vendorId, query, tx);

      return {
        items: rows.map(toVendorOrderSummary),
        meta: {
          page: query.page,
          limit: query.limit,
          total,
          totalPages: total === 0 ? 0 : Math.ceil(total / query.limit),
        },
      };
    });
  }

  async getStats(user: AuthContext): Promise<VendorOrderStats> {
    const vendorId = requireVendorId(user);
    const now = new Date();

    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const [counts, overdueConfirmationCount] = await Promise.all([
        this.repo.countByStatus(vendorId, tx),
        this.repo.countOverdueConfirmations(vendorId, now, tx),
      ]);

      // Every status is present with a zero rather than absent: a tab badge
      // that disappears reads as "no such queue", not as "nothing waiting".
      const byStatus = { ...EMPTY_STATUS_COUNTS };
      let total = 0;
      for (const row of counts) {
        byStatus[row.status] = row.total;
        total += row.total;
      }

      return { byStatus, total, overdueConfirmationCount };
    });
  }

  async getOrder(subOrderCode: string, user: AuthContext): Promise<VendorOrderDetail> {
    const vendorId = requireVendorId(user);

    return this.txManager.runInVendorContext(vendorId, async (tx) =>
      this.readDetail(subOrderCode, vendorId, user, tx),
    );
  }

  /**
   * `AWAITING_CONFIRMATION → CONFIRMED`.
   *
   * The ownership check happens here, in vendor mode; the write itself is
   * `SubOrderLifecycleService.confirmSubOrder`, reused whole so the status rule and
   * the `order_state_history` row it writes exist in exactly one place
   * (plan/08 §4.1, §5). That service opens its own admin-mode transaction, so
   * the two are separate transactions — acceptable because the first one only
   * reads, and the second re-reads the row and re-checks the status under its
   * own lock before writing anything.
   */
  async confirmOrder(subOrderCode: string, user: AuthContext): Promise<VendorOrderDetail> {
    const vendorId = requireVendorId(user);
    const row = await this.loadOwned(subOrderCode, vendorId, user);

    if (row.subOrder.status !== 'AWAITING_CONFIRMATION') {
      throw new VendorOrderTransitionError(row.subOrder.status, 'CONFIRMED');
    }

    await this.lifecycle.confirmSubOrder(row.subOrder.id);

    return this.txManager.runInVendorContext(vendorId, async (tx) =>
      this.readDetail(subOrderCode, vendorId, user, tx),
    );
  }

  /** `CONFIRMED → PACKING`. */
  async startPacking(subOrderCode: string, user: AuthContext): Promise<VendorOrderDetail> {
    const vendorId = requireVendorId(user);
    const { from, to } = VENDOR_ACTION_TRANSITIONS.packing;

    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const row = await this.readOwned(subOrderCode, vendorId, user, tx);
      if (row.subOrder.status !== from) {
        throw new VendorOrderTransitionError(row.subOrder.status, to);
      }

      const now = new Date();
      const updated = await this.repo.advanceStatus(
        vendorId,
        row.subOrder.id,
        from,
        to,
        {},
        now,
        tx,
      );
      if (updated === null) throw new VendorOrderTransitionError(row.subOrder.status, to);

      await this.recordStep(row.subOrder, from, to, 'Hợp tác xã bắt đầu đóng gói đơn hàng', tx);

      await insertOrderLifecycleNotification(tx, {
        userId: row.subOrder.buyerId,
        orderCode: deriveOrderCodeFromSubOrderCode(row.subOrder.subOrderCode),
        subOrderCode: row.subOrder.subOrderCode,
        event: 'ORDER_PACKING',
      });

      return this.readDetail(subOrderCode, vendorId, user, tx);
    });
  }

  /**
   * `PACKING → SHIPPING`, and the shipment with it.
   *
   * The shipment row was created at checkout (`checkout.service.ts:465`), so
   * this updates it and never inserts: a second row would give the courier two
   * tracking codes for one package. Only this step moves a forward
   * parcel off `READY_TO_PICK`; anything else the shipment already holds means
   * the courier has moved on without the shop, and the step is refused.
   */
  async handOver(
    subOrderCode: string,
    dto: HandoverSubOrderDto,
    user: AuthContext,
  ): Promise<VendorOrderDetail> {
    const vendorId = requireVendorId(user);
    const { from, to } = VENDOR_ACTION_TRANSITIONS.handover;

    return this.txManager.runInVendorContext(vendorId, async (tx) => {
      const row = await this.readOwned(subOrderCode, vendorId, user, tx);
      if (row.subOrder.status !== from) {
        throw new VendorOrderTransitionError(row.subOrder.status, to);
      }

      const shipment = await this.repo.findShipment(vendorId, row.subOrder.id, tx);
      if (shipment === null) throw new VendorOrderShipmentMissingError(subOrderCode);
      if (shipment.shippingStatus !== 'READY_TO_PICK') {
        throw new VendorOrderTransitionError(shipment.shippingStatus, 'PICKED');
      }

      const now = new Date();
      const updated = await this.repo.advanceStatus(
        vendorId,
        row.subOrder.id,
        from,
        to,
        { shippedAt: now },
        now,
        tx,
      );
      if (updated === null) throw new VendorOrderTransitionError(row.subOrder.status, to);

      const picked = await this.repo.markShipmentPicked(
        vendorId,
        shipment.id,
        dto.carrierNotes,
        now,
        tx,
      );
      if (picked === null) throw new VendorOrderTransitionError(shipment.shippingStatus, 'PICKED');

      await this.recordStep(
        row.subOrder,
        from,
        to,
        `Hợp tác xã bàn giao kiện hàng ${shipment.trackingCode} cho đơn vị vận chuyển`,
        tx,
      );

      await insertOrderLifecycleNotification(tx, {
        userId: row.subOrder.buyerId,
        orderCode: deriveOrderCodeFromSubOrderCode(row.subOrder.subOrderCode),
        subOrderCode: row.subOrder.subOrderCode,
        event: 'ORDER_SHIPPING',
        trackingCode: shipment.trackingCode,
      });

      return this.readDetail(subOrderCode, vendorId, user, tx);
    });
  }

  /**
   * The shop's answer to a buyer's cancellation request.
   *
   * Same shape as `confirmOrder`: ownership is settled in vendor mode, then
   * `SubOrderLifecycleService.reviewCancelRequest` runs the whole compensation —
   * stock back, voucher counter back, shipment cancelled, master order
   * recomputed — which is far more than a status change and must not be
   * written a second time here.
   */
  async reviewCancellation(
    subOrderCode: string,
    dto: ReviewVendorCancelDto,
    user: AuthContext,
  ): Promise<VendorOrderDetail> {
    const vendorId = requireVendorId(user);
    const row = await this.loadOwned(subOrderCode, vendorId, user);

    await this.lifecycle.reviewCancelRequest(row.subOrder.id, {
      approved: dto.approved,
      ...(dto.rejectionReason === undefined ? {} : { rejectionReason: dto.rejectionReason }),
      ...(dto.cancelReason === undefined ? {} : { cancelReason: dto.cancelReason }),
    });

    return this.txManager.runInVendorContext(vendorId, async (tx) =>
      this.readDetail(subOrderCode, vendorId, user, tx),
    );
  }

  /**
   * "Đã nhận lại hàng" (DR-0057 A2, B3, B4). Ownership is settled in vendor
   * mode, then the receipt runs as admin because it writes stock,
   * reservations, refunds and the master order — rows the vendor policy does
   * not open for writing. A sub-order with an open dispute retrieval is a
   * retrieval receipt; otherwise it is the parcel of a failed delivery.
   */
  async receiveReturn(
    subOrderCode: string,
    dto: ReturnReceiptDto,
    user: AuthContext,
  ): Promise<VendorOrderDetail> {
    const vendorId = requireVendorId(user);
    const row = await this.loadOwned(subOrderCode, vendorId, user);

    if (await this.retrievals.hasOpenRetrieval(row.subOrder.id)) {
      await this.retrievals.receive(
        row.subOrder.id,
        dto.condition,
        { kind: 'VENDOR', userId: user.id },
        dto.note ?? null,
      );
    } else if (dto.condition === 'MISMATCH') {
      throw new VendorOrderTransitionError(row.subOrder.status, 'RETURNED');
    } else {
      await this.returnsService.receiveRtoParcel(row.subOrder.id, dto.condition);
    }

    return this.txManager.runInVendorContext(vendorId, async (tx) =>
      this.readDetail(subOrderCode, vendorId, user, tx),
    );
  }

  private async loadOwned(
    subOrderCode: string,
    vendorId: string,
    user: AuthContext,
  ): Promise<VendorSubOrderRow> {
    return this.txManager.runInVendorContext(vendorId, async (tx) =>
      this.readOwned(subOrderCode, vendorId, user, tx),
    );
  }

  private async readOwned(
    subOrderCode: string,
    vendorId: string,
    user: AuthContext,
    tx: Tx,
  ): Promise<VendorSubOrderRow> {
    const row = await this.repo.findOneByCode(vendorId, subOrderCode, tx);
    if (row === null) throw new VendorOrderNotFoundError(subOrderCode);

    assertOwns(row.subOrder, user, subOrderCode);
    return row;
  }

  private async readDetail(
    subOrderCode: string,
    vendorId: string,
    user: AuthContext,
    tx: Tx,
  ): Promise<VendorOrderDetail> {
    const row = await this.readOwned(subOrderCode, vendorId, user, tx);

    const [items, shipment, history, retrieval] = await Promise.all([
      this.repo.findItems(vendorId, row.subOrder.id, tx),
      this.repo.findShipment(vendorId, row.subOrder.id, tx),
      this.repo.findHistory(vendorId, row.subOrder.id, tx),
      this.repo.findRetrievalShipment(vendorId, row.subOrder.id, tx),
    ]);

    return toVendorOrderDetail(row, items, shipment, history, retrieval);
  }

  private async recordStep(
    subOrder: schema.SubOrder,
    fromStatus: schema.SubOrderStatus,
    toStatus: schema.SubOrderStatus,
    reason: string,
    tx: Tx,
  ): Promise<void> {
    await this.repo.recordHistory(
      {
        orderId: subOrder.orderId,
        subOrderId: subOrder.id,
        vendorId: subOrder.vendorId,
        buyerId: subOrder.buyerId,
        entityType: 'SUB_ORDER',
        fromStatus,
        toStatus,
        actorType: 'VENDOR',
        actorId: subOrder.vendorId,
        reason,
      },
      tx,
    );
  }
}

/**
 * The shop bound to this session, read from the membership the auth guard
 * resolved — never from a body or a path (rule 02 §E3).
 */
function requireVendorId(user: AuthContext): string {
  const vendorId = user.activeVendorId;
  if (vendorId === undefined || vendorId === '') throw new VendorOrderContextRequiredError();
  return vendorId;
}

/**
 * The second layer, and the one that is easy to get wrong:
 * `ability.can('manage', 'Order')` with a string subject skips every condition
 * and answers `true` for any shop member. Only `subject('Order', row)` compares
 * the `vendorId` the rule was built with (AGENTS.md §6).
 *
 * The refusal is a 404, not a 403, for the same reason as everywhere else on
 * this surface: a 403 would confirm that the code exists.
 */
function assertOwns(subOrder: schema.SubOrder, user: AuthContext, subOrderCode: string): void {
  const ability = defineAbilityFor(user);

  const allowed = ability.can(
    'manage',
    subject('Order', {
      id: subOrder.id,
      vendorId: subOrder.vendorId,
      customerId: subOrder.buyerId,
    }),
  );

  if (!allowed) throw new VendorOrderNotFoundError(subOrderCode);
}
