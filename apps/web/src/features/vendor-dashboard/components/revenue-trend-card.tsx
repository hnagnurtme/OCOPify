import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import {
  formatBucket,
  formatCompactMoney,
  formatCount,
  formatDate,
  formatMoney,
} from '@/features/vendor-dashboard/format';
import { DASHBOARD_PERIOD, type VendorPeriodRange } from '@/features/vendor-dashboard/period';
import { useRevenueSeries } from '@/features/vendor-finance';
import { Alert, Card, ComboTimeSeriesChart, Skeleton, TEXT_LINK } from '@/shared/ui';

export interface RevenueTrendCardProps {
  period?: Partial<VendorPeriodRange> | undefined;
  vendorId?: string | undefined;
}

export function RevenueTrendCard({
  period = DASHBOARD_PERIOD,
  vendorId,
}: RevenueTrendCardProps = {}) {
  const { t, i18n } = useTranslation('vendorDashboard');
  const language = i18n.language;
  const revenue = useRevenueSeries(period, 'day', vendorId);

  const points = revenue.data?.points ?? [];

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-heading text-foreground">{t('chart.title')}</h2>
          <p className="text-muted-foreground text-label">{t('chart.subtitle')}</p>
        </div>
        {vendorId === undefined ? (
          <Link className={TEXT_LINK} to="/vendor/finance">
            {t('chart.more')}
          </Link>
        ) : null}
      </div>

      {revenue.isError ? (
        <Alert tone="danger">{t('common.loadFailed')}</Alert>
      ) : revenue.data === undefined ? (
        <Skeleton className="h-64 w-full" />
      ) : points.length === 0 ? (
        <p className="text-muted-foreground text-body py-10 text-center">{t('chart.empty')}</p>
      ) : (
        <>
          <ComboTimeSeriesChart
            ariaLabel={t('chart.tableCaption')}
            buckets={points.map((point) => ({
              key: point.bucket,
              label: formatBucket(language, point.bucket),
              tooltipTitle: formatDate(language, point.bucket),
            }))}
            series={[
              {
                id: 'revenue',
                label: t('chart.columns.revenue'),
                tone: 'chart-1',
                kind: 'area',
                axis: 'left',
                values: points.map((point) => point.revenueMinor),
              },
              {
                id: 'net',
                label: t('chart.columns.net'),
                tone: 'chart-5',
                kind: 'area',
                axis: 'left',
                values: points.map((point) => point.netEarningMinor),
              },
              {
                id: 'orders',
                label: t('chart.columns.orders'),
                tone: 'chart-2',
                kind: 'line',
                axis: 'right',
                values: points.map((point) => point.subOrderCount),
                formatValue: (val) => t('chart.orderCount', { count: val }),
              },
            ]}
            formatLeftAxis={(val) => formatCompactMoney(language, val)}
            formatRightAxis={(val) => formatCount(language, val)}
            formatValue={(val) => formatMoney(language, val)}
          />

          <details className="text-body">
            <summary className="text-primary cursor-pointer">{t('chart.showTable')}</summary>
            <table className="mt-2 w-full">
              <caption className="sr-only">{t('chart.tableCaption')}</caption>
              <thead>
                <tr className="text-muted-foreground text-label text-left">
                  <th scope="col" className="py-1">
                    {t('chart.columns.bucket')}
                  </th>
                  <th scope="col" className="py-1 text-right">
                    {t('chart.columns.revenue')}
                  </th>
                  <th scope="col" className="py-1 text-right">
                    {t('chart.columns.net')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.bucket} className="border-border border-t">
                    <td className="py-1">{formatBucket(language, point.bucket)}</td>
                    <td className="py-1 text-right tabular-nums">
                      {formatMoney(language, point.revenueMinor)}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {formatMoney(language, point.netEarningMinor)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </Card>
  );
}
