import { ArrowLeft, MapPin, Phone, ShieldCheck, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import {
  useOrderDetail,
  useSwitchPaymentMethod,
  useVerifyPayment,
  useVerifyVnpayReturn,
} from '@/features/checkout/api';
import {
  CountdownTimerBanner,
  EscrowProtectionCard,
  MomoIcon,
  OrderLedgerStatementModal,
  SubOrderPackageCard,
  VietQrIcon,
  VietQrPaymentModal,
  VnpayIcon,
  ZaloPayIcon,
} from '@/features/checkout/components';
import { StorefrontFooter, StorefrontHeader, formatVnd } from '@/features/home';
import { useToast } from '@/shared/ui';

function renderPaymentMethodBadge(method: string) {
  if (method === 'VNPAY') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#005BAA]">
        <VnpayIcon className="h-4 w-4" />
        <span>Cổng VNPay</span>
      </span>
    );
  }
  if (method === 'VIETQR') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
        <VietQrIcon className="h-4 w-4" />
        <span>VietQR (Napas 24/7)</span>
      </span>
    );
  }
  if (method === 'MOMO') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg border border-pink-200 bg-pink-50 px-2.5 py-1 text-xs font-bold text-[#A50064]">
        <MomoIcon className="h-4 w-4" />
        <span>Ví MoMo</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-[#0068FF]">
      <ZaloPayIcon className="h-4 w-4" />
      <span>Ví ZaloPay</span>
    </span>
  );
}

