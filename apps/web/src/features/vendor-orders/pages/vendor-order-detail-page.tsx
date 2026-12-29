import type { TFunction } from 'i18next';
import { Truck } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';

import {
  useConfirmVendorOrder,
  useHandOverVendorOrder,
  usePackVendorOrder,
  useReceiveVendorOrderReturn,
  useReviewVendorOrderCancellation,
  useVendorOrderDetail,
} from '@/features/vendor-orders/api/use-vendor-orders';
import { OrderProgress } from '@/features/vendor-orders/components/order-progress';
import { STATUS_TONE } from '@/features/vendor-orders/components/order-status';
import { OrderTimeline } from '@/features/vendor-orders/components/order-timeline';
import {
  formatDateTime,
  formatMoney,
  isOverdue,
  readCancelNote,
  remainingUntil,
} from '@/features/vendor-orders/format';
import {
  nextActionFor,
  type VendorOrderDetail,
  type VendorOrderItem,
} from '@/features/vendor-orders/types';
import { ConfirmActionButton, OpsStatusBadge } from '@/shared/components';
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  DataList,
  Divider,
  ErrorState,
  PageHeader,
  PageShell,
  PageLoader,
  Stack,
  Textarea,
  ThumbnailCell,
  useToast,
  type DataListEntry,
} from '@/shared/ui';

/**
 * "Chi tiết đơn hàng" (Figma `497:42015`).
 *
 * A page of its own rather than a panel over the list, for the reason DR-0031
 * gave for the product detail: an order a shop is working through is read for
 * minutes, not glanced at, and a panel costs it the back button, a URL to
 * share and the whole width of the screen.
 *
 * The order of the blocks follows Figma: a toolbar carrying the state and the
 * next step, the SLA notice, then two columns — fulfilment on the left (the
 * step ladder, the shipment, the items) and the money on the right. Three
 * blocks here are not in Figma at all: the recipient, the state history and
 * the cancellation desk. Each exists because `GET /vendor/orders/:code`
 * returns the data and `POST .../cancel-review` is one of the seven endpoints
 * `plan/08` §4.1 fixed; dropping them would drop an endpoint off the surface.
 * The two Figma blocks with no counterpart — the packing slip button and the
 * handover QR card — are in the DR-0037 table with the reason.
 */
