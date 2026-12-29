import {
  CheckCircle2,
  ExternalLink,
  Package,
  RotateCcw,
  Smartphone,
  Truck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { useShipments, useUpdateShipmentStatus, type ShipmentItem } from '@/features/logistics/api';
import { ShipperPhone, pickupBlockOf } from '@/features/logistics/components/shipper-phone';
import { SimulatorLoginDialog } from '@/features/logistics/components/simulator-login-dialog';
import { useAbility } from '@/lib/auth';
import {
  OpsDataTable,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
  type RowActionItem,
} from '@/shared/components';
import {
  Button,
  CodeCell,
  EmptyState,
  ErrorState,
  IconText,
  PageHeader,
  PageShell,
  TEXT_LINK,
  TextCell,
  buttonVariants,
  useToast,
  type BadgeTone,
} from '@/shared/ui';

function formatVnd(amountMinor: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amountMinor)} ₫`;
}

function shippingToneOf(status: string): BadgeTone {
  if (status === 'DELIVERED') return 'success';
  if (status === 'DELIVERY_FAILED') return 'danger';
  if (status === 'RETURNING' || status === 'RETURNED') return 'warning';
  return 'info';
}

function codToneOf(status: string): BadgeTone {
  if (status === 'COLLECTED') return 'success';
  if (status === 'FAILED') return 'danger';
  return 'warning';
}

const ON_THE_ROAD: readonly string[] = ['PICKED', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'];

/** The API refuses to carry a parcel its order no longer backs (DR-0068). */
function isOrderClosed(s: ShipmentItem): boolean {
  return s.direction === 'FORWARD' && s.subOrderStatus !== 'SHIPPING';
}

export function ShipperSimulatorPage() {
  const { showToast } = useToast();
  const [params] = useSearchParams();
  const selectedShipmentId = params.get('shipment');

  const phoneHrefFor = (shipmentId: string | null): string => {
    const nextParams = new URLSearchParams(params);
    if (shipmentId === null) nextParams.delete('shipment');
    else nextParams.set('shipment', shipmentId);
    return `?${nextParams.toString()}`;
  };

  // The shipment API answers a full admin only, so ask for one before calling it.
  const canSimulate = useAbility().can('manage', 'all');
  const [isLoginOpen, setIsLoginOpen] = useState(true);

  const shipmentsQuery = useShipments(canSimulate);
  const shipments = shipmentsQuery.data ?? [];

  const updateStatusMutation = useUpdateShipmentStatus();

  const handleUpdateStatus = (
    shipmentId: string,
    status: string,
    codCollected = true,
    failureReason?: string,
  ) => {
    updateStatusMutation.mutate(
      {
        id: shipmentId,
        body: {
          shippingStatus: status,
          codCollected,
          failureReason: failureReason ?? undefined,
          notes: `Bưu tá giả lập thao tác: ${status}`,
        },
      },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: `Cập nhật vận đơn thành công: ${status}`,
          });
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Lỗi cập nhật trạng thái vận đơn',
          });
        },
      },
    );
  };

  const buildShipmentActions = (s: ShipmentItem): RowActionItem[] => {
    const items: RowActionItem[] = [];
    if (pickupBlockOf(s) !== null) return items;
    if (isOrderClosed(s) && ON_THE_ROAD.includes(s.shippingStatus)) {
      items.push({
        key: 'stop-delivery',
        label: 'Dừng giao, đơn không còn hiệu lực',
        icon: XCircle,
        tone: 'danger',
        showLabelInline: true,
        disabled: updateStatusMutation.isPending,
        onClick: () => {
          handleUpdateStatus(s.id, 'DELIVERY_FAILED', false, 'Đơn hàng không còn hiệu lực');
        },
      });
      return items;
    }
    if (s.shippingStatus === 'READY_TO_PICK') {
      items.push({
        key: 'picked',
        label: 'Lấy hàng (PICKED)',
        icon: Package,
        showLabelInline: true,
        disabled: updateStatusMutation.isPending,
        onClick: () => {
          handleUpdateStatus(s.id, 'PICKED');
        },
      });
    }
    if (s.shippingStatus === 'PICKED') {
      items.push({
        key: 'in-transit',
        label: 'Trung chuyển (IN_TRANSIT)',
        icon: Truck,
        showLabelInline: true,
        disabled: updateStatusMutation.isPending,
        onClick: () => {
          handleUpdateStatus(s.id, 'IN_TRANSIT');
        },
      });
    }
    if (s.shippingStatus === 'IN_TRANSIT') {
      items.push({
        key: 'out-for-delivery',
        label: 'Đi giao (OUT_FOR_DELIVERY)',
        icon: Truck,
        showLabelInline: true,
        disabled: updateStatusMutation.isPending,
        onClick: () => {
          handleUpdateStatus(s.id, 'OUT_FOR_DELIVERY');
        },
      });
    }
    if (s.shippingStatus === 'OUT_FOR_DELIVERY') {
      items.push(
        {
          key: 'delivered',
          label: 'Giao thành công & Thu tiền COD',
          icon: CheckCircle2,
          showLabelInline: true,
          disabled: updateStatusMutation.isPending,
          onClick: () => {
            handleUpdateStatus(s.id, 'DELIVERED', true);
          },
        },
        {
          key: 'delivery-failed',
          label: 'Giao thất bại',
          icon: XCircle,
          tone: 'danger',
          disabled: updateStatusMutation.isPending,
          onClick: () => {
            handleUpdateStatus(s.id, 'DELIVERY_FAILED', false, 'Khách không nghe máy lần 1');
          },
        },
      );
    }
    if (s.shippingStatus === 'DELIVERY_FAILED') {
      if (!isOrderClosed(s)) {
        items.push({
          key: 'redeliver',
          label: 'Giao lại',
          icon: Truck,
          showLabelInline: true,
          disabled: updateStatusMutation.isPending,
          onClick: () => {
            handleUpdateStatus(s.id, 'OUT_FOR_DELIVERY');
          },
        });
      }
      items.push({
        key: 'returning',
        label: 'Bắt đầu chuyển hoàn (RETURNING)',
        icon: RotateCcw,
        tone: 'danger',
        disabled: updateStatusMutation.isPending,
        onClick: () => {
          handleUpdateStatus(s.id, 'RETURNING');
        },
      });
    }
    if (s.shippingStatus === 'RETURNING') {
      items.push({
        key: 'returned',
        label: 'Đã trả hàng về gian hàng',
        icon: RotateCcw,
        showLabelInline: true,
        disabled: updateStatusMutation.isPending,
        onClick: () => {
          handleUpdateStatus(s.id, 'RETURNED', false);
        },
      });
    }
    return items;
  };

  const shipmentColumns: readonly OpsTableColumn<ShipmentItem>[] = [
    {
      id: 'tracking',
      header: 'Mã vận đơn',
      kind: 'code',
      hideable: false,
      cell: (s) => (
        <div className="flex flex-col items-start gap-1">
          <CodeCell value={s.trackingCode} />
          <OpsStatusBadge variant="outline" tone="neutral" label={s.carrierCode} />
        </div>
      ),
    },
    {
      id: 'order',
      header: 'Đơn hàng',
      cell: (s) => (
        <div className="flex flex-col items-start gap-1">
          <Link
            to={`/orders/${s.orderCode}`}
            target="_blank"
            rel="noreferrer"
            className={TEXT_LINK}
          >
            <IconText icon={<ExternalLink aria-hidden="true" className="size-4" />}>
              {`#${s.orderCode}`}
            </IconText>
          </Link>
          {s.subOrderStatus === undefined ? null : (
            <OpsStatusBadge
              variant="outline"
              tone={
                s.subOrderStatus === 'CONFIRMED'
                  ? 'success'
                  : s.subOrderStatus === 'AWAITING_CONFIRMATION'
                    ? 'warning'
                    : 'neutral'
              }
              label={s.subOrderStatus}
            />
          )}
        </div>
      ),
    },
    {
      id: 'vendor',
      header: 'HTX người gửi',
      priority: 2,
      cell: (s) => <TextCell value={s.vendorName} secondary={s.subOrderCode} />,
    },
    {
      id: 'recipient',
      header: 'Người nhận',
      width: 'fill',
      cell: (s) => (
        <TextCell
          value={`${s.recipientAddressSnapshot.name} (${s.recipientAddressSnapshot.phone})`}
          secondary={s.recipientAddressSnapshot.fullAddressText}
        />
      ),
    },
    {
      id: 'cod',
      header: 'Tiền thu COD',
      kind: 'number',
      cell: (s) => (
        <div className="flex flex-col items-end gap-1">
          <span className="text-foreground font-semibold tabular-nums">
            {formatVnd(s.codAmountMinor)}
          </span>
          {s.codAmountMinor > 0 ? (
            <OpsStatusBadge
              variant="outline"
              tone={codToneOf(s.codStatus)}
              label={`COD: ${s.codStatus}`}
            />
          ) : null}
        </div>
      ),
    },
    {
      id: 'status',
      header: 'Trạng thái giao',
      kind: 'status',
      hideable: false,
      cell: (s) => {
        const lastAttempt = s.deliveryAttempts?.at(-1);
        return (
          <div className="flex flex-col items-start gap-1">
            <OpsStatusBadge
              variant={s.shippingStatus === 'DELIVERY_FAILED' ? 'solid' : 'status'}
              tone={shippingToneOf(s.shippingStatus)}
              label={s.shippingStatus}
            />
            {lastAttempt === undefined ? null : (
              <span className="text-destructive text-caption">
                {`Lần ${String(lastAttempt.attemptNo)}: ${lastAttempt.reason}`}
              </span>
            )}
          </div>
        );
      },
    },
    {
      id: 'actions',
      header: 'Thao tác giả lập',
      kind: 'actions',
      width: 'lg',
      sticky: 'right',
      hideable: false,
      cell: (s) => {
        const actions = buildShipmentActions(s);
        if (actions.length === 0 && s.shippingStatus === 'DELIVERED') {
          return <OpsStatusBadge tone="success" label="Đã hoàn tất giao & thu COD" />;
        }
        if (actions.length === 0 && s.shippingStatus === 'RETURNED') {
          return <OpsStatusBadge tone="neutral" label="Đã hoàn về kho HTX" />;
        }
        const pickupBlock = pickupBlockOf(s);
        if (pickupBlock !== null) return <OpsStatusBadge tone="neutral" label={pickupBlock} />;
        return (
          <RowActions
            maxInline={2}
            actions={[
              ...actions,
              {
                key: 'open-on-phone',
                label: 'Mở trên điện thoại bưu tá',
                icon: Smartphone,
                to: phoneHrefFor(s.id),
                replace: true,
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title="Simulator bưu tá"
          subtitle="Mô phỏng bưu tá lấy hàng, giao hàng và thu COD"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <OpsStatusBadge variant="outline" tone="info" label="Dev Sandbox" />
              <Link
                to="/finance/reconciliation"
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                Đối soát COD
              </Link>
              <Link to="/cart" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Giỏ hàng
              </Link>
            </div>
          }
        />
      }
    >
      <div className="flex flex-col items-center gap-6 xl:flex-row xl:items-start">
        <ShipperPhone
          onSignIn={
            canSimulate
              ? undefined
              : () => {
                  setIsLoginOpen(true);
                }
          }
          shipments={shipments}
          isLoading={shipmentsQuery.isPending}
          isError={shipmentsQuery.isError}
          onRetry={() => {
            void shipmentsQuery.refetch();
          }}
          selectedId={selectedShipmentId}
          hrefFor={phoneHrefFor}
          actionsFor={buildShipmentActions}
          onDeliveryFailed={(shipment, reason) => {
            handleUpdateStatus(shipment.id, 'DELIVERY_FAILED', false, reason);
          }}
        />
        {canSimulate ? (
          <div className="w-full min-w-0 flex-1">
            <OpsDataTable
              tableId="logistics-shipments"
              caption="Danh sách vận đơn vận chuyển"
              cardHeader={{
                title: 'Danh sách Vận đơn Vận chuyển',
                subtitle: 'Tự động làm mới mỗi 5 giây',
              }}
              columns={shipmentColumns}
              rows={shipments}
              rowKey={(s) => s.id}
              highlightedRowId={selectedShipmentId}
              {...resolveTableState({
                query: shipmentsQuery,
                hasData: shipmentsQuery.data !== undefined,
                rowCount: shipments.length,
                hasFilters: false,
              })}
              onRetry={() => {
                void shipmentsQuery.refetch();
              }}
              emptyState={
                <EmptyState
                  isInline
                  title="Chưa có vận đơn nào"
                  description="Hãy vào Giỏ hàng và tiến hành Đặt hàng bằng phương thức COD để tạo kiện hàng mới."
                  action={
                    <Link to="/cart" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
                      Tới Giỏ hàng
                    </Link>
                  }
                />
              }
              errorState={
                <ErrorState
                  isInline
                  title="Không tải được danh sách vận đơn"
                  action={
                    <Button
                      variant="outline"
                      onClick={() => {
                        void shipmentsQuery.refetch();
                      }}
                    >
                      Thử lại
                    </Button>
                  }
                />
              }
              toolbar={(columnsControl) => (
                <OpsTableToolbar
                  columnsControl={columnsControl}
                  onReload={() => {
                    void shipmentsQuery.refetch();
                  }}
                  reloadLabel="Làm mới"
                  isReloading={shipmentsQuery.isFetching}
                />
              )}
            />
          </div>
        ) : null}
      </div>

      {canSimulate || !isLoginOpen ? null : (
        <SimulatorLoginDialog
          onClose={() => {
            setIsLoginOpen(false);
          }}
        />
      )}
    </PageShell>
  );
}