export function OrderTrackingPage() {
  const { orderCode } = useParams<{ orderCode: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: order, isLoading, isError, error, refetch } = useOrderDetail(orderCode);
  const verifyPaymentMutation = useVerifyPayment();
  const verifyVnpayMutation = useVerifyVnpayReturn();
  const switchPaymentMutation = useSwitchPaymentMethod();
  const { showToast } = useToast();

  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [hasProcessedVnpayReturn, setHasProcessedVnpayReturn] = useState(false);
  const [hasProcessedZalopayReturn, setHasProcessedZalopayReturn] = useState(false);

  useEffect(() => {
    if (hasProcessedZalopayReturn || !orderCode) {
      return;
    }

    const apptransid = searchParams.get('apptransid') ?? searchParams.get('app_trans_id');
    const checksum = searchParams.get('checksum') ?? searchParams.get('checkSum');
    if (!apptransid && !checksum) {
      return;
    }

    setHasProcessedZalopayReturn(true);
    const status = searchParams.get('status');

    // Clean up ZaloPay params from URL
    setSearchParams({}, { replace: true });

    if (status === '1') {
      verifyPaymentMutation.mutate(orderCode, {
        onSuccess: () => {
          showToast({
            type: 'success',
            message:
              'Thanh toán qua ZaloPay thành công! Đơn hàng của bạn đang được người bán chuẩn bị.',
          });
          void refetch();
        },
        onError: () => {
          void refetch();
        },
      });
    } else {
      showToast({
        type: 'error',
        message:
          'Giao dịch ZaloPay chưa hoàn tất hoặc đã bị hủy. Bạn có thể thanh toán lại hoặc đổi phương thức.',
      });
      void refetch();
    }
  }, [
    searchParams,
    orderCode,
    hasProcessedZalopayReturn,
    verifyPaymentMutation,
    showToast,
    setSearchParams,
    refetch,
  ]);

  useEffect(() => {
    if (hasProcessedVnpayReturn || !orderCode) {
      return;
    }

    const secureHash = searchParams.get('vnp_SecureHash') ?? searchParams.get('vnp_securehash');
    if (!secureHash) {
      return;
    }

    setHasProcessedVnpayReturn(true);

    const vnpParams: Record<string, string> = {};
    searchParams.forEach((val, key) => {
      vnpParams[key] = val;
    });

    const responseCode =
      searchParams.get('vnp_ResponseCode') ?? searchParams.get('vnp_responsecode');

    // Clean up vnp_* params from URL
    setSearchParams({}, { replace: true });

    verifyVnpayMutation.mutate(
      {
        orderCode,
        vnpParams,
      },
      {
        onSuccess: () => {
          if (responseCode === '00') {
            showToast({
              type: 'success',
              message:
                'Thanh toán qua VNPay thành công! Đơn hàng của bạn đang được người bán chuẩn bị.',
            });
          } else {
            showToast({
              type: 'error',
              message:
                'Giao dịch VNPay chưa hoàn tất hoặc đã bị hủy. Bạn có thể thanh toán lại hoặc đổi phương thức.',
            });
          }
          void refetch();
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Xác thực kết quả thanh toán VNPay thất bại.',
          });
        },
      },
    );
  }, [
    searchParams,
    orderCode,
    hasProcessedVnpayReturn,
    verifyVnpayMutation,
    showToast,
    setSearchParams,
    refetch,
  ]);

  if (isLoading) {
    return (
      <div
        data-testid="order-tracking-loading"
        className="bg-background flex min-h-screen flex-col"
      >
        <StorefrontHeader />
        <div className="flex flex-1 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#1E4D2B] border-t-transparent" />
        </div>
        <StorefrontFooter />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div data-testid="order-tracking-error" className="bg-background flex min-h-screen flex-col">
        <StorefrontHeader />
        <main className="max-w-storefront mx-auto w-full flex-1 px-4 py-12 text-center">
          <h2 className="text-xl font-bold text-gray-900">Không tìm thấy đơn hàng</h2>
          <p className="mt-2 text-sm text-gray-500">
            {error?.message ?? 'Mã đơn hàng không hợp lệ hoặc bạn không có quyền truy cập.'}
          </p>
          <Link
            to="/profile/orders"
            className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-[#1E4D2B] px-5 text-sm font-bold text-white hover:bg-[#166534]"
          >
            Quay lại danh sách đơn mua
          </Link>
        </main>
        <StorefrontFooter />
      </div>
    );
  }

  const isPendingPayment = order.status === 'PENDING_PAYMENT';
  const subOrders = order.subOrders;

  return (
    <div data-testid="order-tracking-page" className="flex min-h-screen flex-col bg-[#F8F9FA]">
      <StorefrontHeader />

      <main className="max-w-storefront mx-auto w-full flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* 1. Breadcrumb & Back Link */}
        <div className="flex items-center justify-between">
          <Link
            to="/profile/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 hover:text-[#1E4D2B]"
          >
            <ArrowLeft className="h-4 w-4" />
            Quay lại đơn mua
          </Link>
          <span className="text-xs text-gray-400">
            Ngày đặt: {new Date(order.createdAt).toLocaleString('vi-VN')}
          </span>
        </div>

        {/* 2. Banner đếm ngược 15 phút nếu đơn đang giữ kho PENDING_PAYMENT */}
        {isPendingPayment && (
          <CountdownTimerBanner
            expiresAt={order.expiresAt}
            onExpired={() => {
              void refetch();
            }}
          />
        )}

        {/* 3. Header trạng thái đơn tổng */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-extrabold text-gray-900">
                Chi tiết đơn hàng #{order.orderCode}
              </h1>
              <span
                data-testid="order-status-badge"
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                  order.status === 'PAID'
                    ? 'border-emerald-200/70 bg-emerald-50 text-emerald-800'
                    : order.status === 'PROCESSING'
                      ? 'border-sky-200/70 bg-sky-50 text-sky-800'
                      : order.status === 'COMPLETED'
                        ? 'border-slate-200/70 bg-slate-100 text-slate-800'
                        : order.status === 'CANCELLED'
                          ? 'border-red-200/70 bg-red-50 text-red-800'
                          : 'border-amber-200/70 bg-amber-50 text-amber-800'
                }`}
              >
                {(order.status === 'PAID' || order.status === 'PROCESSING') && (
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                )}
                {order.status === 'PAID'
                  ? 'ĐÃ THANH TOÁN'
                  : order.status === 'PROCESSING'
                    ? 'CỬA HÀNG ĐANG XỬ LÝ & ĐÓNG GÓI'
                    : order.status === 'COMPLETED'
                      ? 'HOÀN TẤT ĐƠN HÀNG'
                      : order.status === 'CANCELLED'
                        ? 'ĐÃ HỦY ĐƠN HÀNG'
                        : 'CHỜ THANH TOÁN (GIỮ KHO 15P)'}
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Đơn hàng gồm{' '}
              <strong className="font-semibold text-gray-900">{subOrders.length} kiện hàng</strong>{' '}
              từ {subOrders.length} cửa hàng khác nhau và được vận chuyển độc lập.
            </p>
          </div>

          {isPendingPayment && (
            <div className="flex flex-wrap items-center gap-2.5">
              {order.selectedPaymentMethod === 'ZALOPAY' ? (
                <>
                  <button
                    type="button"
                    data-testid="pay-zalopay-btn"
                    disabled={switchPaymentMutation.isPending}
                    onClick={() => {
                      const next = order.activePayment?.nextAction;
                      if (next?.type === 'REDIRECT' && next.redirectUrl) {
                        window.location.assign(next.redirectUrl);
                      } else {
                        switchPaymentMutation.mutate(
                          { orderCode: order.orderCode, body: { paymentMethod: 'ZALOPAY' } },
                          {
                            onSuccess: (switchedOrder) => {
                              const newNext = switchedOrder.activePayment?.nextAction;
                              if (newNext?.type === 'REDIRECT' && newNext.redirectUrl) {
                                window.location.assign(newNext.redirectUrl);
                              }
                            },
                            onError: (err) => {
                              showToast({
                                type: 'error',
                                message: err.message || 'Không thể tạo link thanh toán ZaloPay.',
                              });
                            },
                          },
                        );
                      }
                    }}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0068FF] to-[#0052cc] px-6 text-sm font-bold text-white shadow-sm transition-all hover:from-[#0052cc] hover:to-[#003d99]"
                  >
                    <ZaloPayIcon className="h-5 w-5 rounded" />
                    Thanh toán qua ZaloPay ngay
                  </button>
                  <button
                    type="button"
                    data-testid="verify-payment-btn"
                    disabled={verifyPaymentMutation.isPending}
                    onClick={() => {
                      verifyPaymentMutation.mutate(order.orderCode, {
                        onSuccess: (updated) => {
                          if (updated.status === 'PAID') {
                            showToast({
                              type: 'success',
                              message: 'Đơn hàng đã được xác nhận thanh toán thành công!',
                            });
                          } else {
                            showToast({
                              type: 'info',
                              message: 'Đơn hàng vẫn đang chờ thanh toán từ ZaloPay.',
                            });
                          }
                          void refetch();
                        },
                        onError: (err) => {
                          showToast({
                            type: 'error',
                            message: err.message || 'Không thể tra cứu trạng thái thanh toán.',
                          });
                        },
                      });
                    }}
                    className="shadow-xs inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50/70 px-4 text-xs font-bold text-[#0068FF] transition-colors hover:bg-sky-100"
                  >
                    Kiểm tra kết quả thanh toán
                  </button>
                  <button
                    type="button"
                    data-testid="switch-to-vietqr-btn"
                    disabled={switchPaymentMutation.isPending}
                    onClick={() => {
                      switchPaymentMutation.mutate(
                        { orderCode: order.orderCode, body: { paymentMethod: 'VIETQR' } },
                        {
                          onSuccess: () => {
                            showToast({
                              type: 'success',
                              message: 'Đã đổi phương thức sang Quét mã VietQR!',
                            });
                            setIsQrModalOpen(true);
                          },
                          onError: (err) => {
                            showToast({
                              type: 'error',
                              message: err.message || 'Không thể đổi phương thức.',
                            });
                          },
                        },
                      );
                    }}
                    className="shadow-xs inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50/70 px-4 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-emerald-100"
                  >
                    <VietQrIcon className="h-4 w-4" />
                    Đổi sang VietQR
                  </button>
                </>
              ) : order.selectedPaymentMethod === 'VNPAY' ||
                order.activePayment?.nextAction?.type === 'REDIRECT' ? (
                <>
                  <button
                    type="button"
                    data-testid="pay-vnpay-btn"
                    disabled={switchPaymentMutation.isPending}
                    onClick={() => {
                      const next = order.activePayment?.nextAction;
                      if (next?.type === 'REDIRECT' && next.redirectUrl) {
                        window.location.assign(next.redirectUrl);
                      } else {
                        switchPaymentMutation.mutate(
                          { orderCode: order.orderCode, body: { paymentMethod: 'VNPAY' } },
                          {
                            onSuccess: (switchedOrder) => {
                              const newNext = switchedOrder.activePayment?.nextAction;
                              if (newNext?.type === 'REDIRECT' && newNext.redirectUrl) {
                                window.location.assign(newNext.redirectUrl);
                              }
                            },
                            onError: (err) => {
                              showToast({
                                type: 'error',
                                message: err.message || 'Không thể tạo link thanh toán VNPay.',
                              });
                            },
                          },
                        );
                      }
                    }}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#005BAA] to-[#004885] px-6 text-sm font-bold text-white shadow-sm transition-all hover:from-[#004885] hover:to-[#003766]"
                  >
                    <VnpayIcon className="h-5 w-5 rounded" />
                    Thanh toán qua VNPay ngay
                  </button>
                  <button
                    type="button"
                    data-testid="switch-to-vietqr-btn"
                    disabled={switchPaymentMutation.isPending}
                    onClick={() => {
                      switchPaymentMutation.mutate(
                        { orderCode: order.orderCode, body: { paymentMethod: 'VIETQR' } },
                        {
                          onSuccess: () => {
                            showToast({
                              type: 'success',
                              message: 'Đã đổi phương thức sang Quét mã VietQR!',
                            });
                            setIsQrModalOpen(true);
                          },
                          onError: (err) => {
                            showToast({
                              type: 'error',
                              message: err.message || 'Không thể đổi phương thức.',
                            });
                          },
                        },
                      );
                    }}
                    className="shadow-xs inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50/70 px-4 text-xs font-bold text-[#1E4D2B] transition-colors hover:bg-emerald-100"
                  >
                    <VietQrIcon className="h-4 w-4" />
                    Đổi sang VietQR
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    data-testid="open-qr-modal-btn"
                    onClick={() => {
                      setIsQrModalOpen(true);
                    }}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#1E4D2B] to-[#166534] px-6 text-sm font-bold text-white shadow-sm transition-all hover:from-[#166534] hover:to-[#14532D]"
                  >
                    <VietQrIcon className="h-5 w-5" />
                    Thanh toán VietQR ngay
                  </button>
                  <button
                    type="button"
                    data-testid="switch-to-vnpay-btn"
                    disabled={switchPaymentMutation.isPending}
                    onClick={() => {
                      switchPaymentMutation.mutate(
                        { orderCode: order.orderCode, body: { paymentMethod: 'VNPAY' } },
                        {
                          onSuccess: (switchedOrder) => {
                            const next = switchedOrder.activePayment?.nextAction;
                            if (next?.type === 'REDIRECT' && next.redirectUrl) {
                              showToast({
                                type: 'info',
                                message: 'Đang chuyển hướng sang cổng thanh toán VNPay...',
                              });
                              window.location.assign(next.redirectUrl);
                            }
                          },
                          onError: (err) => {
                            showToast({
                              type: 'error',
                              message: err.message || 'Không thể đổi phương thức.',
                            });
                          },
                        },
                      );
                    }}
                    className="shadow-xs inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-50/70 px-4 text-xs font-bold text-[#005BAA] transition-colors hover:bg-blue-100"
                  >
                    <VnpayIcon className="h-4 w-4" />
                    Đổi sang VNPay
                  </button>
                  <button
                    type="button"
                    data-testid="switch-to-zalopay-btn"
                    disabled={switchPaymentMutation.isPending}
                    onClick={() => {
                      switchPaymentMutation.mutate(
                        { orderCode: order.orderCode, body: { paymentMethod: 'ZALOPAY' } },
                        {
                          onSuccess: (switchedOrder) => {
                            const next = switchedOrder.activePayment?.nextAction;
                            if (next?.type === 'REDIRECT' && next.redirectUrl) {
                              showToast({
                                type: 'info',
                                message: 'Đang chuyển hướng sang cổng thanh toán ZaloPay...',
                              });
                              window.location.assign(next.redirectUrl);
                            }
                          },
                          onError: (err) => {
                            showToast({
                              type: 'error',
                              message: err.message || 'Không thể đổi phương thức.',
                            });
                          },
                        },
                      );
                    }}
                    className="shadow-xs inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-sky-300 bg-sky-50/70 px-4 text-xs font-bold text-[#0068FF] transition-colors hover:bg-sky-100"
                  >
                    <ZaloPayIcon className="h-4 w-4" />
                    Đổi sang ZaloPay
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* 4. Layout 2 cột: Trái (Kiện HTX) - Phải (Thanh toán & Escrow) */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Cột trái: Lộ trình kiện hàng từng cửa hàng (8 cột desktop) */}
          <div className="space-y-4 lg:col-span-8">
            <h2 className="text-sm font-bold uppercase tracking-wider text-gray-700">
              Lộ trình tách đơn theo cửa hàng ({subOrders.length} cửa hàng)
            </h2>

            {subOrders.map((pkg) => (
              <SubOrderPackageCard
                key={pkg.id}
                packageData={pkg}
                totalPackages={subOrders.length}
              />
            ))}
          </div>

          {/* Cột phải: Thông tin Thanh toán, Escrow & Địa chỉ (4 cột desktop) */}
          <div className="space-y-4 lg:col-span-4">
            {/* Thẻ Bảo vệ Tiền Escrow */}
            <EscrowProtectionCard amountMinor={order.grandTotalMinor} />

            {/* Thẻ Thông tin Thanh toán */}
            <div className="space-y-3 rounded-xl border border-slate-100 bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <h3 className="border-b border-slate-100/80 pb-2 text-sm font-bold text-gray-900">
                Thông tin thanh toán
              </h3>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between py-1 text-gray-500">
                  <span>Phương thức:</span>
                  {renderPaymentMethodBadge(order.selectedPaymentMethod)}
                </div>

                {order.activePayment?.statementCounterparty && (
                  <div className="space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-[11px]">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>Ngân hàng thanh toán:</span>
                      <span className="font-bold text-slate-800">
                        {order.activePayment.statementCounterparty.counterAccountBankName ??
                          'Ngân hàng'}
                      </span>
                    </div>
                    {order.activePayment.statementCounterparty.bankReferenceCode && (
                      <div className="flex items-center justify-between text-slate-500">
                        <span>Mã giao dịch / Bút toán:</span>
                        <span className="font-mono font-semibold text-slate-700">
                          {order.activePayment.statementCounterparty.bankReferenceCode}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-between text-gray-500">
                  <span>Tiền hàng:</span>
                  <span>{formatVnd(order.merchandiseSubtotalMinor)}</span>
                </div>

                <div className="flex justify-between text-gray-500">
                  <span>Phí vận chuyển:</span>
                  <span>{formatVnd(order.shippingTotalMinor)}</span>
                </div>

                {order.totalDiscountMinor > 0 && (
                  <div className="flex justify-between font-medium text-emerald-600">
                    <span>Tổng giảm giá voucher:</span>
                    <span>-{formatVnd(order.totalDiscountMinor)}</span>
                  </div>
                )}

                <div className="flex justify-between border-t border-slate-100/80 pt-2 text-sm font-bold text-gray-900">
                  <span>Tổng thanh toán:</span>
                  <span className="text-[#1E4D2B]">{formatVnd(order.grandTotalMinor)}</span>
                </div>
              </div>

              {/* Nút Xem Chi tiết giao dịch & Biên lai */}
              <button
                type="button"
                data-testid="open-statement-modal-btn"
                onClick={() => {
                  setIsStatementModalOpen(true);
                }}
                className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Xem chi tiết giao dịch & biên lai
              </button>
            </div>

            {/* Thẻ Địa chỉ nhận nông sản */}
            <div className="space-y-3 rounded-xl border border-slate-100 bg-white p-5 text-xs shadow-[0_1px_3px_rgba(0,0,0,0.03)]">
              <h3 className="flex items-center gap-1.5 border-b border-slate-100/80 pb-2 text-sm font-bold text-gray-900">
                <MapPin className="h-4 w-4 text-[#1E4D2B]" />
                Địa chỉ nhận hàng
              </h3>

              <div className="space-y-1.5 text-gray-600">
                <div className="flex items-center gap-2 font-semibold text-gray-900">
                  <User className="h-3.5 w-3.5 text-gray-400" />
                  <span>{order.deliveryAddressSnapshot.recipientName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-gray-400" />
                  <span>{order.deliveryAddressSnapshot.recipientPhone}</span>
                </div>
                <p className="pt-1 leading-relaxed text-gray-700">
                  {order.deliveryAddressSnapshot.fullAddressText}
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Modal quét mã VietQR nếu đơn đang chờ thanh toán */}
      {order.activePayment && (
        <VietQrPaymentModal
          isOpen={isQrModalOpen}
          onClose={() => {
            setIsQrModalOpen(false);
          }}
          orderCode={order.orderCode}
          activePayment={order.activePayment}
          onPaymentSuccess={() => {
            void refetch();
          }}
        />
      )}

      {/* Modal xem sao kê sổ cái đối soát tranh chấp */}
      <OrderLedgerStatementModal
        isOpen={isStatementModalOpen}
        onClose={() => {
          setIsStatementModalOpen(false);
        }}
        orderCode={order.orderCode}
      />

      <StorefrontFooter />
    </div>
  );
}