export function VendorOrderDetailPage() {
  const { t, i18n } = useTranslation('vendorOrders');
  const { showToast } = useToast();
  const { subOrderCode } = useParams<{ subOrderCode: string }>();

  const order = useVendorOrderDetail(subOrderCode);

  const confirmOrder = useConfirmVendorOrder();
  const packOrder = usePackVendorOrder();
  const handOver = useHandOverVendorOrder();
  const reviewCancel = useReviewVendorOrderCancellation();
  const receiveReturn = useReceiveVendorOrderReturn();

  const [carrierNotes, setCarrierNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [ownCancelReason, setOwnCancelReason] = useState('');
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [returnNote, setReturnNote] = useState('');

  const isStepping =
    confirmOrder.isPending ||
    packOrder.isPending ||
    handOver.isPending ||
    reviewCancel.isPending ||
    receiveReturn.isPending;

  if (order.isPending) return <PageLoader />;
  if (order.isError) {
    return (
      <PageShell width="full">
        <ErrorState
          title={t('detail.loadFailed')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                void order.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          }
        />
      </PageShell>
    );
  }

  const detail = order.data;
  const code = detail.subOrderCode;
  const action = nextActionFor(detail.status);
  const language = i18n.language;

  function toastFor(key: string) {
    return {
      onSuccess: () => {
        showToast({ type: 'success', message: t(key, { code }) });
      },
      onError: () => {
        showToast({ type: 'error', message: t('toast.failed') });
      },
    };
  }

  function runStep(): void {
    if (action === null || isStepping) return;

    if (action === 'confirmation') {
      confirmOrder.mutate(code, toastFor('toast.confirmation'));
      return;
    }
    if (action === 'packing') {
      packOrder.mutate(code, toastFor('toast.packing'));
      return;
    }
    handOver.mutate({ subOrderCode: code, carrierNotes }, toastFor('toast.handover'));
  }

  function confirmReturn(condition: 'RESELLABLE' | 'DISCARDED' | 'MISMATCH'): void {
    if (isStepping) return;
    receiveReturn.mutate(
      { subOrderCode: code, condition, note: returnNote },
      {
        ...toastFor(condition === 'MISMATCH' ? 'toast.returnMismatch' : 'toast.returnReceived'),
        onSuccess: () => {
          setReturnNote('');
          showToast({
            type: 'success',
            message: t(condition === 'MISMATCH' ? 'toast.returnMismatch' : 'toast.returnReceived', {
              code,
            }),
          });
        },
      },
    );
  }

  function reviewCancellation(approved: boolean): void {
    if (isStepping) return;
    reviewCancel.mutate(
      { subOrderCode: code, approved, rejectionReason },
      {
        ...toastFor(approved ? 'toast.cancelApproved' : 'toast.cancelRejected'),
        onSuccess: () => {
          setRejectionReason('');
          showToast({
            type: 'success',
            message: t(approved ? 'toast.cancelApproved' : 'toast.cancelRejected', { code }),
          });
        },
      },
    );
  }

  /* The shop cancelling on its own: the same endpoint, `approved` with no
     buyer request pending. The server records the shop as the initiator. */
  function cancelOrder(): void {
    if (isStepping) return;
    reviewCancel.mutate(
      { subOrderCode: code, approved: true, cancelReason: ownCancelReason },
      {
        onSuccess: () => {
          setIsConfirmingCancel(false);
          setOwnCancelReason('');
          showToast({ type: 'success', message: t('toast.cancelledByShop', { code }) });
        },
        onError: () => {
          showToast({ type: 'error', message: t('toast.failed') });
        },
      },
    );
  }

  const cancelNote = readCancelNote(detail.cancelReason);
  const isOpenForCancel = CANCELLABLE_STATUSES.includes(detail.status);
  /* Only a request that is still waiting is the buyer's to be answered. */
  const hasBuyerRequest = cancelNote?.kind === 'buyerRequest' && isOpenForCancel;
  const canCancelByShop = !hasBuyerRequest && SHOP_CANCELLABLE_STATUSES.includes(detail.status);

  const placedAt = formatDateTime(language, detail.createdAt);

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('detail.title', { code })}
          subtitle={t('detail.subtitle')}
          actions={
            <Link
              to="/vendor/orders"
              className="text-muted-foreground hover:text-foreground text-label"
            >
              {t('detail.backToList')}
            </Link>
          }
        />
      }
    >
      {/* Figma `Order toolbar`: what state the order is in and when it was
          placed on the left, the one step that moves it on the right. The
          state used to ride beside the page title, where it read as part of
          the heading rather than as the thing the buttons act on. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <OpsStatusBadge
            variant={detail.status === 'DISPUTED' ? 'solid' : 'status'}
            tone={STATUS_TONE[detail.status]}
            label={t(`status.${detail.status}`)}
          />
          {placedAt === null ? null : (
            <p className="text-muted-foreground text-label">
              {t('detail.placedAt', { at: placedAt })}
            </p>
          )}
        </div>
        {action === null ? null : (
          <Button isLoading={isStepping} onClick={runStep}>
            {t(`actions.${action}`)}
          </Button>
        )}
      </div>

      <SlaNotice detail={detail} t={t} language={language} />

      {cancelNote === null ? null : detail.status === 'CANCELLED' ? (
        <Alert tone="danger">
          <p className="font-semibold">{t('detail.cancelledNote')}</p>
          <p>{cancelNote.text}</p>
        </Alert>
      ) : hasBuyerRequest ? (
        <Alert tone="warning">
          <p className="font-semibold">{t('detail.cancelRequested')}</p>
          <p>{cancelNote.text}</p>
        </Alert>
      ) : cancelNote.kind === 'shopRefusal' ? (
        <Alert tone="info">
          <p className="font-semibold">{t('detail.cancelRefused')}</p>
          <p>{cancelNote.text}</p>
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Stack gap="normal" className="lg:col-span-2">
          <SectionCard title={t('detail.progress')} description={t('detail.progressHint')}>
            <OrderProgress status={detail.status} history={detail.history} language={language} />
          </SectionCard>

          <SectionCard title={t('detail.shipment')} description={t('detail.shipmentHint')}>
            {detail.shipment === null ? (
              <p className="text-muted-foreground text-label">{t('detail.noShipment')}</p>
            ) : (
              <Stack gap="snug">
                {/* Figma `Carrier`: who is carrying it and what state the
                    waybill is in, on one tinted row above the numbers. */}
                <div className="bg-muted rounded-inner flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="bg-warning-light text-warning rounded-inner flex size-9 items-center justify-center"
                    >
                      <Truck className="size-5" />
                    </span>
                    <div>
                      <p className="text-foreground text-body font-semibold">
                        {detail.shipment.carrierCode}
                      </p>
                      <p className="text-muted-foreground text-caption font-mono">
                        {detail.shipment.trackingCode}
                      </p>
                    </div>
                  </div>
                  <OpsStatusBadge
                    tone="info"
                    label={t(`shippingStatus.${detail.shipment.shippingStatus}`)}
                  />
                </div>

                <DataList
                  fallback={t('common.none')}
                  entries={shipmentEntries(detail, language, t)}
                />
              </Stack>
            )}

            {/* The one thing the shop may add to a shipment; the tracking
                code and the carrier belong to the courier's own record. */}
            {action === 'handover' ? (
              <Textarea
                id="carrier-notes"
                label={t('detail.carrierNotes')}
                value={carrierNotes}
                maxLength={500}
                onChange={(event) => {
                  setCarrierNotes(event.target.value);
                }}
              />
            ) : null}
          </SectionCard>

          <SectionCard title={t('detail.items')}>
            <Stack gap="snug">
              {detail.items.map((item) => (
                <ItemRow key={item.id} item={item} language={language} />
              ))}
            </Stack>
          </SectionCard>

          <SectionCard title={t('detail.history')}>
            <OrderTimeline entries={detail.history} language={language} />
          </SectionCard>
        </Stack>

        <Stack gap="normal">
          {/* Figma `Tóm tắt đơn hàng`: what the buyer paid, with the total
              carried at the display step and the payment state as a chip. The
              shop's own share is the card below, deliberately not mixed into
              this one — they are two different people's money. */}
          <SectionCard title={t('detail.summary')}>
            <Stack gap="snug">
              <DataList fallback={t('common.none')} entries={buyerTotals(detail, language, t)} />
              <Divider />
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-foreground text-body font-bold">
                  {t('money.paidByBuyer')}
                </span>
                <span className="text-primary text-title font-bold tabular-nums">
                  {formatMoney(language, detail.payableMinor)}
                </span>
              </div>
              <Divider />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground text-caption">{t('money.payment')}</span>
                {detail.status === 'PENDING_PAYMENT' ? (
                  <OpsStatusBadge tone="warning" label={t('money.unpaid')} />
                ) : (
                  <OpsStatusBadge tone="success" label={t('money.paid')} />
                )}
              </div>
            </Stack>
          </SectionCard>

          <SectionCard title={t('detail.earnings')}>
            <DataList fallback={t('common.none')} entries={vendorEarnings(detail, language, t)} />
          </SectionCard>

          <SectionCard title={t('detail.recipient')}>
            <DataList fallback={t('common.none')} entries={recipientEntries(detail, t)} />
          </SectionCard>

          {/* DR-0057: goods back at the shop. A retrieval may also be reported
              as not matching the claim; a returned delivery may not. */}
          {detail.pendingReturnReceipt === null ? null : (
            <SectionCard
              title={t(
                detail.pendingReturnReceipt === 'RTO'
                  ? 'detail.returnReceiptRto'
                  : 'detail.returnReceiptRetrieval',
              )}
              description={t(
                detail.pendingReturnReceipt === 'RTO'
                  ? 'detail.returnReceiptRtoHint'
                  : 'detail.returnReceiptRetrievalHint',
              )}
            >
              <Stack gap="snug">
                <Textarea
                  id="return-note"
                  label={t('detail.returnReceiptNote')}
                  value={returnNote}
                  maxLength={500}
                  onChange={(event) => {
                    setReturnNote(event.target.value);
                  }}
                />
                <Stack direction="row" gap="snug">
                  <Button
                    isLoading={receiveReturn.isPending}
                    onClick={() => {
                      confirmReturn('RESELLABLE');
                    }}
                  >
                    {t('actions.receiveResellable')}
                  </Button>
                  <Button
                    variant="outline"
                    isLoading={receiveReturn.isPending}
                    onClick={() => {
                      confirmReturn('DISCARDED');
                    }}
                  >
                    {t('actions.receiveDiscarded')}
                  </Button>
                  {detail.pendingReturnReceipt === 'RETRIEVAL' ? (
                    <ConfirmActionButton
                      variant="destructive"
                      size="md"
                      label={t('actions.receiveMismatch')}
                      isLoading={receiveReturn.isPending}
                      confirm={{
                        title: t('actions.receiveMismatch'),
                        message: t('detail.returnReceiptRetrievalHint'),
                        tone: 'danger',
                      }}
                      onConfirm={() => {
                        confirmReturn('MISMATCH');
                      }}
                    />
                  ) : null}
                </Stack>
              </Stack>
            </SectionCard>
          )}

          {/* The cancellation desk, shown only while the buyer's request is
              waiting for an answer. Without a request there is nothing to
              approve or reject; the shop's own cancel is the card below. */}
          {hasBuyerRequest ? (
            <SectionCard
              title={t('detail.cancelReview')}
              description={t('detail.cancelReviewHint')}
            >
              <Stack gap="snug">
                <Textarea
                  id="rejection-reason"
                  label={t('detail.rejectionReason')}
                  value={rejectionReason}
                  maxLength={300}
                  onChange={(event) => {
                    setRejectionReason(event.target.value);
                  }}
                />
                <Stack direction="row" gap="snug">
                  <Button
                    variant="outline"
                    isLoading={reviewCancel.isPending}
                    onClick={() => {
                      reviewCancellation(false);
                    }}
                  >
                    {t('actions.rejectCancel')}
                  </Button>
                  <ConfirmActionButton
                    variant="destructive"
                    size="md"
                    label={t('actions.approveCancel')}
                    isLoading={reviewCancel.isPending}
                    confirm={{
                      title: t('actions.approveCancel'),
                      message: t('detail.cancelReviewHint'),
                      tone: 'danger',
                    }}
                    onConfirm={() => {
                      reviewCancellation(true);
                    }}
                  />
                </Stack>
              </Stack>
            </SectionCard>
          ) : null}

          {canCancelByShop ? (
            <SectionCard title={t('detail.cancelOrder')} description={t('detail.cancelOrderHint')}>
              <Stack gap="snug">
                <Textarea
                  id="own-cancel-reason"
                  label={t('detail.cancelOrderReason')}
                  value={ownCancelReason}
                  maxLength={300}
                  onChange={(event) => {
                    setOwnCancelReason(event.target.value);
                  }}
                />
                <div>
                  <Button
                    variant="destructive"
                    disabled={ownCancelReason.trim() === ''}
                    onClick={() => {
                      setIsConfirmingCancel(true);
                    }}
                  >
                    {t('actions.cancelOrder')}
                  </Button>
                </div>
              </Stack>
            </SectionCard>
          ) : null}
        </Stack>
      </div>

      {isConfirmingCancel ? (
        <ConfirmDialog
          title={t('detail.cancelOrderConfirmTitle')}
          message={t('detail.cancelOrderConfirmMessage')}
          confirmLabel={t('detail.cancelOrderConfirm')}
          cancelLabel={t('detail.cancelOrderBack')}
          closeLabel={t('detail.close')}
          isPending={reviewCancel.isPending}
          onConfirm={cancelOrder}
          onCancel={() => {
            setIsConfirmingCancel(false);
          }}
        />
      ) : null}
    </PageShell>
  );
}

