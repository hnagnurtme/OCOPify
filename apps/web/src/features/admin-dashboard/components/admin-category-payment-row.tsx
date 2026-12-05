import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatCompactMoney, formatCount, formatRateBps } from '@/features/admin-dashboard/format';
import type { DashboardAnalytics } from '@/features/admin-dashboard/types';
import {
  Card,
  DonutBreakdownChart,
  SegmentedControl,
  pickChartTone,
  type DonutSlice,
} from '@/shared/ui';

type CatalogMixTab = 'category' | 'ocop';

export interface AdminCategoryPaymentRowProps {
  analytics: DashboardAnalytics | undefined;
  isLoading: boolean;
}

export function AdminCategoryPaymentRow({ analytics, isLoading }: AdminCategoryPaymentRowProps) {
  const { t, i18n } = useTranslation('adminDashboard');
  const language = i18n.language;
  const [mixTab, setMixTab] = useState<CatalogMixTab>('category');

  const catalogSlices: DonutSlice[] =
    mixTab === 'category'
      ? (analytics?.categoryBreakdown ?? []).map((item, idx) => ({
          id: item.categoryId,
          label: item.categoryName,
          value: item.gmvMinor,
          shareBps: item.gmvShareBps,
          tone: pickChartTone(idx),
          sublabel: t('analytics.unitsAndOrders', {
            units: formatCount(language, item.quantitySold),
            orders: formatCount(language, item.orderCount),
          }),
        }))
      : (analytics?.ocopStarBreakdown ?? []).map((item, idx) => ({
          id: `star-${String(item.starRating)}`,
          label:
            item.starRating > 0
              ? t('analytics.ocopTier', { stars: item.starRating })
              : t('analytics.ocopUnrated'),
          value: item.gmvMinor,
          shareBps: item.gmvShareBps,
          tone: item.starRating >= 4 ? 'ocop' : pickChartTone(idx + 1),
          sublabel: t('analytics.unitsOnly', { units: formatCount(language, item.quantitySold) }),
        }));

  const totalCatalogGmv = (analytics?.categoryBreakdown ?? []).reduce(
    (sum, item) => sum + item.gmvMinor,
    0,
  );

  const paymentSlices: DonutSlice[] = (analytics?.paymentMix ?? []).map((item, idx) => ({
    id: item.method,
    label: t(`analytics.paymentMethods.${item.method}`),
    value: item.subOrderCount,
    shareBps: item.orderShareBps,
    tone: item.method === 'COD' ? 'chart-4' : pickChartTone(idx),
    sublabel: `${formatCompactMoney(language, item.gmvMinor)} · ${t('analytics.cancelRateInline', { rate: formatRateBps(language, item.cancellationRateBps) })}`,
  }));

  const totalPaymentOrders = (analytics?.paymentMix ?? []).reduce(
    (sum, item) => sum + item.subOrderCount,
    0,
  );

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-heading text-foreground font-semibold">
              {t('analytics.categoryMix.title')}
            </h2>
            <p className="text-muted-foreground text-label">
              {t('analytics.categoryMix.subtitle')}
            </p>
          </div>

          <SegmentedControl
            aria-label={t('analytics.categoryMix.title')}
            size="sm"
            value={mixTab}
            onValueChange={setMixTab}
            options={[
              { value: 'category', label: t('analytics.categoryMix.tabs.category') },
              { value: 'ocop', label: t('analytics.categoryMix.tabs.ocop') },
            ]}
          />
        </div>

        {!isLoading && catalogSlices.length === 0 ? (
          <p className="text-muted-foreground text-body py-8 text-center">
            {t('analytics.emptyPeriod')}
          </p>
        ) : (
          <DonutBreakdownChart
            ariaLabel={t('analytics.categoryMix.ariaLabel')}
            isLoading={isLoading && analytics === undefined}
            slices={catalogSlices}
            centerLabel={t('analytics.categoryMix.centerLabel')}
            centerValue={formatCompactMoney(language, totalCatalogGmv)}
            formatValue={(val) => formatCompactMoney(language, val)}
            formatShare={(bps) => formatRateBps(language, bps)}
          />
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <div>
          <h2 className="text-heading text-foreground font-semibold">
            {t('analytics.paymentMix.title')}
          </h2>
          <p className="text-muted-foreground text-label">{t('analytics.paymentMix.subtitle')}</p>
        </div>

        {!isLoading && paymentSlices.length === 0 ? (
          <p className="text-muted-foreground text-body py-8 text-center">
            {t('analytics.emptyPeriod')}
          </p>
        ) : (
          <DonutBreakdownChart
            ariaLabel={t('analytics.paymentMix.ariaLabel')}
            isLoading={isLoading && analytics === undefined}
            slices={paymentSlices}
            centerLabel={t('analytics.paymentMix.centerLabel')}
            centerValue={formatCount(language, totalPaymentOrders)}
            formatValue={(val) => t('analytics.ordersOnly', { count: val })}
            formatShare={(bps) => formatRateBps(language, bps)}
          />
        )}
      </Card>
    </div>
  );
}
