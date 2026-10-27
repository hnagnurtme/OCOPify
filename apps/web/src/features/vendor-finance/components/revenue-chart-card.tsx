import { useTranslation } from 'react-i18next';

import { formatBucket, formatCompactMoney, formatMoney } from '@/features/vendor-finance/format';
import type { RevenueGranularity, VendorRevenueSeries } from '@/features/vendor-finance/types';
import { REVENUE_GRANULARITIES } from '@/features/vendor-finance/types';
import { cn } from '@/lib/utils';
import { Card, SegmentedControl, Skeleton } from '@/shared/ui';

export interface RevenueChartCardProps {
  series: VendorRevenueSeries | undefined;
  isLoading: boolean;
  granularity: RevenueGranularity;
  onGranularityChange: (next: RevenueGranularity) => void;
}

/** Enough columns to read a month of days without the labels colliding. */
const MAX_VISIBLE_LABELS = 12;

function isGranularity(value: string): value is RevenueGranularity {
  return REVENUE_GRANULARITIES.some((entry) => entry === value);
}

/**
 * `Chart-Container` of Figma `200:14226`, drawn as plain bars.
 *
 * No charting library: the screen needs one series of totals, and a dependency
 * that ships its own colour scale would be a second design system next to
 * `globals.css` (rule 11). The bars are `div`s on a token fill, and the table
 * underneath them is what a screen reader reads.
 */
export function RevenueChartCard({
  series,
  isLoading,
  granularity,
  onGranularityChange,
}: RevenueChartCardProps) {
  const { t, i18n } = useTranslation('vendorFinance');

  const points = series?.points ?? [];
  const peak = points.reduce((highest, point) => Math.max(highest, point.revenueMinor), 0);
  const labelStep = Math.max(1, Math.ceil(points.length / MAX_VISIBLE_LABELS));

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-heading text-foreground">{t('chart.title')}</h2>
          <p className="text-muted-foreground text-label">{t('chart.subtitle')}</p>
        </div>
        <SegmentedControl
          className="min-w-56"
          value={granularity}
          onValueChange={(next) => {
            if (isGranularity(next)) onGranularityChange(next);
          }}
          options={REVENUE_GRANULARITIES.map((entry) => ({
            value: entry,
            label: t(`chart.granularity.${entry}`),
          }))}
        />
      </div>

      {isLoading && series === undefined ? (
        <Skeleton className="h-48 w-full" />
      ) : points.length === 0 ? (
        <p className="text-muted-foreground text-body py-10 text-center">{t('chart.empty')}</p>
      ) : (
        <>
          <div className="flex h-48 items-end gap-1" role="presentation">
            {points.map((point) => (
              <div key={point.bucket} className="flex h-full flex-1 flex-col justify-end">
                <div
                  className={cn(
                    'bg-primary rounded-t-inner w-full transition-all',
                    point.revenueMinor === 0 && 'bg-muted',
                  )}
                  style={{
                    height: `${String(peak === 0 ? 0 : (point.revenueMinor / peak) * 100)}%`,
                  }}
                  title={`${formatBucket(i18n.language, point.bucket, granularity)} · ${formatMoney(i18n.language, point.revenueMinor)}`}
                />
              </div>
            ))}
          </div>

          <div className="text-muted-foreground text-caption flex gap-1" aria-hidden="true">
            {points.map((point, index) => (
              <span key={point.bucket} className="flex-1 truncate text-center">
                {index % labelStep === 0
                  ? formatBucket(i18n.language, point.bucket, granularity)
                  : ''}
              </span>
            ))}
          </div>

          {/* The accessible reading of the same numbers. A bar chart alone is
              not readable by a screen reader, and these are the figures a
              cooperative reconciles against its own book. */}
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
                    {t('chart.columns.commission')}
                  </th>
                  <th scope="col" className="py-1 text-right">
                    {t('chart.columns.net')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.bucket} className="border-border border-t">
                    <td className="py-1">
                      {formatBucket(i18n.language, point.bucket, granularity)}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {formatCompactMoney(i18n.language, point.revenueMinor)}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {formatCompactMoney(i18n.language, point.commissionMinor)}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {formatCompactMoney(i18n.language, point.netEarningMinor)}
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