/**
 * Figma's `Section card`: a heading, an optional line of guidance under it, and
 * the block itself. Every card on this page has the same three parts, and they
 * were drifting apart one hand-written `<h2>` at a time.
 */
function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Card>
      <Stack gap="snug">
        <div>
          <h2 className="text-foreground text-heading font-bold">{title}</h2>
          {description === undefined ? null : (
            <p className="text-muted-foreground text-caption">{description}</p>
          )}
        </div>
        {children}
      </Stack>
    </Card>
  );
}

/**
 * Figma's `Notice`: the confirmation clock, stated while it is still running
 * rather than only once it has run out.
 *
 * The amber banner used to appear only after the deadline had passed, which is
 * the one moment at which saying so no longer helps. Figma writes the time
 * left; the wording stops there and does not claim a fixed 24-hour window,
 * because nothing in this module fixes one — `confirm_by_at` is a column, and
 * the sentence has to stay true if it ever changes.
 */
function SlaNotice({
  detail,
  t,
  language,
}: {
  detail: VendorOrderDetail;
  t: TFunction<'vendorOrders'>;
  language: string;
}) {
  if (isOverdue(detail.confirmByAt, detail.confirmedAt)) {
    return (
      <Alert tone="danger">
        <p className="font-semibold">{t('detail.overdue')}</p>
        <p>{t('detail.overdueHint')}</p>
      </Alert>
    );
  }

  if (detail.status !== 'AWAITING_CONFIRMATION') return null;

  const left = remainingUntil(detail.confirmByAt);
  const deadline = formatDateTime(language, detail.confirmByAt);
  if (left === null || deadline === null) return null;

  return (
    <Alert tone="warning">
      <p className="font-semibold">
        {t('detail.slaTitle', {
          left: t(`list.sla.duration.${left.unit}`, { count: left.value }),
        })}
      </p>
      <p>{t('detail.slaHint', { deadline })}</p>
    </Alert>
  );
}

