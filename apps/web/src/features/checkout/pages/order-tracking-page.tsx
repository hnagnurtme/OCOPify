import { AlertCircle, ArrowLeft, MapPin, Phone, ShieldCheck, User } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import {
  useOrderDetail,
  useSwitchPaymentMethod,
  useVerifyPayment,
  useVerifyVnpayReturn,
} from '@/features/checkout/api';
import {
  CancelOrderModal,
  CodIcon,
  CountdownTimerBanner,
  MomoIcon,
  SubOrderPackageCard,
  VietQrIcon,
  VietQrPaymentModal,
  VnpayIcon,
  ZaloPayIcon,
} from '@/features/checkout/components';
import { StorefrontFooter, StorefrontHeader, formatVnd } from '@/features/home';
import { useToast } from '@/shared/ui';

function renderPaymentMethodBadge(method: string) {
  if (method === 'COD') {
    return (
      <span className="rounded-surface border-warning-border bg-warning-light text-caption text-warning inline-flex items-center gap-1.5 border px-2.5 py-1 font-bold">
        <CodIcon className="h-4 w-4" />
        <span>Thanh toán COD</span>
      </span>
    );
  }
  if (method === 'VNPAY') {
    return (
      <span className="rounded-surface border-info-border bg-info-light text-caption text-info inline-flex items-center gap-1.5 border px-2.5 py-1 font-bold">
        <VnpayIcon className="h-4 w-4" />
        <span>Cổng VNPay</span>
      </span>
    );
  }
  if (method === 'VIETQR') {
    return (
      <span className="rounded-surface border-primary-light bg-primary-subtle text-caption text-primary inline-flex items-center gap-1.5 border px-2.5 py-1 font-bold">
        <VietQrIcon className="h-4 w-4" />
        <span>VietQR (Napas 24/7)</span>
      </span>
    );
  }
  if (method === 'MOMO') {
    return (
      <span className="rounded-surface border-destructive-border bg-destructive-light text-caption text-destructive inline-flex items-center gap-1.5 border px-2.5 py-1 font-bold">
        <MomoIcon className="h-4 w-4" />
        <span>Ví MoMo</span>
      </span>
    );
  }
  return (
    <span className="rounded-surface border-info-border bg-info-light text-caption text-info inline-flex items-center gap-1.5 border px-2.5 py-1 font-bold">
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
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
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
          <div className="rounded-pill border-primary size-8 animate-spin border-2 border-t-transparent" />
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
          <h2 className="text-heading text-foreground font-bold">Không tìm thấy đơn hàng</h2>
          <p className="text-label text-muted-foreground mt-2">
            {error?.message ?? 'Mã đơn hàng không hợp lệ hoặc bạn không có quyền truy cập.'}
          </p>
          <Link
            to="/profile/orders"
            className="rounded-surface bg-primary text-label text-primary-foreground hover:bg-primary-hover mt-6 inline-flex h-10 items-center justify-center px-5 font-bold"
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

  const canCancelDirect =
    order.status === 'PENDING_PAYMENT' ||
    (order.status === 'PROCESSING' && subOrders.every((s) => s.status === 'AWAITING_CONFIRMATION'));

  const canRequestCancel =
    order.status === 'PROCESSING' &&
    subOrders.some((s) => s.status === 'CONFIRMED' || s.status === 'PACKING') &&
    !subOrders.some((s) => ['SHIPPING', 'DELIVERED', 'COMPLETED'].includes(s.status));

  return (
    <div data-testid="order-tracking-page" className="bg-background flex min-h-screen flex-col">
      <StorefrontHeader />

      <main className="max-w-storefront mx-auto w-full flex-1 space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* 1. Breadcrumb & Back Link */}
        <div className="flex items-center justify-between">
          <Link
            to="/profile/orders"
            className="text-caption text-muted-foreground hover:text-primary inline-flex items-center gap-1.5 font-semibold transition-colors"
          >
            <ArrowLeft className="size-4" />
            Quay lại
          </Link>
          <span className="text-caption text-muted-foreground">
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
        <div className="rounded-overlay border-border bg-card shadow-xs flex flex-wrap items-center justify-between gap-4 border p-6">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-heading text-foreground font-extrabold">
                Chi tiết đơn hàng #{order.orderCode}
              </h1>
              <span
                data-testid="order-status-badge"
                className={`rounded-pill text-caption inline-flex items-center gap-1.5 border px-3 py-1 font-bold ${
                  order.status === 'PAID'
                    ? 'border-primary-light bg-primary-subtle text-primary'
                    : order.status === 'PROCESSING'
                      ? 'border-info-border bg-info-light text-info'
                      : order.status === 'COMPLETED'
                        ? 'border-border bg-muted text-foreground'
                        : order.status === 'PARTIALLY_COMPLETED'
                          ? 'border-info-border bg-info-light text-info'
                          : order.status === 'CANCELLED'
                            ? 'border-destructive-border bg-destructive-light text-destructive'
                            : 'border-warning-border bg-warning-light text-warning'
                }`}
              >
                {(order.status === 'PAID' ||
                  order.status === 'PROCESSING' ||
                  order.status === 'COMPLETED' ||
                  order.status === 'PARTIALLY_COMPLETED') && (
                  <ShieldCheck className="text-primary size-3.5" />
                )}
                {order.status === 'PAID'
                  ? 'ĐÃ THANH TOÁN'
                  : order.status === 'PROCESSING'
                    ? 'CỬA HÀNG ĐANG XỬ LÝ & ĐÓNG GÓI'
                    : order.status === 'COMPLETED'
                      ? 'HOÀN TẤT ĐƠN HÀNG'
                      : order.status === 'PARTIALLY_COMPLETED'
                        ? 'GIAO THÀNH CÔNG MỘT PHẦN'
                        : order.status === 'CANCELLED'
                          ? 'ĐÃ HỦY ĐƠN HÀNG'
                          : 'CHỜ THANH TOÁN (GIỮ KHO 15P)'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isPendingPayment &&
              (order.selectedPaymentMethod === 'ZALOPAY' ? (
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
                    className="rounded-surface text-label shadow-xs inline-flex h-10 items-center justify-center gap-2 bg-gradient-to-r from-[#0068FF] to-[#0052cc] px-5 font-bold text-white transition-all hover:from-[#0052cc] hover:to-[#003d99]"
                  >
                    <ZaloPayIcon className="size-4.5 rounded" />
                    Thanh toán qua ZaloPay ngay
                  </button>
                  <button
                    type="button"
                    data-testid="verify-payment-btn"
                    disabled={verifyPaymentMutation.isPending}
                    onClick={() => {
                      verifyPaymentMutation.mutate(order.orderCode, {
                        onSuccess: () => {
                          showToast({
                            type: 'success',
                            message: 'Đã xác thực giao dịch thành công!',
                          });
                          void refetch();
                        },
                        onError: (err) => {
                          showToast({
                            type: 'error',
                            message: err.message || 'Chưa nhận được xác nhận thanh toán.',
                          });
                        },
                      });
                    }}
                    className="rounded-surface border-border bg-card text-label text-foreground-secondary hover:bg-muted/50 shadow-2xs inline-flex h-10 items-center justify-center gap-2 border px-4 font-semibold transition-colors"
                  >
                    Kiểm tra thanh toán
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
                              message: 'Đã đổi sang phương thức VietQR.',
                            });
                            void refetch();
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
                    className="rounded-surface border-primary-light bg-primary-subtle text-label text-primary hover:bg-primary-light/50 shadow-2xs inline-flex h-10 items-center justify-center gap-2 border px-4 font-bold transition-colors"
                  >
                    <VietQrIcon className="size-4" />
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
                    className="rounded-surface bg-primary text-label text-primary-foreground shadow-xs hover:bg-primary-hover inline-flex h-10 items-center justify-center gap-2 px-5 font-bold transition-colors"
                  >
                    <VietQrIcon className="size-4.5" />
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
                    className="rounded-surface border-info-border bg-info-light text-label text-info hover:bg-info-200/50 shadow-2xs inline-flex h-10 items-center justify-center gap-2 border px-4 font-bold transition-colors"
                  >
                    <VnpayIcon className="size-4" />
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
                    className="rounded-surface border-info-border bg-info-light text-label text-info hover:bg-info-200/50 shadow-2xs inline-flex h-10 items-center justify-center gap-2 border px-4 font-bold transition-colors"
                  >
                    <ZaloPayIcon className="size-4" />
                    Đổi sang ZaloPay
                  </button>
                </>
              ))}

            {/* Nút Hủy đơn hàng hoặc Yêu cầu hủy với viền xám nhạt hài hòa */}
            {(canCancelDirect || canRequestCancel) && (
              <button
                type="button"
                data-testid="tracking-cancel-order-btn"
                onClick={() => {
                  setIsCancelModalOpen(true);
                }}
                className="rounded-surface border-border bg-card text-label text-foreground-secondary hover:text-destructive hover:border-destructive-border hover:bg-destructive-light/40 shadow-2xs inline-flex h-10 items-center justify-center gap-1.5 border px-4 font-semibold transition-colors"
              >
                {canRequestCancel ? 'Yêu cầu hủy đơn' : 'Hủy đơn hàng'}
              </button>
            )}
          </div>
        </div>

        {/* Thông báo lý do hủy hoặc yêu cầu hủy */}
        {order.cancelReason && (
          <div className="rounded-surface border-warning-border bg-warning-light/80 text-label text-warning shadow-xs flex items-start gap-3 border p-4">
            <AlertCircle className="text-warning mt-0.5 size-4 shrink-0" />
            <div>
              <span className="font-bold">Ghi chú hủy / Yêu cầu hủy:</span> {order.cancelReason}
            </div>
          </div>
        )}

        {/* 4. Layout 2 cột: Trái (Kiện HTX) - Phải (Thanh toán & Escrow) */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Cột trái: Lộ trình kiện hàng từng cửa hàng (8 cột desktop) */}
          <div className="space-y-4 lg:col-span-8">
            <h2 className="text-label text-muted-foreground font-bold uppercase tracking-wider">
              Lộ trình của đơn hàng ({subOrders.length} cửa hàng)
            </h2>

            {subOrders.map((pkg) => (
              <SubOrderPackageCard
                key={pkg.id}
                packageData={pkg}
                totalPackages={subOrders.length}
                orderCode={order.orderCode}
                orderStatus={order.status}
              />
            ))}
          </div>

          {/* Cột phải: Thông tin Thanh toán & Địa chỉ (4 cột desktop) */}
          <div className="space-y-4 lg:col-span-4">
            {/* Spacer giúp căn chỉnh ngang hàng hoàn hảo với kiện hàng bên trái trên desktop */}
            <div className="hidden h-[18px] lg:block" aria-hidden="true" />

            {/* Thẻ Thông tin Thanh toán */}
            <div className="rounded-overlay border-border bg-card shadow-xs space-y-3 border p-5">
              <h3 className="border-border text-label text-foreground border-b pb-2 font-bold">
                Thông tin thanh toán
              </h3>

              <div className="text-label space-y-2.5">
                <div className="text-muted-foreground flex items-center justify-between py-1">
                  <span>Phương thức:</span>
                  {renderPaymentMethodBadge(order.selectedPaymentMethod)}
                </div>

                {order.activePayment?.statementCounterparty && (
                  <div className="rounded-surface border-border bg-muted/40 text-caption space-y-1.5 border p-2.5">
                    <div className="text-muted-foreground flex items-center justify-between">
                      <span>Ngân hàng thanh toán:</span>
                      <span className="text-foreground font-bold">
                        {order.activePayment.statementCounterparty.counterAccountBankName ??
                          'Ngân hàng'}
                      </span>
                    </div>
                    {order.activePayment.statementCounterparty.bankReferenceCode && (
                      <div className="text-muted-foreground flex items-center justify-between">
                        <span>Mã giao dịch / Bút toán:</span>
                        <span className="text-foreground font-mono font-semibold">
                          {order.activePayment.statementCounterparty.bankReferenceCode}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="text-muted-foreground flex justify-between">
                  <span>Tiền hàng:</span>
                  <span className="text-foreground">
                    {formatVnd(order.merchandiseSubtotalMinor)}
                  </span>
                </div>

                <div className="text-muted-foreground flex justify-between">
                  <span>Phí vận chuyển:</span>
                  <span className="text-foreground">{formatVnd(order.shippingTotalMinor)}</span>
                </div>

                {order.totalDiscountMinor > 0 && (
                  <div className="text-primary flex justify-between font-medium">
                    <span>Tổng giảm giá voucher:</span>
                    <span>-{formatVnd(order.totalDiscountMinor)}</span>
                  </div>
                )}

                <div className="border-border text-label text-foreground flex justify-between border-t pt-2 font-bold">
                  <span>Tổng thanh toán:</span>
                  <span className="text-body text-primary font-bold">
                    {formatVnd(order.grandTotalMinor)}
                  </span>
                </div>
              </div>
            </div>

            {/* Thẻ Địa chỉ nhận nông sản */}
            <div className="rounded-overlay border-border bg-card text-label shadow-xs space-y-3 border p-5">
              <h3 className="border-border text-label text-foreground flex items-center gap-1.5 border-b pb-2 font-bold">
                <MapPin className="text-primary size-4" />
                Địa chỉ nhận hàng
              </h3>

              <div className="text-foreground-secondary space-y-1.5">
                <div className="text-foreground flex items-center gap-2 font-semibold">
                  <User className="text-muted-foreground size-3.5" />
                  <span>{order.deliveryAddressSnapshot.recipientName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="text-muted-foreground size-3.5" />
                  <span>{order.deliveryAddressSnapshot.recipientPhone}</span>
                </div>
                <p className="text-muted-foreground pt-1 leading-relaxed">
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

      {/* Modal Hủy đơn hàng hoặc Gửi yêu cầu hủy */}
      <CancelOrderModal
        isOpen={isCancelModalOpen}
        onClose={() => {
          setIsCancelModalOpen(false);
        }}
        orderCode={order.orderCode}
        isConfirmedOrPacking={canRequestCancel}
        onSuccess={() => {
          void refetch();
        }}
      />

      <StorefrontFooter />
    </div>
  );
}
