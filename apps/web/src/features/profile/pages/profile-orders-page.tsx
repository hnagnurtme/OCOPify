import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Package, Search, Star, Store, X } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { useChatDockStore } from '@/features/chat';
import { CancelOrderModal, RefundRequestModal, useConfirmDelivery } from '@/features/checkout';
import { formatVnd } from '@/features/home';
import type { ProductReviewMediaItem } from '@/features/products';
import { USER_ORDERS_QUERY_KEY, useUserOrders } from '@/features/profile/api';
import { ProductReviewModal } from '@/features/profile/components';
import type { PaginationMeta, UserOrderItem } from '@/features/profile/types';
import { cn } from '@/lib/utils';
import { Button, Pagination, useToast } from '@/shared/ui';

type OrderTab =
  | 'ALL'
  | 'PENDING_PAYMENT'
  | 'SHIPPING'
  | 'DELIVERING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'RETURN_REFUND';

export function ProfileOrdersPage() {
  const { t } = useTranslation('profile');
  const { showToast } = useToast();
  const { openChatWithVendor } = useChatDockStore();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirmDeliveryMutation = useConfirmDelivery();

  const [searchParams, setSearchParams] = useSearchParams();
  const validTabs: OrderTab[] = [
    'ALL',
    'PENDING_PAYMENT',
    'SHIPPING',
    'DELIVERING',
    'COMPLETED',
    'CANCELLED',
    'RETURN_REFUND',
  ];
  const tabParam = searchParams.get('tab') as OrderTab | null;
  const activeTab: OrderTab = tabParam && validTabs.includes(tabParam) ? tabParam : 'ALL';

  const pageParam = parseInt(searchParams.get('page') ?? '1', 10);
  const currentPage = isNaN(pageParam) || pageParam < 1 ? 1 : pageParam;

  const handleTabChange = (tab: OrderTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (tab === 'ALL') {
          next.delete('tab');
        } else {
          next.set('tab', tab);
        }
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  const handlePageChange = (newPage: number) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (newPage === 1) {
          next.delete('page');
        } else {
          next.set('page', String(newPage));
        }
        return next;
      },
      { replace: true },
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrderToConfirm, setSelectedOrderToConfirm] = useState<UserOrderItem | null>(null);
  const [selectedOrderToRefund, setSelectedOrderToRefund] = useState<UserOrderItem | null>(null);
  const [selectedProductToReview, setSelectedProductToReview] = useState<{
    productId: string;
    productName: string;
    thumbnailUrl?: string | null | undefined;
    orderCode: string;
    initialRating?: number | undefined;
    initialContent?: string | undefined;
    initialMedia?: ProductReviewMediaItem[] | undefined;
    isEditMode?: boolean | undefined;
  } | null>(null);
  const [locallyReviewedProductIds, setLocallyReviewedProductIds] = useState<Set<string>>(
    new Set(),
  );
  const [orderToCancel, setOrderToCancel] = useState<{
    orderCode: string;
    isConfirmedOrPacking: boolean;
  } | null>(null);

  const { data, isLoading } = useUserOrders(activeTab, searchQuery, currentPage, 10);
  const orders: UserOrderItem[] = (Array.isArray(data) ? data : data?.items) ?? [];
  const meta: PaginationMeta | undefined = Array.isArray(data) ? undefined : data?.meta;

  const tabs: { key: OrderTab; label: string }[] = [
    { key: 'ALL', label: t('orders.tabs.all') || 'Tất cả' },
    { key: 'PENDING_PAYMENT', label: t('orders.tabs.pendingPayment') || 'Chờ thanh toán' },
    { key: 'SHIPPING', label: t('orders.tabs.shipping') || 'Vận chuyển' },
    { key: 'DELIVERING', label: t('orders.tabs.delivering') || 'Đang giao' },
    { key: 'COMPLETED', label: t('orders.tabs.completed') || 'Hoàn thành' },
    { key: 'CANCELLED', label: t('orders.tabs.cancelled') || 'Đã hủy' },
    { key: 'RETURN_REFUND', label: t('orders.tabs.returnRefund') || 'Trả hàng / Hoàn tiền' },
  ];

  const handleSearchSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    setSearchQuery(searchInput.trim());
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  const handleConfirmReceived = () => {
    if (!selectedOrderToConfirm) return;
    if (selectedOrderToConfirm.subOrderId) {
      confirmDeliveryMutation.mutate(selectedOrderToConfirm.subOrderId, {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: `Xác nhận đã nhận hàng thành công! Giao dịch hoàn tất.`,
          });
          void queryClient.invalidateQueries({ queryKey: USER_ORDERS_QUERY_KEY });
          void queryClient.invalidateQueries({ queryKey: ['my-orders'] });
          setSelectedOrderToConfirm(null);
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Không thể xác nhận nhận hàng lúc này.',
          });
        },
      });
    } else {
      const targetCode = selectedOrderToConfirm.orderCode;
      setSelectedOrderToConfirm(null);
      void navigate(`/orders/${targetCode}`);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Thanh Tabs trạng thái */}
      <div className="scrollbar-none border-border/60 flex overflow-x-auto border-b bg-white">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              handleTabChange(tab.key);
            }}
            className={cn(
              'min-w-[100px] flex-1 whitespace-nowrap border-b-2 py-3 text-center text-sm transition-colors',
              activeTab === tab.key
                ? 'border-primary text-primary font-semibold'
                : 'text-muted-foreground hover:text-foreground border-transparent font-normal',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 2. Thanh tìm kiếm hài hoà phía trên */}
      <form onSubmit={handleSearchSubmit}>
        <div className="relative">
          <Search className="text-muted-foreground pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
            }}
            placeholder={
              t('orders.searchPlaceholder') ||
              'Tìm kiếm theo Tên Shop, ID đơn hàng hoặc Tên Sản phẩm'
            }
            className="border-border/80 bg-muted/30 text-foreground placeholder:text-muted-foreground focus:border-primary focus:ring-primary/10 w-full rounded-lg border py-2.5 pl-10 pr-4 text-sm outline-none transition-all focus:bg-white focus:ring-2"
          />
        </div>
      </form>

      {/* 3. Danh sách Đơn hàng: Từng đơn hàng là 1 block card riêng biệt, KHÔNG có viền đen xung quanh */}
      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="border-primary h-8 w-8 animate-spin rounded-full border-2 border-t-transparent" />
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-xl bg-white py-16 text-center shadow-[0_2px_8px_rgba(0,0,0,0.03)]">
          <Package className="text-muted-foreground/40 mx-auto mb-3 h-10 w-10" />
          <p className="text-foreground-secondary text-sm font-medium">
            {t('orders.noOrders') || 'Chưa có đơn hàng nào trong mục này.'}
          </p>
          <p className="text-muted-foreground mt-1 text-xs">
            Sản phẩm OCOP đã mua sẽ được cập nhật lộ trình chi tiết tại đây.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className="rounded-xl bg-white p-5 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all hover:shadow-[0_4px_16px_rgba(0,0,0,0.06)]"
            >
              {/* Header block đơn: Tên gian hàng + Nút xem shop + Trạng thái vận chuyển */}
              <div className="border-border/40 flex flex-wrap items-center justify-between gap-3 border-b pb-3.5">
                <div className="flex items-center gap-2">
                  <Store className="text-foreground-secondary h-4 w-4 shrink-0" />
                  <span className="text-foreground text-sm font-semibold">{order.vendorName}</span>
                  <Link
                    to={`/vendors/${order.vendorSlug}`}
                    className="bg-primary hover:bg-primary-hover inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium text-white transition-colors"
                  >
                    <Store className="h-3 w-3" />
                    <span>{t('orders.viewShop') || 'Xem Shop'}</span>
                  </Link>
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-muted-foreground font-normal uppercase">
                    {order.shippingCarrier || 'OCOPIFY BƯU CHÍNH'}
                  </span>
                  <span className="text-border">|</span>
                  <span
                    className={cn(
                      'font-semibold uppercase tracking-wide',
                      order.status === 'RETURN_REFUND' ? 'text-warning' : 'text-primary',
                    )}
                  >
                    {order.statusLabel}
                  </span>
                </div>
              </div>

              {/* Danh sách mặt hàng trong đơn */}
              <div className="divide-border/20 divide-y">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start gap-4 py-3.5 first:pt-3.5 last:pb-3.5"
                  >
                    <div className="border-border/40 bg-muted/20 relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border">
                      {item.thumbnailUrl ? (
                        <img
                          src={item.thumbnailUrl}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="text-muted-foreground/40 flex h-full w-full items-center justify-center">
                          <Package className="h-6 w-6" />
                        </div>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between self-stretch pr-4">
                      <div>
                        <Link
                          to={`/orders/${order.orderCode}`}
                          className="text-foreground hover:text-primary line-clamp-2 text-sm font-medium transition-colors"
                        >
                          {item.name}
                        </Link>
                        {item.variantName && (
                          <p className="text-muted-foreground mt-1 text-xs">
                            Phân loại hàng: {item.variantName}
                          </p>
                        )}
                        <p className="text-muted-foreground mt-1 text-xs">x{item.quantity}</p>

                        {order.status === 'COMPLETED' &&
                          (() => {
                            const isReviewed = item.hasReviewed
                              ? true
                              : locallyReviewedProductIds.has(item.id);
                            return (
                              <button
                                type="button"
                                data-testid={`review-product-btn-${item.id}`}
                                onClick={() => {
                                  setSelectedProductToReview({
                                    productId: item.id,
                                    productName: item.name,
                                    thumbnailUrl: item.thumbnailUrl,
                                    orderCode: order.orderCode,
                                    initialRating: item.userRating,
                                    initialContent: item.userReviewContent,
                                    initialMedia: item.userReviewMedia,
                                    isEditMode: isReviewed,
                                  });
                                }}
                                className={cn(
                                  'rounded-surface text-caption mt-2 inline-flex items-center gap-1 border px-2.5 py-1 font-semibold transition-colors',
                                  isReviewed
                                    ? 'border-primary-light bg-primary-subtle text-primary hover:bg-primary-light/50'
                                    : 'border-warning-border bg-warning-light text-warning hover:bg-warning-light/70',
                                )}
                              >
                                <Star className="fill-ocop-star text-ocop-star size-3" />
                                <span>
                                  {isReviewed
                                    ? item.userRating
                                      ? `Sửa đánh giá (${String(item.userRating)}★)`
                                      : 'Sửa đánh giá'
                                    : 'Đánh giá sản phẩm'}
                                </span>
                              </button>
                            );
                          })()}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span className="text-foreground text-sm font-semibold">
                        {formatVnd(item.priceMinor)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Footer block đơn: Mã đơn hàng, Thành tiền & Nút thao tác */}
              <div className="border-border/40 border-t pt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-muted-foreground text-xs">
                    Mã đơn hàng:{' '}
                    <span className="text-foreground-secondary font-medium">
                      #{order.orderCode}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-right">
                    <span className="text-muted-foreground text-sm">
                      {t('orders.totalAmount') || 'Thành tiền:'}
                    </span>
                    <span className="text-primary text-xl font-bold">
                      {formatVnd(order.totalPayableMinor)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      openChatWithVendor({
                        vendor: {
                          id: order.vendorId,
                          slug: order.vendorSlug,
                          name: order.vendorName,
                        },
                        orderCode: order.orderCode,
                      });
                      void navigate(
                        `/chat?vendor=${order.vendorSlug}&orderCode=${order.orderCode}`,
                      );
                    }}
                    className="border-border text-foreground-secondary hover:bg-muted/30 hover:text-foreground rounded-lg border bg-white px-4 py-2 text-xs font-medium transition-colors sm:text-sm"
                  >
                    {t('orders.contactSeller') || 'Liên hệ Người bán'}
                  </button>

                  {/* Nút Hủy đơn hàng hoặc Yêu cầu hủy đơn */}
                  {order.status === 'PENDING_PAYMENT' ||
                  (order.status === 'PROCESSING' &&
                    order.statusLabel === 'CHỜ CỬA HÀNG XÁC NHẬN') ? (
                    <button
                      type="button"
                      data-testid={`cancel-order-btn-${order.orderCode}`}
                      onClick={() => {
                        setOrderToCancel({
                          orderCode: order.orderCode,
                          isConfirmedOrPacking: false,
                        });
                      }}
                      className="rounded-surface border-border bg-card text-foreground-secondary hover:text-destructive hover:border-destructive-border hover:bg-destructive-light/40 border px-4 py-2 text-xs font-medium transition-colors sm:text-sm"
                    >
                      Hủy đơn hàng
                    </button>
                  ) : order.status === 'PROCESSING' &&
                    order.statusLabel === 'ĐANG CHUẨN BỊ HÀNG' ? (
                    <button
                      type="button"
                      data-testid={`request-cancel-order-btn-${order.orderCode}`}
                      onClick={() => {
                        setOrderToCancel({
                          orderCode: order.orderCode,
                          isConfirmedOrPacking: true,
                        });
                      }}
                      className="rounded-surface border-border bg-card text-foreground-secondary hover:text-warning hover:border-warning-border hover:bg-warning-light/40 border px-4 py-2 text-xs font-medium transition-colors sm:text-sm"
                    >
                      Yêu cầu hủy
                    </button>
                  ) : null}

                  {order.status === 'PENDING_PAYMENT' ? (
                    <Link
                      to={`/orders/${order.orderCode}`}
                      className="bg-primary hover:bg-primary-hover rounded-surface text-primary-foreground px-5 py-2 text-xs font-medium transition-colors sm:text-sm"
                    >
                      Thanh toán ngay
                    </Link>
                  ) : order.status === 'DELIVERED' ? (
                    <>
                      <button
                        type="button"
                        data-testid={`request-refund-btn-${order.orderCode}`}
                        onClick={() => {
                          setSelectedOrderToRefund(order);
                        }}
                        className="rounded-surface border-border bg-card text-foreground-secondary hover:text-destructive hover:border-destructive-border hover:bg-destructive-light/40 border px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm"
                      >
                        Trả hàng/Hoàn tiền
                      </button>
                      <Link
                        to={`/orders/${order.orderCode}`}
                        className="border-border text-foreground-secondary hover:bg-muted/50 hover:text-foreground rounded-surface bg-card border px-4 py-2 text-xs font-medium transition-colors sm:text-sm"
                      >
                        Xem chi tiết
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrderToConfirm(order);
                        }}
                        className="bg-primary hover:bg-primary-hover rounded-surface text-primary-foreground px-5 py-2 text-xs font-medium transition-colors sm:text-sm"
                      >
                        {t('orders.receivedOrder') || 'Đã Nhận Được Hàng'}
                      </button>
                    </>
                  ) : (
                    <Link
                      to={`/orders/${order.orderCode}`}
                      className="bg-primary hover:bg-primary-hover rounded-surface text-primary-foreground px-5 py-2 text-xs font-medium transition-colors sm:text-sm"
                    >
                      Xem chi tiết
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Phân trang danh sách đơn mua (10 đơn/trang) */}
      {meta && meta.totalPages > 1 && (
        <div className="border-border mt-8 border-t pt-4">
          <Pagination
            page={meta.page}
            totalPages={meta.totalPages}
            summary={`${String((meta.page - 1) * meta.limit + 1)}–${String(Math.min(meta.page * meta.limit, meta.total))} trên tổng số ${String(meta.total)} đơn hàng`}
            previousLabel="Trang trước"
            nextLabel="Trang sau"
            onPageChange={handlePageChange}
          />
        </div>
      )}

      {/* Modal xác nhận đã nhận hàng (Chuẩn Shopee Escrow) */}
      {selectedOrderToConfirm &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="confirm-received-modal-overlay"
            className="bg-overlay backdrop-blur-xs animate-in fade-in fixed inset-0 z-[100] flex items-center justify-center p-4 duration-200"
          >
            <div className="rounded-overlay border-border bg-card relative z-10 w-full max-w-md border p-6 shadow-2xl">
              <div className="border-border flex items-center justify-between border-b pb-3.5">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="text-primary size-5" />
                  <h3 className="text-body text-foreground font-bold">Xác nhận đã nhận hàng</h3>
                </div>
                <button
                  type="button"
                  aria-label="Đóng xác nhận"
                  onClick={() => {
                    setSelectedOrderToConfirm(null);
                  }}
                  className="rounded-surface text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer p-1 transition-colors"
                >
                  <X className="size-5" />
                </button>
              </div>

              <div className="text-label text-foreground-secondary my-5 space-y-2 leading-relaxed">
                <p>
                  Bạn xác nhận đã nhận được đầy đủ hàng từ{' '}
                  <strong className="text-foreground font-bold">
                    {selectedOrderToConfirm.vendorName}
                  </strong>{' '}
                  và hài lòng với sản phẩm?
                </p>
              </div>

              <div className="border-border flex items-center justify-end gap-3 border-t pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSelectedOrderToConfirm(null);
                  }}
                  disabled={confirmDeliveryMutation.isPending}
                >
                  Hủy bỏ
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  data-testid="submit-confirm-received-btn"
                  onClick={handleConfirmReceived}
                  disabled={confirmDeliveryMutation.isPending}
                  isLoading={confirmDeliveryMutation.isPending}
                >
                  Xác nhận
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Modal Hủy đơn hàng hoặc Gửi yêu cầu hủy */}
      <CancelOrderModal
        isOpen={Boolean(orderToCancel)}
        onClose={() => {
          setOrderToCancel(null);
        }}
        orderCode={orderToCancel?.orderCode ?? ''}
        isConfirmedOrPacking={orderToCancel?.isConfirmedOrPacking}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: USER_ORDERS_QUERY_KEY });
        }}
      />

      {/* Modal Yêu cầu Trả hàng / Hoàn tiền */}
      {selectedOrderToRefund && (
        <RefundRequestModal
          isOpen={Boolean(selectedOrderToRefund)}
          onClose={() => {
            setSelectedOrderToRefund(null);
          }}
          subOrderId={selectedOrderToRefund.subOrderId ?? selectedOrderToRefund.id}
          subOrderCode={selectedOrderToRefund.orderCode}
          vendorName={selectedOrderToRefund.vendorName}
          payableMinor={selectedOrderToRefund.totalPayableMinor}
          onSuccess={() => {
            void queryClient.invalidateQueries({ queryKey: USER_ORDERS_QUERY_KEY });
          }}
        />
      )}

      {/* Modal Đánh giá sản phẩm OCOP */}
      {selectedProductToReview && (
        <ProductReviewModal
          isOpen={Boolean(selectedProductToReview)}
          onClose={() => {
            setSelectedProductToReview(null);
          }}
          productId={selectedProductToReview.productId}
          productName={selectedProductToReview.productName}
          thumbnailUrl={selectedProductToReview.thumbnailUrl}
          orderCode={selectedProductToReview.orderCode}
          initialRating={selectedProductToReview.initialRating}
          initialContent={selectedProductToReview.initialContent}
          initialMedia={selectedProductToReview.initialMedia}
          isEditMode={selectedProductToReview.isEditMode}
          onSuccess={() => {
            setLocallyReviewedProductIds((prev) =>
              new Set(prev).add(selectedProductToReview.productId),
            );
            void queryClient.invalidateQueries({ queryKey: USER_ORDERS_QUERY_KEY });
          }}
        />
      )}
    </div>
  );
}