/**
 * The states in which a buyer's cancellation request is still answerable, the
 * same set `SubOrderLifecycleService.reviewCancelRequest` accepts. Keeping the card
 * off screen outside them is a courtesy, not the rule: the server refuses the
 * request either way.
 */
const CANCELLABLE_STATUSES: readonly VendorOrderDetail['status'][] = [
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PACKING',
  'SHIPPING',
];

/** Before the courier has the parcel, the shop may cancel on its own. */
const SHOP_CANCELLABLE_STATUSES: readonly VendorOrderDetail['status'][] = [
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PACKING',
];

/** The three lines above Figma's rule: what the buyer was charged. */
function buyerTotals(
  detail: VendorOrderDetail,
  language: string,
  t: TFunction<'vendorOrders'>,
): readonly DataListEntry[] {
  return [
    {
      id: 'rawSubtotal',
      label: t('money.rawSubtotal', { quantity: detail.totalQuantity }),
      value: formatMoney(language, detail.rawSubtotalMinor),
    },
    {
      id: 'shippingFee',
      label: t('money.shippingFee'),
      value: formatMoney(language, detail.shippingFeeMinor),
    },
    {
      id: 'vendorDiscount',
      label: t('money.vendorDiscount'),
      /* Figma prints the discount with a minus sign. A deduction rendered as a
         positive number is the single easiest line on this card to misread. */
      value:
        detail.vendorDiscountMinor === 0
          ? formatMoney(language, 0)
          : `−${formatMoney(language, detail.vendorDiscountMinor)}`,
    },
  ];
}

