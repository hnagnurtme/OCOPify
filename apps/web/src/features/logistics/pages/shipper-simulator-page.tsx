import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FastForward,
  Package,
  RotateCcw,
  ShieldCheck,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import {
  useConfirmSubOrder,
  useGenerateReconciliation,
  useReconciliations,
  useRunPayoutCycle,
  useSettleReconciliation,
  useShipments,
  useUpdateShipmentStatus,
  type ReconciliationBatch,
  type ShipmentItem,
} from '@/features/logistics/api';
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
  Card,
  CodeCell,
  EmptyState,
  ErrorState,
  IconText,
  Input,
  PageHeader,
  PageShell,
  Stack,
  TEXT_LINK,
  Tabs,
  TextCell,
  buttonVariants,
  useToast,
  type BadgeTone,
} from '@/shared/ui';

type SimulatorTab = 'shipments' | 'reconciliation' | 'escrow';

function toSimulatorTab(value: string | null): SimulatorTab {
  if (value === 'reconciliation' || value === 'escrow') return value;
  return 'shipments';
}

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

export function ShipperSimulatorPage() {
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const activeTab = toSimulatorTab(params.get('tab'));

  const shipmentsQuery = useShipments();
  const reconciliationsQuery = useReconciliations();
  const shipments = shipmentsQuery.data ?? [];
  const reconciliations = reconciliationsQuery.data ?? [];

  const updateStatusMutation = useUpdateShipmentStatus();
  const confirmSubOrderMutation = useConfirmSubOrder();
  const generateReconMutation = useGenerateReconciliation();
  const settleReconMutation = useSettleReconciliation();
  const runPayoutMutation = useRunPayoutCycle();

  const [settleBankRef, setSettleBankRef] = useState('VIB-FT-OCOP-20261023');

  const handleTabChange = (next: string) => {
    const tab = toSimulatorTab(next);
    const nextParams = new URLSearchParams(params);
    if (tab === 'shipments') nextParams.delete('tab');
    else nextParams.set('tab', tab);
    setParams(nextParams, { replace: true });
  };

  const handleConfirmSubOrder = (subOrderId: string) => {
    confirmSubOrderMutation.mutate(
      { subOrderId },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: 'Hợp tác xã đã xác nhận đơn hàng thành công!',
          });
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Lỗi khi xác nhận đơn hàng',
          });
        },
      },
    );
  };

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

  const handleGenerateRecon = () => {
    generateReconMutation.mutate(
      { carrierCode: 'GHTK' },
      {
        onSuccess: (res) => {
          const code = typeof res.reconciliationCode === 'string' ? res.reconciliationCode : '';
          showToast({
            type: 'success',
            message: `Đã lập bảng đối soát ${code} thành công!`,
          });
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Không có kiện COD nào đủ điều kiện',
          });
        },
      },
    );
  };

  const handleSettleRecon = (reconId: string, expectedAmount: number) => {
    settleReconMutation.mutate(
      {
        id: reconId,
        body: {
          actualReceivedAmountMinor: expectedAmount,
          bankTransferReference: settleBankRef,
          notes: 'Nhà xe chuyển khoản đúng khớp 100%',
        },
      },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: 'Tất toán đối soát thành công! Tiền COD đã kết chuyển vào tài khoản đảm bảo.',
          });
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Lỗi tất toán đối soát',
          });
        },
      },
    );
  };

  const handleRunPayout = (bypassTimeLock: boolean) => {
    runPayoutMutation.mutate(
      { bypassTimeLock },
      {
        onSuccess: (res) => {
          if (res.processedCount > 0) {
            showToast({
              type: 'success',
              message: `Đã giải ngân Payout thành công cho ${String(res.processedCount)} đơn con: ${res.settledSubOrderCodes.join(', ')}`,
            });
          } else {
            showToast({
              type: 'info',
              message: `Chưa có đơn nào đủ 4 Gate để giải ngân (${String(res.skippedCount)} đơn bị bỏ qua do chưa đủ điều kiện)`,
            });
          }
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Lỗi xử lý Payout',
          });
        },
      },
    );
  };

  const buildShipmentActions = (s: ShipmentItem): RowActionItem[] => {
    const items: RowActionItem[] = [];
    if (s.subOrderStatus === 'AWAITING_CONFIRMATION') {
      items.push({
        key: 'confirm-sub-order',
        label: 'HTX Xác nhận đơn',
        icon: Store,
        showLabelInline: true,
        disabled: confirmSubOrderMutation.isPending,
        onClick: () => {
          handleConfirmSubOrder(s.subOrderId);
        },
      });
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
      items.push(
        {
          key: 'redeliver',
          label: 'Giao lại lần 2',
          icon: Truck,
          showLabelInline: true,
          disabled: updateStatusMutation.isPending,
          onClick: () => {
            handleUpdateStatus(s.id, 'OUT_FOR_DELIVERY');
          },
        },
        {
          key: 'returning',
          label: 'Bắt đầu chuyển hoàn (RETURNING)',
          icon: RotateCcw,
          tone: 'danger',
          disabled: updateStatusMutation.isPending,
          onClick: () => {
            handleUpdateStatus(s.id, 'RETURNING');
          },
        },
      );
    }
    if (s.shippingStatus === 'RETURNING') {
      items.push({
        key: 'returned',
        label: 'Cửa hàng đã nhận hàng trả',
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
        return <RowActions maxInline={2} actions={actions} />;
      },
    },
  ];

  const reconciliationColumns: readonly OpsTableColumn<ReconciliationBatch>[] = [
    {
      id: 'code',
      header: 'Mã bảng kê',
      kind: 'code',
      hideable: false,
      cell: (recon) => (
        <div className="flex flex-col items-start gap-1">
          <CodeCell value={recon.reconciliationCode} />
          <OpsStatusBadge variant="outline" tone="neutral" label={recon.carrierCode} />
        </div>
      ),
    },
    {
      id: 'shipmentsCount',
      header: 'Số kiện',
      kind: 'number',
      cell: (recon) => (
        <span className="tabular-nums">{`${String(recon.totalShipmentsCount)} kiện`}</span>
      ),
    },
    {
      id: 'codCollected',
      header: 'Tổng COD thu',
      kind: 'number',
      priority: 2,
      cell: (recon) => (
        <span className="text-foreground tabular-nums">
          {formatVnd(recon.totalCodCollectedMinor)}
        </span>
      ),
    },
    {
      id: 'shippingFee',
      header: 'Cước khấu trừ',
      kind: 'number',
      priority: 2,
      cell: (recon) => (
        <span className="text-destructive tabular-nums">
          {`- ${formatVnd(recon.totalShippingFeeDeductedMinor)}`}
        </span>
      ),
    },
    {
      id: 'netPayout',
      header: 'Thực nhận về Sàn',
      kind: 'number',
      cell: (recon) => (
        <span className="text-foreground font-semibold tabular-nums">
          {formatVnd(recon.netExpectedPayoutMinor)}
        </span>
      ),
    },
    {
      id: 'status',
      header: 'Trạng thái',
      kind: 'status',
      hideable: false,
      cell: (recon) => (
        <OpsStatusBadge
          tone={recon.status === 'SETTLED' ? 'success' : 'warning'}
          label={recon.status === 'SETTLED' ? 'Đã tất toán về Sàn' : 'Chờ tất toán (MATCHED)'}
        />
      ),
    },
    {
      id: 'actions',
      header: 'Tất toán',
      kind: 'actions',
      width: 'lg',
      sticky: 'right',
      hideable: false,
      cell: (recon) =>
        recon.status === 'SETTLED' ? (
          <TextCell
            value={recon.bankTransferReference ?? 'Đã tất toán'}
            secondary={recon.settledAt ? new Date(recon.settledAt).toLocaleString('vi-VN') : null}
          />
        ) : (
          <RowActions
            actions={[
              {
                key: 'settle',
                label: 'Xác nhận tất toán (Settle)',
                icon: ShieldCheck,
                showLabelInline: true,
                disabled: settleReconMutation.isPending,
                onClick: () => {
                  handleSettleRecon(recon.id, recon.netExpectedPayoutMinor);
                },
              },
            ]}
          />
        ),
    },
  ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title="Simulator Shipper & Đối soát COD"
          subtitle="Mô phỏng bưu tá nhận hàng, giao hàng, thu COD, đối soát với sàn và giải ngân Payout"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <OpsStatusBadge variant="outline" tone="info" label="Dev Sandbox" />
              <Link to="/cart" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                Giỏ hàng
              </Link>
            </div>
          }
        />
      }
    >
      <Tabs
        label="Phân khu giả lập vận chuyển"
        value={activeTab}
        options={[
          {
            value: 'shipments',
            label: `Vận đơn & Giao hàng (${String(shipments.length)})`,
          },
          {
            value: 'reconciliation',
            label: `Đối soát COD Nhà xe (${String(reconciliations.length)})`,
          },
          {
            value: 'escrow',
            label: '4-Gate Escrow & Payout HTX',
          },
        ]}
        onValueChange={handleTabChange}
      >
        {activeTab === 'shipments' ? (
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
        ) : null}

        {activeTab === 'reconciliation' ? (
          <OpsDataTable
            tableId="logistics-reconciliations"
            caption="Bảng kê đối soát COD nhà xe"
            cardHeader={{
              title: 'Bảng kê Đối soát COD (GHTK)',
              subtitle:
                'Gom tất cả kiện hàng đã giao thành công (DELIVERED) và thu COD để đối soát cước phí',
            }}
            columns={reconciliationColumns}
            rows={reconciliations}
            rowKey={(r) => r.id}
            {...resolveTableState({
              query: reconciliationsQuery,
              hasData: reconciliationsQuery.data !== undefined,
              rowCount: reconciliations.length,
              hasFilters: false,
            })}
            onRetry={() => {
              void reconciliationsQuery.refetch();
            }}
            emptyState={
              <EmptyState
                isInline
                title="Chưa có bảng kê đối soát nào"
                description="Nhấn nút Tạo bảng kê đối soát mới sau khi bưu tá đã giao hàng thành công."
                action={
                  <Button isLoading={generateReconMutation.isPending} onClick={handleGenerateRecon}>
                    Tạo bảng kê đối soát mới
                  </Button>
                }
              />
            }
            errorState={
              <ErrorState
                isInline
                title="Không tải được dữ liệu đối soát"
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      void reconciliationsQuery.refetch();
                    }}
                  >
                    Thử lại
                  </Button>
                }
              />
            }
            toolbar={(columnsControl) => (
              <OpsTableToolbar
                filters={
                  <div className="w-full sm:w-64">
                    <Input
                      aria-label="Mã UNC ngân hàng"
                      placeholder="Mã UNC ngân hàng"
                      value={settleBankRef}
                      onChange={(e) => {
                        setSettleBankRef(e.target.value);
                      }}
                    />
                  </div>
                }
                actions={
                  <Button
                    size="sm"
                    isLoading={generateReconMutation.isPending}
                    onClick={handleGenerateRecon}
                  >
                    <IconText icon={<ShieldCheck aria-hidden="true" className="size-4" />}>
                      Tạo bảng kê đối soát mới
                    </IconText>
                  </Button>
                }
                columnsControl={columnsControl}
                onReload={() => {
                  void reconciliationsQuery.refetch();
                }}
                reloadLabel="Làm mới"
                isReloading={reconciliationsQuery.isFetching}
              />
            )}
          />
        ) : null}

        {activeTab === 'escrow' ? (
          <Card className="flex flex-col gap-6">
            <div>
              <h2 className="text-heading text-foreground">
                Động cơ 4 Cổng Giải ngân Quỹ Escrow (4-Gate Payout Engine)
              </h2>
              <p className="text-muted-foreground text-label">
                Chỉ những đơn con thỏa mãn đầy đủ 4 cổng mới được quyết toán chuyển tiền về HTX.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-inner border-border bg-muted border p-4">
                <p className="text-label text-foreground font-semibold">Gate 1: Trạng thái</p>
                <p className="text-muted-foreground text-caption mt-1.5">
                  Đơn con phải có trạng thái DELIVERED.
                </p>
              </div>
              <div className="rounded-inner border-border bg-muted border p-4">
                <p className="text-label text-foreground font-semibold">Gate 2: Dòng tiền</p>
                <p className="text-muted-foreground text-caption mt-1.5">
                  Đã thu COD và bảng đối soát nhà xe đã SETTLED về Sàn.
                </p>
              </div>
              <div className="rounded-inner border-border bg-muted border p-4">
                <p className="text-label text-foreground font-semibold">Gate 3: Hạn giữ 72h</p>
                <p className="text-muted-foreground text-caption mt-1.5">
                  Đủ 72 giờ tính từ lúc giao hàng thành công.
                </p>
              </div>
              <div className="rounded-inner border-border bg-muted border p-4">
                <p className="text-label text-foreground font-semibold">Gate 4: Tranh chấp</p>
                <p className="text-muted-foreground text-caption mt-1.5">
                  Không có khiếu nại (Dispute) đang đóng băng.
                </p>
              </div>
            </div>

            <Stack gap="tight">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  isLoading={runPayoutMutation.isPending}
                  onClick={() => {
                    handleRunPayout(true);
                  }}
                >
                  <IconText icon={<FastForward aria-hidden="true" className="size-4" />}>
                    Chạy giải ngân ngay (Bypass 72h Time-lock cho Demo)
                  </IconText>
                </Button>
                <Button
                  variant="outline"
                  isLoading={runPayoutMutation.isPending}
                  onClick={() => {
                    handleRunPayout(false);
                  }}
                >
                  <IconText icon={<Clock aria-hidden="true" className="size-4" />}>
                    Quét chuẩn 72 giờ thực tế
                  </IconText>
                </Button>
              </div>
            </Stack>
          </Card>
        ) : null}
      </Tabs>
    </PageShell>
  );
}
