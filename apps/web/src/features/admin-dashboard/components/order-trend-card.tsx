import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  formatCompactMoney,
  formatCount,
  formatDate,
  formatDayLabel,
} from '@/features/admin-dashboard/format';
import { daysOf } from '@/features/admin-dashboard/period';
import type {
  DashboardPeriodRange,
  DashboardRevenueSeries,
} from '@/features/admin-dashboard/types';
import { Button, Card, ComboTimeSeriesChart, ErrorState, SegmentedControl } from '@/shared/ui';

type TrendMode = 'orders' | 'gmv';

export interface OrderTrendCardProps {
  range: DashboardPeriodRange;
  series: DashboardRevenueSeries | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

export function OrderTrendCard({
  range,
  series,
  isLoading,
  isError,
  onRetry,
}: OrderTrendCardProps) {
  const { t, i18n } = useTranslation('adminDashboard');
  const language = i18n.language;
  const [mode, setMode] = useState<TrendMode>('orders');

  const days = daysOf(range);
  const byDay = new Map((series?.points ?? []).map((point) => [point.bucket.slice(0, 10), point]));
  const hasOrders = (series?.points ?? []).some(
    (point) =>
      point.deliveredSubOrderCount > 0 || point.cancelledSubOrderCount > 0 || point.gmvMinor > 0,
  );

  const lastDay = new Date(new Date(range.to).getTime() - 1).toISOString();

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-heading text-foreground font-semibold">
            {mode === 'orders' ? t('chart.title') : t('chart.gmvTitle')}
          </h2>
          <p className="text-muted-foreground text-label">
            {t('chart.subtitle', {
              from: formatDate(language, range.from),
              to: formatDate(language, lastDay),
            })}
          </p>
        </div>

        <SegmentedControl
          aria-label={t('chart.modeLabel')}
          size="sm"
          value={mode}
          onValueChange={setMode}
          options={[
            { value: 'orders', label: t('chart.modes.orders') },
            { value: 'gmv', label: t('chart.modes.gmv') },
          ]}
        />
      </div>

      {isError ? (
        <ErrorState
          isInline
          title={t('chart.loadFailed')}
          action={
            <Button variant="outline" size="sm" onClick={onRetry}>
              {t('common.retry')}
            </Button>
          }
        />
      ) : !isLoading && !hasOrders ? (
        <p className="text-muted-foreground text-body py-6 text-center">{t('chart.empty')}</p>
      ) : mode === 'orders' ? (
        <ComboTimeSeriesChart
          ariaLabel={t('chart.ariaLabel')}
          isLoading={isLoading}
          formatLeftAxis={(value) => formatCount(language, value)}
          formatValue={(value) => formatCount(language, value)}
          buckets={days.map((day) => ({
            key: day,
            label: formatDayLabel(language, day),
            tooltipTitle: formatDate(language, `${day}T00:00:00+07:00`),
          }))}
          series={[
            {
              id: 'delivered',
              label: t('chart.delivered'),
              tone: 'primary',
              kind: 'bar',
              values: days.map((day) => byDay.get(day)?.deliveredSubOrderCount ?? 0),
            },
            {
              id: 'cancelled',
              label: t('chart.cancelled'),
              tone: 'warning',
              kind: 'bar',
              values: days.map((day) => byDay.get(day)?.cancelledSubOrderCount ?? 0),
            },
          ]}
        />
      ) : (
        <ComboTimeSeriesChart
          ariaLabel={t('chart.gmvAriaLabel')}
          isLoading={isLoading}
          formatLeftAxis={(value) => formatCompactMoney(language, value)}
          formatRightAxis={(value) => formatCount(language, value)}
          formatValue={(value) => formatCompactMoney(language, value)}
          buckets={days.map((day) => ({
            key: day,
            label: formatDayLabel(language, day),
            tooltipTitle: formatDate(language, `${day}T00:00:00+07:00`),
          }))}
          series={[
            {
              id: 'gmv',
              label: t('chart.gmvSeries'),
              tone: 'chart-1',
              kind: 'area',
              axis: 'left',
              values: days.map((day) => byDay.get(day)?.gmvMinor ?? 0),
            },
            {
              id: 'paidOrders',
              label: t('chart.paidOrdersSeries'),
              tone: 'chart-2',
              kind: 'line',
              axis: 'right',
              values: days.map((day) => byDay.get(day)?.subOrderCount ?? 0),
              formatValue: (value) => formatCount(language, value),
            },
          ]}
        />
      )}

      <p className="text-muted-foreground text-label">{t('chart.cancelledNote')}</p>
    </Card>
  );
}
