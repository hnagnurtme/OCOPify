import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';

import {
  useConfirmVendorOrder,
  useHandOverVendorOrder,
  usePackVendorOrder,
  useReviewVendorOrderCancellation,
  useVendorOrderDetail,
} from '@/features/vendor-orders/api/use-vendor-orders';
import { OrderTimeline } from '@/features/vendor-orders/components/order-timeline';
import { formatDateTime, formatMoney, isOverdue } from '@/features/vendor-orders/format';
import {
  nextActionFor,
  type VendorOrderDetail,
  type VendorOrderItem,
} from '@/features/vendor-orders/types';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataList,
  ErrorState,
  PageHeader,
  PageShell,
  PageLoader,
  Stack,
  Textarea,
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

  const [carrierNotes, setCarrierNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');

  const isStepping =
    confirmOrder.isPending || packOrder.isPending || handOver.isPending || reviewCancel.isPending;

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

  function reviewCancellation(approved: boolean): void {
    if (isStepping) return;
    reviewCancel.mutate(
      { subOrderCode: code, approved, rejectionReason },
      toastFor(approved ? 'toast.cancelApproved' : 'toast.cancelRejected'),
    );
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={code}
          subtitle={t('detail.subtitle')}
          titleAdornment={<Badge tone="info">{t(`status.${detail.status}`)}</Badge>}
          actions={
            <Stack direction="row" gap="snug">
              <Link
                to="/vendor/orders"
                className="text-muted-foreground hover:text-foreground text-label"
              >
                {t('detail.backToList')}
              </Link>
              {action === null ? null : (
                <Button isLoading={isStepping} onClick={runStep}>
                  {t(`actions.${action}`)}
                </Button>
              )}
            </Stack>
          }
        />
      }
    >
      {isOverdue(detail.confirmByAt, detail.confirmedAt) ? (
        <Alert tone="danger">{t('detail.overdue')}</Alert>
      ) : null}

      {detail.cancelReason === null ? null : <Alert tone="warning">{detail.cancelReason}</Alert>}

      <div className="grid gap-4 lg:grid-cols-3">
        <Stack gap="normal" className="lg:col-span-2">
          <Card>
            <Stack gap="snug">
              <h2 className="text-foreground text-body font-semibold">{t('detail.items')}</h2>
              {detail.items.map((item) => (
                <ItemRow key={item.id} item={item} language={i18n.language} />
              ))}
            </Stack>
          </Card>

          <Card>
            <Stack gap="snug">
              <h2 className="text-foreground text-body font-semibold">{t('detail.money')}</h2>
              <DataList
                fallback={t('common.none')}
                entries={moneyEntries(detail, i18n.language, t)}
              />
            </Stack>
          </Card>

          <Card>
            <Stack gap="snug">
              <h2 className="text-foreground text-body font-semibold">{t('detail.history')}</h2>
              <OrderTimeline entries={detail.history} language={i18n.language} />
            </Stack>
          </Card>
        </Stack>

        <Stack gap="normal">
          <Card>
            <Stack gap="snug">
              <h2 className="text-foreground text-body font-semibold">{t('detail.recipient')}</h2>
              <DataList fallback={t('common.none')} entries={recipientEntries(detail, t)} />
            </Stack>
          </Card>

          <Card>
            <Stack gap="snug">
              <h2 className="text-foreground text-body font-semibold">{t('detail.shipment')}</h2>
              {detail.shipment === null ? (
                <p className="text-muted-foreground text-label">{t('detail.noShipment')}</p>
              ) : (
                <DataList
                  fallback={t('common.none')}
                  entries={shipmentEntries(detail, i18n.language, t)}
                />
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
            </Stack>
          </Card>

          {/* The cancellation desk, shown only while a cancellation is still
              answerable — the server refuses it once the package is delivered
              or the order is already closed. */}
          {CANCELLABLE_STATUSES.includes(detail.status) ? (
            <Card>
              <Stack gap="snug">
                <h2 className="text-foreground text-body font-semibold">
                  {t('detail.cancelReview')}
                </h2>
                <p className="text-muted-foreground text-label">{t('detail.cancelReviewHint')}</p>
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
                  <Button
                    variant="destructive"
                    isLoading={reviewCancel.isPending}
                    onClick={() => {
                      reviewCancellation(true);
                    }}
                  >
                    {t('actions.approveCancel')}
                  </Button>
                </Stack>
              </Stack>
            </Card>
          ) : null}
        </Stack>
      </div>
    </PageShell>
  );
}

/**
 * The states in which a buyer's cancellation request is still answerable, the
 * same set `MockCarrierService.reviewCancelRequest` accepts. Keeping the card
 * off screen outside them is a courtesy, not the rule: the server refuses the
 * request either way.
 */
const CANCELLABLE_STATUSES: readonly VendorOrderDetail['status'][] = [
  'AWAITING_CONFIRMATION',
  'CONFIRMED',
  'PACKING',
  'SHIPPING',
];

function moneyEntries(
  detail: VendorOrderDetail,
  language: string,
  t: TFunction<'vendorOrders'>,
): readonly DataListEntry[] {
  return [
    {
      id: 'rawSubtotal',
      label: t('money.rawSubtotal'),
      value: formatMoney(language, detail.rawSubtotalMinor),
    },
    {
      id: 'vendorDiscount',
      label: t('money.vendorDiscount'),
      value: formatMoney(language, detail.vendorDiscountMinor),
    },
    {
      id: 'shippingFee',
      label: t('money.shippingFee'),
      value: formatMoney(language, detail.shippingFeeMinor),
    },
    {
      id: 'payable',
      label: t('money.payable'),
      value: formatMoney(language, detail.payableMinor),
    },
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
    {
      id: 'voucher',
      label: t('money.voucher'),
      value: detail.vendorVoucherCode,
    },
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

function shipmentEntries(
  detail: VendorOrderDetail,
  language: string,
  t: TFunction<'vendorOrders'>,
): readonly DataListEntry[] {
  const shipment = detail.shipment;
  if (shipment === null) return [];

  return [
    { id: 'carrier', label: t('shipment.carrier'), value: shipment.carrierCode },
    { id: 'tracking', label: t('shipment.tracking'), value: shipment.trackingCode },
    {
      id: 'status',
      label: t('shipment.status'),
      value: t(`shippingStatus.${shipment.shippingStatus}`),
    },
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

function ItemRow({ item, language }: { item: VendorOrderItem; language: string }) {
  return (
    <div className="border-border flex items-start justify-between gap-4 border-b pb-2 last:border-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-foreground text-body truncate font-medium">{item.productName}</p>
        <p className="text-muted-foreground text-label truncate">
          {item.variantName} · {item.sku}
        </p>
      </div>
      <div className="text-right">
        <p className="text-foreground text-body tabular-nums">
          {formatMoney(language, item.lineTotalMinor)}
        </p>
        <p className="text-muted-foreground text-label tabular-nums">
          {item.quantity} × {formatMoney(language, item.unitPriceMinor)}
        </p>
      </div>
    </div>
  );
}
