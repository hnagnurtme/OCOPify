import { MessageSquareReply, Star, ThumbsUp } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import {
  formatCount,
  formatDate,
  formatRateBps,
  formatStarScore,
} from '@/features/vendor-dashboard/format';
import type { VendorInsightsOverview } from '@/features/vendor-dashboard/types';
import { Badge, Card, RatingDistributionChart, SegmentedControl, TEXT_LINK } from '@/shared/ui';

type ReviewFeedTab = 'needsReply' | 'topHelpful';

export interface VendorReviewsCardProps {
  overview: VendorInsightsOverview | undefined;
  isLoading: boolean;
  isReadOnly?: boolean | undefined;
}

export function VendorReviewsCard({
  overview,
  isLoading,
  isReadOnly = false,
}: VendorReviewsCardProps) {
  const { t, i18n } = useTranslation('vendorDashboard');
  const language = i18n.language;
  const reviews = overview?.reviewsSummary;
  const [selectedTab, setSelectedTab] = useState<ReviewFeedTab | null>(null);
  const tab: ReviewFeedTab =
    selectedTab ?? ((reviews?.needsReply.length ?? 0) > 0 ? 'needsReply' : 'topHelpful');

  const items = tab === 'needsReply' ? (reviews?.needsReply ?? []) : (reviews?.topHelpful ?? []);

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-heading text-foreground font-semibold">{t('reviews.title')}</h2>
          <p className="text-muted-foreground text-label">{t('reviews.subtitle')}</p>
        </div>
        {!isReadOnly ? (
          <Link to="/vendor/reviews" className={TEXT_LINK}>
            {t('reviews.openAll')}
          </Link>
        ) : null}
      </div>

      {!isLoading && (reviews === undefined || reviews.totalReviews === 0) ? (
        <p className="text-muted-foreground text-body py-8 text-center">{t('reviews.empty')}</p>
      ) : (
        <>
          <RatingDistributionChart
            ariaLabel={t('reviews.ariaLabel')}
            isLoading={isLoading && overview === undefined}
            averageRating={formatStarScore(language, reviews?.averageRatingBps ?? 0)}
            totalReviewsText={t('reviews.totalCount', {
              count: reviews?.totalReviews ?? 0,
            })}
            replyRateText={t('reviews.replyRate', {
              rate: formatRateBps(language, reviews?.replyRateBps ?? 0),
            })}
            buckets={reviews?.distribution ?? []}
            formatCount={(count) => formatCount(language, count)}
            formatShare={(bps) => formatRateBps(language, bps)}
          />

          <div className="border-border flex flex-col gap-3 border-t pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                aria-label={t('reviews.feedLabel')}
                size="sm"
                value={tab}
                onValueChange={setSelectedTab}
                options={[
                  {
                    value: 'topHelpful',
                    label: t('reviews.tabs.topHelpful'),
                  },
                  {
                    value: 'needsReply',
                    label: `${t('reviews.tabs.needsReply')} (${String(reviews?.needsReply.length ?? 0)})`,
                  },
                ]}
              />
            </div>

            {items.length === 0 ? (
              <p className="text-muted-foreground text-label py-3 text-center">
                {tab === 'needsReply' ? t('reviews.noPendingReply') : t('reviews.noHelpfulYet')}
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="border-border bg-muted/30 rounded-control flex flex-col gap-1.5 border p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge
                          tone={item.rating >= 4 ? 'success' : 'warning'}
                          size="sm"
                          className="gap-0.5"
                        >
                          <Star className="size-3 fill-current" aria-hidden="true" />
                          {item.rating}/5
                        </Badge>
                        <span className="text-foreground text-label font-semibold">
                          {item.reviewerName}
                        </span>
                        <span className="text-muted-foreground text-caption">
                          · {item.productName}
                        </span>
                      </div>

                      <div className="text-muted-foreground text-caption flex items-center gap-2">
                        {item.helpfulCount > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <ThumbsUp className="size-3" aria-hidden="true" />
                            {formatCount(language, item.helpfulCount)}
                          </span>
                        ) : null}
                        <span>{formatDate(language, item.createdAt)}</span>
                      </div>
                    </div>

                    <p className="text-foreground-secondary text-body line-clamp-2">
                      {item.content}
                    </p>

                    {!isReadOnly && item.vendorReply === null ? (
                      <div>
                        <Link
                          to="/vendor/reviews"
                          className="text-primary text-caption inline-flex items-center gap-1 font-medium hover:underline"
                        >
                          <MessageSquareReply className="size-3.5" aria-hidden="true" />
                          {t('reviews.replyNow')}
                        </Link>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
