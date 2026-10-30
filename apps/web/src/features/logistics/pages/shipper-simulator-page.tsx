import {
  CheckCircle2,
  Clock,
  ExternalLink,
  FastForward,
  Package,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { formatVnd } from '@/features/home';
import {
  useConfirmSubOrder,
  useGenerateReconciliation,
  useReconciliations,
  useRunPayoutCycle,
  useSettleReconciliation,
  useShipments,
  useUpdateShipmentStatus,
} from '@/features/logistics/api';
import { useToast } from '@/shared/ui';

export function ShipperSimulatorPage() {
  const { showToast } = useToast();
  const { data: shipments, isLoading: isShipmentsLoading } = useShipments();
  const { data: reconciliations, isLoading: isReconLoading } = useReconciliations();

  const updateStatusMutation = useUpdateShipmentStatus();
  const confirmSubOrderMutation = useConfirmSubOrder();
  const generateReconMutation = useGenerateReconciliation();
  const settleReconMutation = useSettleReconciliation();
  const runPayoutMutation = useRunPayoutCycle();

  const [settleBankRef, setSettleBankRef] = useState('VIB-FT-OCOP-20261023');
  const [activeTab, setActiveTab] = useState<'shipments' | 'reconciliation' | 'escrow'>(
    'shipments',
  );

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

  return (
    <div className="min-h-screen bg-slate-50 pb-20">
      {/* Top Banner */}
      <header className="border-b border-emerald-900 bg-[#1E4D2B] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="backdrop-blur-xs flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white">
              <Truck className="h-6 w-6" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold">Simulator Shipper & Đối soát COD</h1>
                <span className="rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                  Dev Sandbox
                </span>
              </div>
              <p className="text-xs text-emerald-100/80">
                Mô phỏng bưu tá nhận hàng, giao hàng, thu COD, đối soát với sàn và giải ngân Payout
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/cart"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
            >
              Giỏ hàng
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        {/* Navigation Tabs */}
        <div className="mb-6 flex gap-2 border-b border-gray-200 pb-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab('shipments');
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              activeTab === 'shipments'
                ? 'bg-[#1E4D2B] text-white shadow-sm'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            <Truck className="h-4 w-4" />
            Vận đơn & Giao hàng ({shipments?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('reconciliation');
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              activeTab === 'reconciliation'
                ? 'bg-[#1E4D2B] text-white shadow-sm'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Đối soát COD Nhà xe ({reconciliations?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('escrow');
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              activeTab === 'escrow'
                ? 'bg-[#1E4D2B] text-white shadow-sm'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            <FastForward className="h-4 w-4" />
            4-Gate Escrow & Payout HTX
          </button>
        </div>

        {/* Tab 1: Shipments */}
        {activeTab === 'shipments' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">Danh sách Vận đơn Vận chuyển</h2>
              <span className="text-xs text-gray-500">Tự động làm mới mỗi 5 giây</span>
            </div>

            {isShipmentsLoading ? (
              <div className="rounded-2xl border bg-white p-8 text-center text-sm text-gray-500">
                Đang tải danh sách vận đơn...
              </div>
            ) : !shipments || shipments.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-white p-12 text-center">
                <Package className="mx-auto h-12 w-12 text-gray-400" />
                <h3 className="mt-3 text-sm font-bold text-gray-900">Chưa có vận đơn nào</h3>
                <p className="mt-1 text-xs text-gray-500">
                  Hãy vào Giỏ hàng và tiến hành Đặt hàng bằng phương thức COD để tạo kiện hàng mới.
                </p>
                <Link
                  to="/cart"
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#1E4D2B] px-4 py-2 text-xs font-semibold text-white shadow-sm"
                >
                  Tới Giỏ hàng
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {shipments.map((s) => (
                  <div
                    key={s.id}
                    className="shadow-xs flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 transition hover:border-gray-300"
                  >
                    <div>
                      {/* Top Row: Tracking & Status Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                        <div>
                          <span className="font-mono text-xs font-bold text-gray-800">
                            {s.trackingCode}
                          </span>
                          <span className="ml-2 rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                            {s.carrierCode}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {/* Shipping Status */}
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              s.shippingStatus === 'DELIVERED'
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                                : s.shippingStatus === 'DELIVERY_FAILED'
                                  ? 'border border-red-200 bg-red-50 text-red-800'
                                  : s.shippingStatus === 'RETURNING' ||
                                      s.shippingStatus === 'RETURNED'
                                    ? 'border border-purple-200 bg-purple-50 text-purple-800'
                                    : 'border border-blue-200 bg-blue-50 text-blue-800'
                            }`}
                          >
                            {s.shippingStatus}
                          </span>

                          {/* COD Status */}
                          {s.codAmountMinor > 0 && (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                s.codStatus === 'COLLECTED'
                                  ? 'border border-emerald-300 bg-emerald-100 text-emerald-900'
                                  : s.codStatus === 'FAILED'
                                    ? 'border border-red-300 bg-red-100 text-red-900'
                                    : 'border border-amber-300 bg-amber-100 text-amber-900'
                              }`}
                            >
                              COD: {s.codStatus}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Content Details */}
                      <div className="mt-3 space-y-1.5 text-xs text-gray-600">
                        <div className="flex items-center justify-between">
                          <span>Đơn hàng tổng:</span>
                          <Link
                            to={`/orders/${s.orderCode}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                          >
                            #{s.orderCode}
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>HTX người gửi:</span>
                          <span className="font-medium text-gray-800">{s.vendorName}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span>Người nhận:</span>
                          <span className="font-medium text-gray-800">
                            {s.recipientAddressSnapshot.name} ({s.recipientAddressSnapshot.phone})
                          </span>
                        </div>
                        <div className="flex items-start justify-between">
                          <span className="shrink-0">Địa chỉ:</span>
                          <span className="text-right font-medium text-gray-800">
                            {s.recipientAddressSnapshot.fullAddressText}
                          </span>
                        </div>
                        <div className="flex items-center justify-between border-t border-gray-100 pt-2 text-sm font-bold text-gray-900">
                          <span>Tiền thu COD:</span>
                          <span className="text-emerald-700">{formatVnd(s.codAmountMinor)}</span>
                        </div>
                      </div>

                      {/* Failure history if any */}
                      {s.deliveryAttempts && s.deliveryAttempts.length > 0 && (
                        <div className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2 text-[11px] text-red-800">
                          <strong className="font-semibold">Lịch sử giao thất bại:</strong>
                          <ul className="mt-1 list-disc pl-4">
                            {s.deliveryAttempts.map((att) => (
                              <li key={`attempt-${String(att.attemptNo)}-${att.occurredAt}`}>
                                Lần {String(att.attemptNo)}: {att.reason} (
                                {new Date(att.occurredAt).toLocaleTimeString()})
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Quick Shipper Action Buttons */}
                    <div className="mt-4 border-t border-gray-100 pt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-gray-500">
                          Thao tác xử lý:
                        </span>
                        {s.subOrderStatus && (
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                              s.subOrderStatus === 'CONFIRMED'
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                                : s.subOrderStatus === 'AWAITING_CONFIRMATION'
                                  ? 'border border-amber-200 bg-amber-50 text-amber-700'
                                  : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            Đơn con: {s.subOrderStatus}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {s.subOrderStatus === 'AWAITING_CONFIRMATION' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleConfirmSubOrder(s.subOrderId);
                            }}
                            disabled={confirmSubOrderMutation.isPending}
                            className="shadow-xs rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            🧑‍🌾 HTX Xác nhận đơn
                          </button>
                        )}

                        {s.shippingStatus === 'READY_TO_PICK' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateStatus(s.id, 'PICKED');
                            }}
                            className="rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                          >
                            📦 Lấy hàng (PICKED)
                          </button>
                        )}

                        {s.shippingStatus === 'PICKED' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateStatus(s.id, 'IN_TRANSIT');
                            }}
                            className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            🚛 Trung chuyển (IN_TRANSIT)
                          </button>
                        )}

                        {s.shippingStatus === 'IN_TRANSIT' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateStatus(s.id, 'OUT_FOR_DELIVERY');
                            }}
                            className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                          >
                            🛵 Đi giao (OUT_FOR_DELIVERY)
                          </button>
                        )}

                        {s.shippingStatus === 'OUT_FOR_DELIVERY' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateStatus(s.id, 'DELIVERED', true);
                              }}
                              className="shadow-xs rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                            >
                              ✅ Giao thành công & Thu tiền COD
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateStatus(
                                  s.id,
                                  'DELIVERY_FAILED',
                                  false,
                                  'Khách không nghe máy lần 1',
                                );
                              }}
                              className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              ❌ Giao thất bại
                            </button>
                          </>
                        )}

                        {s.shippingStatus === 'DELIVERY_FAILED' && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateStatus(s.id, 'OUT_FOR_DELIVERY');
                              }}
                              className="rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                            >
                              🛵 Giao lại lần 2
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                handleUpdateStatus(s.id, 'RETURNING');
                              }}
                              className="rounded-lg bg-purple-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-700"
                            >
                              ↩️ Bắt đầu chuyển hoàn (RETURNING)
                            </button>
                          </>
                        )}

                        {s.shippingStatus === 'RETURNING' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateStatus(s.id, 'RETURNED', false);
                            }}
                            className="rounded-lg bg-purple-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-purple-900"
                          >
                            Cửa hàng đã nhận hàng trả
                          </button>
                        )}

                        {s.shippingStatus === 'DELIVERED' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" /> Đã hoàn tất giao hàng & thu tiền
                          </span>
                        )}

                        {s.shippingStatus === 'RETURNED' && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-purple-700">
                            <RotateCcw className="h-4 w-4" /> Đã hoàn về kho HTX
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Carrier Reconciliation */}
        {activeTab === 'reconciliation' && (
          <div className="space-y-4">
            <div className="shadow-xs flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-5">
              <div>
                <h2 className="text-base font-bold text-gray-900">Bảng kê Đối soát COD (GHTK)</h2>
                <p className="text-xs text-gray-500">
                  Gom tất cả kiện hàng đã Giao thành công (DELIVERED) & Thu COD để đối soát cước phí
                </p>
              </div>
              <button
                type="button"
                onClick={handleGenerateRecon}
                disabled={generateReconMutation.isPending}
                className="inline-flex items-center gap-2 rounded-xl bg-[#1E4D2B] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#1E4D2B]/90 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4" />
                {generateReconMutation.isPending ? 'Đang lập bảng...' : 'Tạo bảng kê đối soát mới'}
              </button>
            </div>

            {isReconLoading ? (
              <div className="rounded-2xl border bg-white p-8 text-center text-sm text-gray-500">
                Đang tải dữ liệu đối soát...
              </div>
            ) : !reconciliations || reconciliations.length === 0 ? (
              <div className="rounded-2xl border border-dashed bg-white p-12 text-center text-sm text-gray-500">
                Chưa có bảng kê đối soát nào. Nhấn nút &quot;Tạo bảng kê đối soát mới&quot; sau khi
                bưu tá đã giao hàng thành công.
              </div>
            ) : (
              <div className="space-y-4">
                {reconciliations.map((recon) => (
                  <div
                    key={recon.id}
                    className="shadow-xs rounded-2xl border border-gray-200 bg-white p-5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                      <div>
                        <span className="font-mono text-sm font-bold text-gray-900">
                          {recon.reconciliationCode}
                        </span>
                        <span className="ml-2 rounded-md bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700">
                          {recon.carrierCode}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          recon.status === 'SETTLED'
                            ? 'border border-emerald-300 bg-emerald-100 text-emerald-900'
                            : 'border border-amber-300 bg-amber-100 text-amber-900'
                        }`}
                      >
                        {recon.status === 'SETTLED'
                          ? 'ĐÃ TẤT TOÁN VỀ SÀN'
                          : 'CHỜ TẤT TOÁN (MATCHED)'}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
                      <div className="rounded-xl bg-gray-50 p-3">
                        <div className="text-gray-500">Số lượng kiện:</div>
                        <div className="mt-1 text-base font-bold text-gray-900">
                          {recon.totalShipmentsCount} kiện
                        </div>
                      </div>
                      <div className="rounded-xl bg-gray-50 p-3">
                        <div className="text-gray-500">Tổng COD bưu tá thu:</div>
                        <div className="mt-1 text-base font-bold text-emerald-700">
                          {formatVnd(recon.totalCodCollectedMinor)}
                        </div>
                      </div>
                      <div className="rounded-xl bg-gray-50 p-3">
                        <div className="text-gray-500">Khấu trừ cước ship:</div>
                        <div className="mt-1 text-base font-bold text-red-600">
                          - {formatVnd(recon.totalShippingFeeDeductedMinor)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                        <div className="font-semibold text-emerald-800">Thực nhận về Sàn:</div>
                        <div className="mt-1 text-base font-extrabold text-emerald-900">
                          {formatVnd(recon.netExpectedPayoutMinor)}
                        </div>
                      </div>
                    </div>

                    {recon.status !== 'SETTLED' ? (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-gray-600">Mã UNC ngân hàng:</span>
                          <input
                            type="text"
                            value={settleBankRef}
                            onChange={(e) => {
                              setSettleBankRef(e.target.value);
                            }}
                            className="rounded-lg border border-gray-300 px-2.5 py-1 font-mono text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleSettleRecon(recon.id, recon.netExpectedPayoutMinor);
                          }}
                          disabled={settleReconMutation.isPending}
                          className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                        >
                          {settleReconMutation.isPending
                            ? 'Đang tất toán...'
                            : 'Xác nhận Nhà xe chuyển tiền về Sàn (Settle)'}
                        </button>
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center gap-2 border-t border-gray-100 pt-2 text-xs text-gray-500">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        <span>
                          Đã tất toán lúc{' '}
                          {recon.settledAt ? new Date(recon.settledAt).toLocaleString() : ''} - Mã
                          tham chiếu: {recon.bankTransferReference}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Escrow 4-Gate Payout Engine */}
        {activeTab === 'escrow' && (
          <div className="space-y-4">
            <div className="shadow-xs rounded-2xl border border-gray-200 bg-white p-6">
              <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                  <ShieldCheck className="h-6 w-6" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    Động cơ 4 Cổng Giải ngân Quỹ Escrow (4-Gate Payout Engine)
                  </h2>
                  <p className="text-xs text-gray-500">
                    Chỉ những đơn con thỏa mãn đầy đủ 4 cổng mới được quyết toán chuyển tiền về HTX
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <div className="font-bold text-gray-900">Gate 1: Trạng thái</div>
                  <div className="mt-1 text-gray-500">Đơn con phải có trạng thái DELIVERED.</div>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <div className="font-bold text-gray-900">Gate 2: Dòng tiền</div>
                  <div className="mt-1 text-gray-500">
                    Đã thu COD + Bảng đối soát nhà xe đã SETTLED về Sàn.
                  </div>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <div className="font-bold text-gray-900">Gate 3: Hạn giữ 72h</div>
                  <div className="mt-1 text-gray-500">
                    Đủ 72 giờ tính từ lúc giao hàng thành công.
                  </div>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <div className="font-bold text-gray-900">Gate 4: Tranh chấp</div>
                  <div className="mt-1 text-gray-500">
                    Không có khiếu nại (Dispute) đang đóng băng.
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    handleRunPayout(true);
                  }}
                  disabled={runPayoutMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                >
                  <FastForward className="h-4 w-4" />
                  {runPayoutMutation.isPending
                    ? 'Đang kiểm tra...'
                    : '⚡ Chạy giải ngân ngay (Bypass 72h Time-lock cho Demo)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleRunPayout(false);
                  }}
                  disabled={runPayoutMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-800 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-900 disabled:opacity-50"
                >
                  <Clock className="h-4 w-4" />
                  Quét chuẩn 72 giờ thực tế
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
