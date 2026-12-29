import { CheckCircle2, MessageSquare, Play, Star, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useProductReviews } from '@/features/products/api/use-product-reviews';
import { ImageLightboxModal } from '@/features/products/components/gallery/image-lightbox-modal';
import type {
  ProductDetailItem,
  ProductReviewItem,
  ProductReviewMediaItem,
} from '@/features/products/types';
import { cn } from '@/lib/utils';

export interface TabProductReviewsProps {
  product: ProductDetailItem;
}

export function TabProductReviews({ product }: TabProductReviewsProps) {
  const { t } = useTranslation('product');

  const [selectedRating, setSelectedRating] = useState<number | undefined>(undefined);
  const [selectedHasMedia, setSelectedHasMedia] = useState<boolean | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [previewMedia, setPreviewMedia] = useState<ProductReviewMediaItem | null>(null);

  const { data: reviewsResponse, isLoading } = useProductReviews(product.slug, {
    rating: selectedRating,
    hasMedia: selectedHasMedia,
    page,
    limit: 10,
  });

  const defaultSummary = {
    averageRating: product.ratingAverage ? Number(product.ratingAverage) : 0,
    totalReviews: product.ratingCount,
    breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    mediaCount: 0,
  };

  const rawData: unknown = reviewsResponse?.data;
  let reviews: ProductReviewItem[] = [];
  if (Array.isArray(rawData)) {
    reviews = rawData as ProductReviewItem[];
  } else if (
    rawData &&
    typeof rawData === 'object' &&
    'data' in rawData &&
    Array.isArray((rawData as Record<string, unknown>)['data'])
  ) {
    reviews = (rawData as { data: ProductReviewItem[] }).data;
  }

  let summary = reviewsResponse?.summary;
  if (!summary && rawData && typeof rawData === 'object' && 'summary' in rawData) {
    summary = (rawData as { summary: typeof defaultSummary }).summary;
  }
  summary ??= defaultSummary;

  const handleFilterClick = (rating?: number, hasMedia?: boolean) => {
    setSelectedRating(rating);
    setSelectedHasMedia(hasMedia);
    setPage(1);
  };

  const isAllActive = selectedRating === undefined && selectedHasMedia === undefined;

  return (
    <div className="space-y-6">
      {/* Reviews Summary & Filter Header */}
      <div className="border-border bg-card shadow-xs rounded-overlay flex flex-col gap-6 border p-6 lg:flex-row lg:items-center">
        {/* Left: Overall Score */}
        <div className="border-border flex flex-col items-center justify-center pr-0 lg:border-r lg:pr-8">
          <div className="text-display sm:text-display text-ocop-star flex items-baseline gap-1 font-extrabold">
            <span>{summary.totalReviews > 0 ? summary.averageRating.toFixed(1) : '—'}</span>
            <span className="text-muted-foreground text-body font-semibold">
              {t('reviews.scoreOutOf')}
            </span>
          </div>

          <div className="mt-1 flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={cn(
                  'size-4',
                  summary.totalReviews > 0 && star <= Math.round(summary.averageRating)
                    ? 'fill-ocop-star text-ocop-star'
                    : 'text-border',
                )}
              />
            ))}
          </div>
        </div>

        {/* Right: Filter Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {/* All */}
          <button
            type="button"
            data-testid="review-filter-all"
            onClick={() => {
              handleFilterClick(undefined, undefined);
            }}
            className={cn(
              'rounded-overlay text-label px-4 py-2 font-semibold transition-all',
              isAllActive
                ? 'shadow-2xs border-ocop-star bg-ocop-star-light text-ocop-star-foreground border'
                : 'border-border bg-card text-foreground hover:bg-muted/50 border',
            )}
          >
            {t('reviews.filterAll')}
          </button>

          {/* 5, 4, 3, 2, 1 Stars */}
          {[5, 4, 3, 2, 1].map((star) => {
            const count = summary.breakdown[star as keyof typeof summary.breakdown];
            const isStarActive = selectedRating === star && selectedHasMedia === undefined;
            return (
              <button
                key={star}
                type="button"
                data-testid={`review-filter-star-${String(star)}`}
                onClick={() => {
                  handleFilterClick(star, undefined);
                }}
                className={cn(
                  'rounded-overlay text-label px-4 py-2 font-semibold transition-all',
                  isStarActive
                    ? 'shadow-2xs border-ocop-star bg-ocop-star-light text-ocop-star-foreground border'
                    : 'border-border bg-card text-foreground hover:bg-muted/50 border',
                )}
              >
                {t('reviews.filterStar', { star })} ({count})
              </button>
            );
          })}

          {/* Has Media */}
          <button
            type="button"
            data-testid="review-filter-has-media"
            onClick={() => {
              handleFilterClick(undefined, true);
            }}
            className={cn(
              'rounded-overlay text-label px-4 py-2 font-semibold transition-all',
              selectedHasMedia === true
                ? 'shadow-2xs border-ocop-star bg-ocop-star-light text-ocop-star-foreground border'
                : 'border-border bg-card text-foreground hover:bg-muted/50 border',
            )}
          >
            {t('reviews.filterMedia')} ({summary.mediaCount})
          </button>
        </div>
      </div>

      {/* Review Cards List */}
      <div className="divide-border divide-y">
        {isLoading ? (
          <div className="text-muted-foreground text-body py-12 text-center">
            Đang tải danh sách đánh giá...
          </div>
        ) : reviews.length === 0 ? (
          <div className="text-muted-foreground text-body py-12 text-center">
            {t('reviews.empty')}
          </div>
        ) : (
          reviews.map((review) => (
            <ReviewItemCard
              key={review.id}
              review={review}
              onPreviewMedia={(media) => {
                setPreviewMedia(media);
              }}
            />
          ))
        )}
      </div>

      {/* Media Lightbox */}
      {previewMedia && (
        <ImageLightboxModal
          isOpen={Boolean(previewMedia)}
          onClose={() => {
            setPreviewMedia(null);
          }}
          imageUrl={previewMedia.url}
          altText="Ảnh đánh giá của khách hàng"
        />
      )}
    </div>
  );
}

