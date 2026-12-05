import { Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatCompactMoney, formatCount, formatRateBps } from '@/features/admin-dashboard/format';
import type { DashboardAnalytics } from '@/features/admin-dashboard/types';
import {
  Badge,
  Card,
  FunnelConversionChart,
  HorizontalRankChart,
  RatingDistributionChart,
  SegmentedControl,
  TEXT_LINK,
} from '@/shared/ui';

type QualityTab = 'bayesian' | 'alerts' | 'losses';

export interface AdminFunnelReviewsRowProps {
  analytics: DashboardAnalytics | undefined;
  isLoading: boolean;
}

function toBps(part: number, whole: number): number {
  if (whole <= 0 || part <= 0) return 0;
  return Math.round((part * 10_000) / whole);
}

function formatStarAvg(language: string, bps: number): string {
  if (bps <= 0) return '—';
  return new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  }).format(bps / 100);
}

export function AdminFunnelReviewsRow({ analytics, isLoading }: AdminFunnelReviewsRowProps) {
  const { t, i18n } = useTranslation('adminDashboard');
  const language = i18n.language;
  const [qualityTab, setQualityTab] = useState<QualityTab>('bayesian');

  const funnel = analytics?.conversionFunnel;
  const views = funnel?.productViews ?? 0;
  const clicks = funnel?.productClicks ?? 0;
  const paid = funnel?.paidSubOrders ?? 0;
  const completed = funnel?.completedSubOrders ?? 0;
  const topDenominator = Math.max(views, clicks, paid, 1);

  const pulse = analytics?.reviewsPulse;
  const losses = analytics?.lossBreakdown;

  const lossItems = [
    ...(losses?.byCancelInitiator ?? []).map((item) => ({
      id: `cancel-${item.initiator}`,
      label: t(`analytics.cancelInitiators.${item.initiator}`),
      subtitle: t('analytics.lossKindCancel'),
      value: item.count,
      formattedValue: t('analytics.ordersOnly', { count: item.count }),
      secondaryText: formatRateBps(language, item.shareBps),
      tone: 'warning' as const,
    })),
    ...(losses?.byDisputeReason ?? []).map((item) => ({
      id: `dispute-${item.reasonCode}`,
      label: t(`analytics.disputeReasons.${item.reasonCode}`),
      subtitle: `${t('analytics.lossKindDispute')} · ${formatCompactMoney(language, item.claimedAmountMinor)}`,
      value: item.count,
      formattedValue: t('analytics.casesOnly', { count: item.count }),
      secondaryText: formatRateBps(language, item.shareBps),
      tone: 'danger' as const,
    })),
  ];

  return (
    <div className="grid gap-4 xl:grid-cols-12">
      <Card className="flex flex-col gap-3 xl:col-span-5">
        <div>
          <h2 className="text-heading text-foreground font-semibold">
            {t('analytics.funnel.title')}
          </h2>
          <p className="text-muted-foreground text-label">{t('analytics.funnel.subtitle')}</p>
        </div>

        {!isLoading && views === 0 && paid === 0 ? (
          <p className="text-muted-foreground text-body py-8 text-center">
            {t('analytics.emptyPeriod')}
          </p>
        ) : (
          <FunnelConversionChart
            ariaLabel={t('analytics.funnel.ariaLabel')}
            isLoading={isLoading && analytics === undefined}
            formatRate={(bps) => formatRateBps(language, bps)}
            stages={[
              {
                id: 'views',
                label: t('analytics.funnel.stages.views'),
                count: views,
                formattedCount: formatCount(language, views),
                overallRateBps: views > 0 ? 10_000 : 0,
                tone: 'chart-2',
              },
              {
                id: 'clicks',
                label: t('analytics.funnel.stages.clicks'),
                count: clicks,
                formattedCount: formatCount(language, clicks),
                overallRateBps: toBps(clicks, topDenominator),
                stepRateBps: views > 0 ? toBps(clicks, views) : undefined,
                tone: 'chart-1',
              },
              {
                id: 'paid',
                label: t('analytics.funnel.stages.paid'),
                count: paid,
                formattedCount: formatCount(language, paid),
                overallRateBps: toBps(paid, topDenominator),
                stepRateBps: clicks > 0 ? toBps(paid, clicks) : undefined,
                tone: 'chart-3',
              },
              {
                id: 'completed',
                label: t('analytics.funnel.stages.completed'),
                count: completed,
                formattedCount: formatCount(language, completed),
                overallRateBps: toBps(completed, topDenominator),
                stepRateBps: paid > 0 ? toBps(completed, paid) : undefined,
                tone: 'chart-5',
              },
            ]}
          />
        )}
      </Card>

      <Card className="flex flex-col gap-3 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-heading text-foreground font-semibold">
              {t('analytics.reviews.title')}
            </h2>
            <p className="text-muted-foreground text-label">{t('analytics.reviews.subtitle')}</p>
          </div>
          <Link to="/admin/reviews" className={TEXT_LINK}>
            {t('analytics.reviews.moderateAction')}
          </Link>
        </div>

        <RatingDistributionChart
          ariaLabel={t('analytics.reviews.ariaLabel')}
          isLoading={isLoading && analytics === undefined}
          averageRating={formatStarAvg(language, pulse?.averageRatingBps ?? 0)}
          totalReviewsText={t('analytics.reviews.totalCount', {
            count: pulse?.totalReviews ?? 0,
          })}
          replyRateText={t('analytics.reviews.mediaShare', {
            rate: formatRateBps(language, pulse?.mediaRateBps ?? 0),
          })}
          buckets={pulse?.distribution ?? []}
          formatCount={(count) => formatCount(language, count)}
          formatShare={(bps) => formatRateBps(language, bps)}
        />

        <div className="border-border flex flex-col gap-3 border-t pt-3">
          <SegmentedControl
            aria-label={t('analytics.reviews.tabsLabel')}
            size="sm"
            value={qualityTab}
            onValueChange={setQualityTab}
            options={[
              { value: 'bayesian', label: t('analytics.reviews.tabs.bayesian') },
              {
                value: 'alerts',
                label: `${t('analytics.reviews.tabs.alerts')} (${String(pulse?.lowRatedAlerts.length ?? 0)})`,
              },
              { value: 'losses', label: t('analytics.reviews.tabs.losses') },
            ]}
          />

          {qualityTab === 'losses' ? (
            lossItems.length === 0 ? (
              <p className="text-muted-foreground text-label py-3 text-center">
                {t('analytics.reviews.noLosses')}
              </p>
            ) : (
              <HorizontalRankChart
                ariaLabel={t('analytics.reviews.lossesAriaLabel')}
                showRankIndex={false}
                items={lossItems}
              />
            )
          ) : (
            <ul className="flex flex-col gap-2">
              {(qualityTab === 'bayesian'
                ? (pulse?.topRatedProducts ?? [])
                : (pulse?.lowRatedAlerts ?? [])
              ).map((item) => (
                <li
                  key={item.productId}
                  className="border-border bg-muted/30 rounded-control flex items-center justify-between gap-3 border px-3 py-2"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/admin/products/${item.productId}`}
                      className="text-foreground text-label truncate font-medium hover:underline"
                    >
                      {item.productName}
                    </Link>
                    <p className="text-muted-foreground text-caption truncate">{item.vendorName}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 tabular-nums">
                    <span className="text-muted-foreground text-caption">
                      {t('analytics.reviews.totalCount', { count: item.reviewCount })}
                    </span>
                    <Badge
                      tone={qualityTab === 'alerts' ? 'danger' : 'success'}
                      size="sm"
                      className="gap-0.5"
                    >
                      <Star className="size-3 fill-current" aria-hidden="true" />
                      {formatStarAvg(language, item.averageRatingBps)}
                    </Badge>
                  </div>
                </li>
              ))}
              {(qualityTab === 'bayesian'
                ? (pulse?.topRatedProducts ?? [])
                : (pulse?.lowRatedAlerts ?? [])
              ).length === 0 ? (
                <p className="text-muted-foreground text-label py-3 text-center">
                  {qualityTab === 'alerts'
                    ? t('analytics.reviews.noAlerts')
                    : t('analytics.emptyPeriod')}
                </p>
              ) : null}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}