/** The shop's own share, kept out of the buyer's totals on purpose. */
function vendorEarnings(
  detail: VendorOrderDetail,
  language: string,
  t: TFunction<'vendorOrders'>,
): readonly DataListEntry[] {
  return [
    {
      id: 'commission',
      label: t('money.commission', { rate: (detail.commissionRateBps / 100).toFixed(2) }),
      value: formatMoney(language, detail.commissionAmountMinor),
    },
    {
      id: 'netEarning',
      label: t('money.netEarning'),
      value: formatMoney(language, detail.vendorNetEarningMinor),
    },
    { id: 'voucher', label: t('money.voucher'), value: detail.vendorVoucherCode },
  ];
}

function recipientEntries(
  detail: VendorOrderDetail,
  t: TFunction<'vendorOrders'>,
): readonly DataListEntry[] {
  const address = detail.shipment?.recipientAddress ?? null;

  return [
    { id: 'name', label: t('recipient.name'), value: address?.name ?? detail.recipientName },
    { id: 'phone', label: t('recipient.phone'), value: address?.phone ?? null },
    {
      id: 'address',
      label: t('recipient.address'),
      value: address?.fullAddressText ?? null,
      isStacked: true,
    },
  ];
}

/**
 * What is left of the shipment once the carrier row above it has taken the
 * name, the tracking code and the waybill state. Figma's `Dự kiến lấy hàng`
 * and `Bưu cục tiếp nhận` have no column behind them; `Khối lượng tính cước`
 * does, and is here.
 */
