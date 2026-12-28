import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, CheckCircle2, CircleDot, Package, Star, Store } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { ORDER_DETAIL_QUERY_KEY } from '@/features/checkout/api/use-order-detail';
import { ConfirmEscrowModal } from '@/features/checkout/components/confirm-escrow-modal';
import { RefundRequestModal } from '@/features/checkout/components/refund-request-modal';
import { packagePaymentLabel } from '@/features/checkout/order-status';
import type { SubOrderPackage } from '@/features/checkout/types';
import { formatVnd } from '@/features/home';
import type { ProductReviewMediaItem } from '@/features/products';
import { ProductReviewModal, USER_ORDERS_QUERY_KEY } from '@/features/profile';
import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui';

export interface SubOrderPackageCardProps {
  packageData: SubOrderPackage;
  totalPackages: number;
  orderCode?: string;
  orderStatus?: string;
  paymentMethod?: string;
}

const TIMELINE_STEPS = [
  { key: 'PENDING_PAYMENT', label: 'Đã đặt hàng & thanh toán' },
  { key: 'AWAITING_CONFIRMATION', label: 'Chờ cửa hàng xác nhận' },
  { key: 'CONFIRMED', label: 'Bưu tá lấy hàng từ cửa hàng' },
  { key: 'SHIPPING', label: 'Đang vận chuyển' },
  { key: 'DELIVERED', label: 'Giao hàng thành công' },
  { key: 'COMPLETED', label: 'Giao dịch hoàn tất' },
] as const;

