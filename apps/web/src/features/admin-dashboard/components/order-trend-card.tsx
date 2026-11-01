import { useTranslation } from 'react-i18next';

import { formatCount, formatDate, formatDayLabel } from '@/features/admin-dashboard/format';
import { daysOf } from '@/features/admin-dashboard/period';
import type {
  DashboardPeriodRange,
  DashboardRevenueSeries,
} from '@/features/admin-dashboard/types';
import { Card, ErrorState, SeriesChart, Button } from '@/shared/ui';

export interface OrderTrendCardProps {
  range: DashboardPeriodRange;
  series: DashboardRevenueSeries | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

/**
 * "Biến động đơn hàng" (Figma `407:20362`, DR-0042 §1): delivered and cancelled
 * sub-orders per day. Grouped columns instead of Figma's two filled lines
 * (Lệch #5) — same two series, same colours.
 *
 * "Đơn hàng bị huỷ" is a platform statistic: every cancelled sub-order,
 * whoever cancelled it. The discipline rate of `/admin/operations` counts only
 * the cooperative's own (Q33); the note under the chart says so.
 *
 * The wire is sparse; every day of the period gets a column here, so a quiet
 * day reads as zero rather than disappearing from the axis.
 */
export function OrderTrendCard({
  range,
  series,
  isLoading,
  isError,
  onRetry,
}: OrderTrendCardProps) {
  const { t, i18n } = useTranslation('adminDashboard');
  const language = i18n.language;

  const days = daysOf(range);
  const byDay = new Map((series?.points ?? []).map((point) => [point.bucket.slice(0, 10), point]));
  const hasOrders = (series?.points ?? []).some(
    (point) => point.deliveredSubOrderCount > 0 || point.cancelledSubOrderCount > 0,
  );

  const lastDay = new Date(new Date(range.to).getTime() - 1).toISOString();

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground uppercase">{t('chart.title')}</h2>
        <p className="text-muted-foreground text-label">
          {t('chart.subtitle', {
            from: formatDate(language, range.from),
            to: formatDate(language, lastDay),
          })}
        </p>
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
        <p className="text-muted-foreground text-body py-10 text-center">{t('chart.empty')}</p>
      ) : (
        <SeriesChart
          ariaLabel={t('chart.ariaLabel')}
          isLoading={isLoading}
          formatValue={(value) => formatCount(language, value)}
          buckets={days.map((day) => ({ key: day, label: formatDayLabel(language, day) }))}
          series={[
            {
              id: 'delivered',
              label: t('chart.delivered'),
              tone: 'primary',
              values: days.map((day) => byDay.get(day)?.deliveredSubOrderCount ?? 0),
            },
            {
              id: 'cancelled',
              label: t('chart.cancelled'),
              tone: 'warning',
              values: days.map((day) => byDay.get(day)?.cancelledSubOrderCount ?? 0),
            },
          ]}
        />
      )}

      <p className="text-muted-foreground text-label">{t('chart.cancelledNote')}</p>
    </Card>
  );
}