function shipmentEntries(
  detail: VendorOrderDetail,
  language: string,
  t: TFunction<'vendorOrders'>,
): readonly DataListEntry[] {
  const shipment = detail.shipment;
  if (shipment === null) return [];

  return [
    {
      id: 'cod',
      label: t('shipment.cod'),
      value: `${formatMoney(language, shipment.codAmountMinor)} · ${t(`codStatus.${shipment.codStatus}`)}`,
    },
    {
      id: 'weight',
      label: t('shipment.weight'),
      value: t('shipment.grams', { grams: shipment.weightGrams }),
    },
    {
      id: 'deliveredAt',
      label: t('shipment.deliveredAt'),
      value: formatDateTime(language, shipment.deliveredAt),
    },
    { id: 'notes', label: t('shipment.notes'), value: shipment.carrierNotes, isStacked: true },
  ];
}

/**
 * Figma's `Order item`: a 56px picture, the name, the SKU line, the count and
 * the line total. `ThumbnailCell` is already that square at exactly `size-14`,
 * and keeps the row height steady on the items that have no picture yet.
 */
function ItemRow({ item, language }: { item: VendorOrderItem; language: string }) {
  return (
    <div className="border-border flex items-center gap-3 border-b pb-3 last:border-0 last:pb-0">
      <ThumbnailCell src={item.thumbnailUrl} />
      <div className="min-w-0 flex-1">
        <p className="text-foreground text-body truncate font-semibold">{item.productName}</p>
        <p className="text-muted-foreground text-caption truncate">
          {item.variantName} · {item.sku}
        </p>
      </div>
      <p className="text-muted-foreground text-body shrink-0 tabular-nums">× {item.quantity}</p>
      <p className="text-foreground text-body shrink-0 font-bold tabular-nums">
        {formatMoney(language, item.lineTotalMinor)}
      </p>
    </div>
  );
}