export function SubOrderPackageCard({
  packageData,
  totalPackages,
  orderCode,
  orderStatus,
  paymentMethod,
}: SubOrderPackageCardProps) {
  const queryClient = useQueryClient();
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [selectedProductToReview, setSelectedProductToReview] = useState<{
    productId: string;
    productName: string;
    thumbnailUrl?: string | null | undefined;
    orderCode: string;
    variantId?: string | null | undefined;
    initialRating?: number | undefined;
    initialContent?: string | undefined;
    initialMedia?: ProductReviewMediaItem[] | undefined;
    isEditMode?: boolean | undefined;
  } | null>(null);
  const [reviewedProductIds, setReviewedProductIds] = useState<Set<string>>(new Set());

  const currentStepIndex = (() => {
    switch (packageData.status) {
      case 'PENDING_PAYMENT':
        return 0;
      case 'AWAITING_CONFIRMATION':
        return 1;
      case 'CONFIRMED':
      case 'PACKING':
        return 2;
      case 'SHIPPING':
        return 3;
      case 'DELIVERED':
      case 'DISPUTED':
      case 'RETURNED':
        return 4;
      case 'COMPLETED':
        return 5;
      default:
        return 1;
    }
  })();

  const isRefunded = packageData.status === 'RETURNED' || packageData.escrowStatus === 'REFUNDED';

  const isDisputedOrFrozen =
    packageData.status === 'DISPUTED' || packageData.escrowStatus === 'FROZEN';

  const canReleaseEscrow =
    packageData.status === 'DELIVERED' &&
    packageData.escrowStatus !== 'RELEASED' &&
    !isDisputedOrFrozen &&
    !isRefunded;

  // The API computes the 72-hour window (DR-0057 B1); null means the request is closed.
  const canRequestRefund = packageData.refundRequestDeadlineAt !== null;

  const isEscrowReleased = packageData.escrowStatus === 'RELEASED';

  return (
    <div
      data-testid={`sub-order-package-${packageData.subOrderCode}`}
      className="rounded-overlay border-border bg-card shadow-xs space-y-4 overflow-hidden border"
    >
      {/* 1. Header HTX và Kiện số */}
      <div className="border-border bg-muted/30 flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <span className="rounded-control bg-primary text-caption text-primary-foreground px-2.5 py-1 font-bold">
            Kiện {packageData.packageIndex}/{totalPackages}
          </span>
          <Store className="text-muted-foreground size-4" />
          <Link
            to={`/vendors/${packageData.vendorSlug}`}
            className="text-label text-foreground hover:text-primary font-bold transition-colors"
          >
            {packageData.vendorName}
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-caption text-muted-foreground font-mono">
            #{packageData.subOrderCode}
          </span>
          <span className="rounded-pill border-primary-light bg-primary-subtle text-caption text-primary border px-2.5 py-0.5 font-semibold">
            {packagePaymentLabel(packageData, paymentMethod)}
          </span>
        </div>
      </div>

      {/* 2. Danh sách sản phẩm trong kiện */}
      <div className="divide-border divide-y px-5">
        {packageData.items.map((item) => {
          const productDetailUrl = item.productSlugSnapshot
            ? `/products/${item.productSlugSnapshot}`
            : `/products/${item.productId}`;

          return (
            <div key={item.id} className="flex items-center gap-4 py-3.5">
              <Link
                to={productDetailUrl}
                data-testid={`product-thumb-link-${item.productId}`}
                className="rounded-surface border-border bg-card size-16 shrink-0 overflow-hidden border transition-opacity hover:opacity-85"
              >
                {item.thumbnailUrlSnapshot ? (
                  <img
                    src={item.thumbnailUrlSnapshot}
                    alt={item.productNameSnapshot}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="text-muted-foreground flex size-full items-center justify-center">
                    <Package className="size-6" />
                  </div>
                )}
              </Link>

              <div className="min-w-0 flex-1">
                <Link
                  to={productDetailUrl}
                  data-testid={`product-name-link-${item.productId}`}
                  className="text-label text-foreground hover:text-primary line-clamp-1 block font-semibold transition-colors"
                >
                  {item.productNameSnapshot}
                </Link>
                <p className="text-caption text-muted-foreground mt-0.5">
                  {item.variantNameSnapshot} • {item.unitLabelSnapshot}
                </p>
                {item.ocopStarRatingSnapshot && (
                  <div className="rounded-control border-warning-border bg-warning-light text-caption text-warning mt-1 flex w-fit items-center gap-1 border px-2 py-0.5 font-bold">
                    <Star className="fill-ocop-star text-ocop-star size-3" />
                    <span>OCOP {item.ocopStarRatingSnapshot} Sao</span>
                  </div>
                )}
              </div>

              <div className="text-right">
                <div className="text-label text-foreground font-bold">
                  {formatVnd(item.lineTotalMinor)}
                </div>
                <div className="text-caption text-muted-foreground">
                  {formatVnd(item.unitPriceMinor)} x {item.quantity}
                </div>
                {(packageData.status === 'COMPLETED' ||
                  isEscrowReleased ||
                  orderStatus === 'COMPLETED') &&
                  (() => {
                    const isReviewed = item.hasReviewed
                      ? true
                      : reviewedProductIds.has(item.productId);
                    return (
                      <button
                        type="button"
                        data-testid={`review-pkg-item-${item.productId}`}
                        onClick={() => {
                          setSelectedProductToReview({
                            productId: item.productId,
                            productName: item.productNameSnapshot,
                            thumbnailUrl: item.thumbnailUrlSnapshot,
                            orderCode: orderCode ?? '',
                            variantId: item.variantId,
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
          );
        })}
      </div>

      {/* 3. Lộ trình vận chuyển chuỗi dây chuyền */}
      <div className="border-border bg-muted/20 border-t px-5 py-5">
        <h4 className="text-caption text-muted-foreground mb-4 font-bold uppercase tracking-wider">
          Lộ trình vận chuyển
        </h4>

        <div className="flex min-w-full items-start overflow-x-auto py-2">
          {TIMELINE_STEPS.map((step, idx) => {
            const isCompleted = idx < currentStepIndex;
            const isCurrent = idx === currentStepIndex;
            const isFirst = idx === 0;
            const isLast = idx === TIMELINE_STEPS.length - 1;

            const lineBeforeColor = isFirst
              ? 'invisible'
              : idx <= currentStepIndex
                ? 'bg-primary'
                : 'bg-border';

            const lineAfterColor = isLast
              ? 'invisible'
              : idx < currentStepIndex
                ? 'bg-primary'
                : 'bg-border';

            return (
              <div
                key={step.key}
                className="flex min-w-28 shrink-0 grow basis-0 flex-col items-center gap-2.5"
              >
                {/* Dây chuyền liên kết + Mắt xích trạng thái */}
                <div className="relative flex w-full items-center">
                  {/* Đường ray bên trái */}
                  <div
                    className={cn('h-1 flex-1 transition-colors duration-300', lineBeforeColor)}
                  />

                  {/* Nút tròn mắt xích */}
                  <div
                    data-testid={`timeline-step-${step.key}`}
                    className={cn(
                      'rounded-pill relative z-10 flex size-9 shrink-0 items-center justify-center border-2 transition-all duration-300',
                      isCompleted
                        ? 'border-primary bg-primary text-primary-foreground shadow-2xs'
                        : isCurrent
                          ? 'bg-primary ring-primary/20 scale-105 border-[#1E4D2B] text-white shadow-md ring-4'
                          : 'border-border-strong bg-card text-muted-foreground',
                    )}
                  >
                    {isCompleted ? (
                      <Check className="size-4.5 stroke-[2.5]" />
                    ) : isCurrent ? (
                      <CircleDot className="size-5 animate-pulse text-white" />
                    ) : (
                      <span className="text-caption text-muted-foreground font-bold tabular-nums">
                        {idx + 1}
                      </span>
                    )}
                  </div>

                  {/* Đường ray bên phải */}
                  <div
                    className={cn('h-1 flex-1 transition-colors duration-300', lineAfterColor)}
                  />
                </div>

                {/* Nhãn mô tả bên dưới mắt xích */}
                <div className="px-1 text-center">
                  <span
                    className={cn(
                      'text-caption block leading-tight transition-colors',
                      isCurrent
                        ? 'text-primary font-bold'
                        : isCompleted
                          ? 'text-foreground font-semibold'
                          : 'text-muted-foreground font-medium',
                    )}
                  >
                    {step.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Footer Kiện hàng & Nút Xác nhận nhận hàng */}
      <div className="border-border bg-card flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3.5">
        <div className="text-label text-muted-foreground">
          <span>Tiền kiện hàng: </span>
          <strong className="text-body text-primary font-bold">
            {formatVnd(packageData.payableMinor)}
          </strong>
        </div>

        <div className="flex items-center gap-2">
          {isRefunded ? (
            <span
              data-testid="refund-completed-badge"
              className="rounded-surface border-success-border bg-success-light text-caption text-success inline-flex items-center gap-1.5 border px-3 py-1.5 font-bold"
            >
              <CheckCircle2 className="size-3.5" />
              Đã hoàn tiền thành công
            </span>
          ) : isDisputedOrFrozen ? (
            <span
              data-testid="escrow-frozen-badge"
              className="rounded-surface border-warning-border bg-warning-light text-caption text-warning inline-flex items-center gap-1.5 border px-3 py-1.5 font-bold"
            >
              <AlertTriangle className="text-warning size-3.5" />
              Đang khiếu nại - Tiền hàng đã được tạm giữ an toàn
            </span>
          ) : null}

          {canRequestRefund && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="request-refund-trigger-btn"
              onClick={() => {
                setIsRefundModalOpen(true);
              }}
              className="border-border text-foreground-secondary hover:text-destructive hover:border-destructive-border hover:bg-destructive-light/40"
            >
              Yêu cầu Trả hàng / Hoàn tiền
            </Button>
          )}

          {canReleaseEscrow && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              data-testid="release-escrow-trigger-btn"
              onClick={() => {
                setIsConfirmModalOpen(true);
              }}
            >
              Đã Nhận Hàng
            </Button>
          )}

          {isEscrowReleased && (
            <span
              data-testid="escrow-released-badge"
              className="rounded-surface border-primary-light bg-primary-subtle text-caption text-primary inline-flex items-center gap-1 border px-3 py-1.5 font-semibold"
            >
              <CheckCircle2 className="size-3.5" />
              Đã hoàn tất thanh toán cho cửa hàng
            </span>
          )}
        </div>
      </div>

      {/* Modal xác nhận giải ngân Escrow */}
      <ConfirmEscrowModal
        isOpen={isConfirmModalOpen}
        onClose={() => {
          setIsConfirmModalOpen(false);
        }}
        packageData={packageData}
      />

      {/* Modal yêu cầu trả hàng / hoàn tiền */}
      <RefundRequestModal
        isOpen={isRefundModalOpen}
        onClose={() => {
          setIsRefundModalOpen(false);
        }}
        subOrderId={packageData.id}
        subOrderCode={packageData.subOrderCode}
        vendorName={packageData.vendorName}
        payableMinor={packageData.payableMinor}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ORDER_DETAIL_QUERY_KEY });
          void queryClient.invalidateQueries({ queryKey: USER_ORDERS_QUERY_KEY });
        }}
      />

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
          variantId={selectedProductToReview.variantId}
          initialRating={selectedProductToReview.initialRating}
          initialContent={selectedProductToReview.initialContent}
          initialMedia={selectedProductToReview.initialMedia}
          isEditMode={selectedProductToReview.isEditMode}
          onSuccess={() => {
            setReviewedProductIds((prev) => new Set(prev).add(selectedProductToReview.productId));
          }}
        />
      )}
    </div>
  );
}