interface ReviewItemCardProps {
  review: ProductReviewItem;
  onPreviewMedia: (media: ProductReviewMediaItem) => void;
}

function ReviewItemCard({ review, onPreviewMedia }: ReviewItemCardProps) {
  const { t } = useTranslation('product');
  const [helpfulCount, setHelpfulCount] = useState(review.helpfulCount);
  const [isHelpfulClicked, setIsHelpfulClicked] = useState(false);

  const handleHelpfulClick = () => {
    if (!isHelpfulClicked) {
      setHelpfulCount((prev) => prev + 1);
      setIsHelpfulClicked(true);
    }
  };

  const formattedDate = review.createdAt
    ? new Date(review.createdAt).toISOString().slice(0, 16).replace('T', ' ')
    : '';

  return (
    <div className="py-5">
      <div className="flex items-start gap-3">
        <ReviewerAvatar name={review.reviewerName} url={review.reviewerAvatarUrl} />

        {/* Content */}
        <div className="flex-1 space-y-1.5">
          {/* Name & Stars */}
          <div className="flex items-center gap-2">
            <span className="text-foreground text-body font-bold">{review.reviewerName}</span>
            {review.isVerifiedPurchase && (
              <span
                data-testid="verified-purchase-badge"
                className="text-caption text-primary flex items-center gap-1 font-medium"
              >
                <CheckCircle2 className="size-3" />
                <span>{t('reviews.verified')}</span>
              </span>
            )}
          </div>

          {/* Stars */}
          <div className="flex items-center">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className={cn(
                  'size-3.5',
                  star <= review.rating ? 'fill-ocop-star text-ocop-star' : 'fill-muted text-muted',
                )}
              />
            ))}
          </div>

          {/* Meta: Timestamp & Variant */}
          <div className="text-muted-foreground text-label">
            <span>{formattedDate}</span>
            {review.variantName && (
              <>
                <span className="mx-1.5">|</span>
                <span>Phân loại hàng: {review.variantName}</span>
              </>
            )}
          </div>

          {/* Review Text */}
          <p className="text-foreground text-body pt-1 leading-relaxed">{review.content}</p>

          {/* Media Attachments (Photos / Videos) */}
          {review.media.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              {review.media.map((item) => (
                <button
                  key={item.url}
                  data-testid={`review-media-thumb-${item.url}`}
                  type="button"
                  onClick={() => {
                    onPreviewMedia(item);
                  }}
                  className="border-border rounded-overlay group relative aspect-square size-16 cursor-pointer overflow-hidden border bg-black/5 hover:opacity-90"
                >
                  <img
                    src={item.thumbnailUrl ?? item.url}
                    alt="Media preview"
                    className="h-full w-full object-cover"
                  />
                  {item.type === 'VIDEO' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 text-white">
                      <Play className="size-4 fill-current" />
                      <span className="text-3xs absolute bottom-1 right-1 rounded bg-black/60 px-1 font-bold">
                        0:08
                      </span>
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Vendor Reply Banner */}
          {review.vendorReply && (
            <div className="bg-muted/40 rounded-overlay text-label border-primary mt-3 border-l-4 p-3">
              <div className="text-primary flex items-center gap-1.5 font-bold">
                <MessageSquare className="size-3.5" />
                <span>{t('reviews.vendorReply')}</span>
              </div>
              <p className="text-foreground/90 mt-1 leading-relaxed">{review.vendorReply}</p>
            </div>
          )}

          {/* Helpful Button */}
          <div className="text-muted-foreground text-label flex items-center gap-4 pt-2">
            <button
              type="button"
              onClick={handleHelpfulClick}
              className={cn(
                'flex items-center gap-1.5 transition-colors',
                isHelpfulClicked ? 'text-primary font-semibold' : 'hover:text-foreground',
              )}
            >
              <ThumbsUp className="size-3.5" />
              <span>{t('reviews.helpful', { count: helpfulCount })}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The reviewer's photo, or the first letter of the name when there is none or it fails to load. */
function ReviewerAvatar({ name, url }: { name: string; url: string | null | undefined }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  return (
    <div className="border-border bg-muted rounded-pill flex size-10 shrink-0 items-center justify-center overflow-hidden border">
      {url && url !== failedUrl ? (
        // Google refuses some of its account photos when a referrer is sent.
        <img
          src={url}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => {
            setFailedUrl(url);
          }}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="text-muted-foreground text-body font-bold">
          {name.charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  );
}
