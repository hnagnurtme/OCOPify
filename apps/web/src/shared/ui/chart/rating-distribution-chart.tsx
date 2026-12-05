import { Star } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/shared/ui/badge';
import { Skeleton } from '@/shared/ui/skeleton';

export interface RatingStarBucket {
  stars: 1 | 2 | 3 | 4 | 5;
  count: number;
  shareBps: number;
}

export interface RatingDistributionChartProps {
  ariaLabel: string;
  averageRating: string;
  totalReviewsText: string;
  replyRateText?: string | undefined;
  buckets: readonly RatingStarBucket[];
  formatCount: (count: number) => string;
  formatShare: (bps: number) => string;
  isLoading?: boolean | undefined;
  className?: string | undefined;
}

export function RatingDistributionChart({
  ariaLabel,
  averageRating,
  totalReviewsText,
  replyRateText,
  buckets,
  formatCount,
  formatShare,
  isLoading = false,
  className,
}: RatingDistributionChartProps) {
  if (isLoading) {
    return <Skeleton className={cn('h-44 w-full', className)} />;
  }

  const ordered = [...buckets].sort((left, right) => right.stars - left.stars);

  return (
    <figure
      aria-label={ariaLabel}
      className={cn('grid items-center gap-4 sm:grid-cols-12', className)}
    >
      <div
        className="border-border bg-muted/40 rounded-surface flex flex-col items-center justify-center gap-1.5 border p-4 text-center sm:col-span-4"
        aria-hidden="true"
      >
        <div className="flex items-center gap-1.5">
          <span className="text-display text-foreground font-semibold tabular-nums">
            {averageRating}
          </span>
          <Star className="text-ocop-star size-5 fill-current" aria-hidden="true" />
        </div>
        <p className="text-muted-foreground text-caption">{totalReviewsText}</p>
        {replyRateText !== undefined ? (
          <Badge tone="success" size="sm">
            {replyRateText}
          </Badge>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 sm:col-span-8" aria-hidden="true">
        {ordered.map((bucket) => {
          const widthPercent = Math.min(100, bucket.shareBps / 100);
          const barClass =
            bucket.stars >= 4 ? 'bg-ocop-star' : bucket.stars === 3 ? 'bg-info' : 'bg-destructive';

          return (
            <div key={bucket.stars} className="flex items-center gap-2.5">
              <span className="text-foreground text-caption flex w-9 shrink-0 items-center gap-1 font-medium tabular-nums">
                <span>{bucket.stars}</span>
                <Star className="text-ocop-star size-3 fill-current" aria-hidden="true" />
              </span>

              <div className="bg-muted rounded-pill h-2 flex-1 overflow-hidden">
                <div
                  className={cn('rounded-pill h-full transition-all', barClass)}
                  style={{ width: `${String(widthPercent)}%` }}
                />
              </div>

              <span className="text-muted-foreground text-caption w-20 shrink-0 text-right tabular-nums">
                {formatCount(bucket.count)} ({formatShare(bucket.shareBps)})
              </span>
            </div>
          );
        })}
      </div>

      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Hạng sao</th>
            <th scope="col">Số lượt</th>
            <th scope="col">Tỷ lệ</th>
          </tr>
        </thead>
        <tbody>
          {ordered.map((bucket) => (
            <tr key={bucket.stars}>
              <th scope="row">{bucket.stars} sao</th>
              <td>{formatCount(bucket.count)}</td>
              <td>{formatShare(bucket.shareBps)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
