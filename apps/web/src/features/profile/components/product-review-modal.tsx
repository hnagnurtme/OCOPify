import { Package, ShieldCheck, Star, X } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { useCreateProductReview } from '@/features/profile/api/use-create-product-review';
import { Button, useToast } from '@/shared/ui';

export interface ProductReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: string;
  productName: string;
  thumbnailUrl?: string | null | undefined;
  orderCode: string;
  variantId?: string | null | undefined;
  initialRating?: number | undefined;
  initialContent?: string | undefined;
  isEditMode?: boolean | undefined;
  onSuccess?: () => void;
}

const RATING_LABELS: Record<number, string> = {
  1: 'Rất thất vọng',
  2: 'Không hài lòng',
  3: 'Bình thường',
  4: 'Hài lòng',
  5: 'Tuyệt vời',
};

export const ProductReviewModal: React.FC<ProductReviewModalProps> = ({
  isOpen,
  onClose,
  productId,
  productName,
  thumbnailUrl,
  orderCode,
  variantId,
  initialRating,
  initialContent,
  isEditMode = false,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const createReviewMutation = useCreateProductReview();

  const [rating, setRating] = useState<number>(initialRating ?? 5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [content, setContent] = useState<string>(initialContent ?? '');

  useEffect(() => {
    if (isOpen) {
      setRating(initialRating ?? 5);
      setContent(initialContent ?? '');
      setHoverRating(null);
    }
  }, [isOpen, initialRating, initialContent]);

  if (!isOpen) return null;

  const currentDisplayRating = hoverRating ?? rating;

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();

    if (content.trim().length < 5) {
      showToast({
        type: 'error',
        message: 'Nội dung nhận xét phải có ít nhất 5 ký tự.',
      });
      return;
    }

    const payload = {
      productId,
      orderCode,
      rating,
      content: content.trim(),
      ...(variantId ? { variantId } : {}),
    };

    createReviewMutation.mutate(payload, {
      onSuccess: () => {
        showToast({
          type: 'success',
          message: isEditMode
            ? 'Đã cập nhật đánh giá sản phẩm thành công!'
            : 'Cảm ơn bạn đã đánh giá sản phẩm OCOP chính hãng!',
        });
        onSuccess?.();
        onClose();
      },
      onError: (err) => {
        showToast({
          type: 'error',
          message: err.message || 'Không thể gửi đánh giá vào lúc này.',
        });
      },
    });
  };

  const modalContent = (
    <div
      data-testid="product-review-modal-overlay"
      className="bg-overlay backdrop-blur-xs animate-in fade-in fixed inset-0 z-50 flex items-center justify-center p-4 duration-200"
    >
      <div className="rounded-overlay border-border bg-card relative z-10 w-full max-w-lg border p-6 shadow-2xl">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b pb-3.5">
          <div className="flex items-center gap-2">
            <div className="rounded-surface bg-warning-light text-ocop-star flex size-8 items-center justify-center">
              <Star className="size-4.5 fill-ocop-star" />
            </div>
            <h3 className="text-body text-foreground font-bold">
              {isEditMode ? 'Chỉnh sửa đánh giá sản phẩm' : 'Đánh giá sản phẩm OCOP'}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Đóng popup đánh giá"
            onClick={onClose}
            className="rounded-surface text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer p-1 transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Product summary card */}
        <div className="rounded-surface border-border bg-muted/40 mt-4 flex items-center gap-3.5 border p-3">
          <div className="rounded-surface border-border bg-card size-14 shrink-0 overflow-hidden border">
            {thumbnailUrl ? (
              <img src={thumbnailUrl} alt={productName} className="size-full object-cover" />
            ) : (
              <div className="text-muted-foreground flex size-full items-center justify-center">
                <Package className="size-6" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-label text-foreground line-clamp-1 font-bold">{productName}</h4>
            <div className="text-caption text-primary mt-1 flex items-center gap-1.5">
              <ShieldCheck className="size-3.5" />
              <span>Đơn hàng #{orderCode} • Đã mua hàng chính hãng</span>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Interactive Star rating */}
          <div className="flex flex-col items-center justify-center py-2">
            <span className="text-label text-foreground-secondary font-semibold">
              Chất lượng sản phẩm:
            </span>
            <div className="my-2.5 flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((starValue) => {
                const isFilled = starValue <= currentDisplayRating;
                return (
                  <button
                    key={starValue}
                    type="button"
                    data-testid={`star-rating-btn-${String(starValue)}`}
                    onClick={() => {
                      setRating(starValue);
                    }}
                    onMouseEnter={() => {
                      setHoverRating(starValue);
                    }}
                    onMouseLeave={() => {
                      setHoverRating(null);
                    }}
                    className="cursor-pointer p-1 transition-transform hover:scale-125 focus:outline-none"
                  >
                    <Star
                      className={`size-7 transition-colors ${
                        isFilled ? 'fill-ocop-star text-ocop-star' : 'fill-muted text-border-strong'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <span className="text-label text-warning font-bold">
              {RATING_LABELS[currentDisplayRating]}
            </span>
          </div>

          {/* Textarea review */}
          <div>
            <div className="text-label text-foreground-secondary flex items-center justify-between">
              <label htmlFor="review-content-textarea" className="font-semibold">
                Nội dung nhận xét *
              </label>
              <span className="text-caption text-muted-foreground">
                {content.length}/1000 ký tự
              </span>
            </div>
            <textarea
              id="review-content-textarea"
              required
              rows={4}
              value={content}
              onChange={(e) => {
                setContent(e.target.value);
              }}
              placeholder="Hãy chia sẻ cảm nhận về hương vị, chất lượng nông sản OCOP, quy cách đóng gói và độ tươi ngon..."
              className="rounded-surface border-input bg-card text-label text-foreground placeholder:text-muted-foreground focus:border-input-focus focus:ring-ring mt-1.5 w-full border p-3 outline-none focus:ring-1"
            />
          </div>

          {/* Action buttons */}
          <div className="border-border flex items-center justify-end gap-3 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={createReviewMutation.isPending}
            >
              Hủy bỏ
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              data-testid="submit-product-review-btn"
              disabled={createReviewMutation.isPending}
              isLoading={createReviewMutation.isPending}
            >
              {isEditMode ? 'Cập nhật Đánh giá' : 'Hoàn tất Đánh giá'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
};
