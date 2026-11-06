import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatBucket, formatMoney } from '@/features/vendor-dashboard/format';
import { DASHBOARD_PERIOD } from '@/features/vendor-dashboard/period';
import { useRevenueSeries } from '@/features/vendor-finance';
import { cn } from '@/lib/utils';
import { Alert, Card, Skeleton, TEXT_LINK } from '@/shared/ui';

/** Enough columns to read a month of days without the labels colliding. */
const MAX_VISIBLE_LABELS = 10;

const FULL_PERCENT = 100;

/**
 * `Chart-Container` of Figma `200:13299`.
 *
 * Like the money tiles, the query lives inside the component and the page only
 * renders the component behind `<CanAction I="manage" a="Payout">`: the series
 * is money, and `/api/v1/vendor/finance/**` answers 403 to a STAFF session.
 *
 * Bars drawn as `div`s on a token fill, with the same figures repeated as a
 * table underneath — a charting library would bring its own colour scale, and
 * that is a second design system beside `globals.css` (rule 11, DR-0038). The
 * overview shows the daily series only; the granularity switch belongs to
 * `/vendor/finance`, which is one link away.
 */
export function RevenueTrendCard({ vendorId }: { vendorId?: string | undefined } = {}) {
  const { t, i18n } = useTranslation('vendorDashboard');
  const revenue = useRevenueSeries(DASHBOARD_PERIOD, 'day', vendorId);

  const points = revenue.data?.points ?? [];
  const peak = points.reduce((highest, point) => Math.max(highest, point.revenueMinor), 0);
  const labelStep = Math.max(1, Math.ceil(points.length / MAX_VISIBLE_LABELS));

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
        <Skeleton className="h-40 w-full" />
      ) : points.length === 0 ? (
        <p className="text-muted-foreground text-body py-10 text-center">{t('chart.empty')}</p>
      ) : (
        <>
          <div className="flex h-40 items-end gap-1" role="presentation">
            {points.map((point) => (
              <div key={point.bucket} className="flex h-full flex-1 flex-col justify-end">
                {/* The height is the one genuinely dynamic length on the page,
                    so it is a style rather than a class: a Tailwind arbitrary
                    value cannot hold a runtime number. */}
                <div
                  className={cn(
                    'bg-primary rounded-t-inner w-full transition-all',
                    point.revenueMinor === 0 && 'bg-muted',
                  )}
                  style={{
                    height: `${String(peak === 0 ? 0 : (point.revenueMinor / peak) * FULL_PERCENT)}%`,
                  }}
                  title={`${formatBucket(i18n.language, point.bucket)} · ${formatMoney(i18n.language, point.revenueMinor)}`}
                />
              </div>
            ))}
          </div>

          <div className="text-muted-foreground text-caption flex gap-1" aria-hidden="true">
            {points.map((point, index) => (
              <span key={point.bucket} className="flex-1 truncate text-center">
                {index % labelStep === 0 ? formatBucket(i18n.language, point.bucket) : ''}
              </span>
            ))}
          </div>

          {/* The accessible reading of the same numbers: a bar chart on its own
              is nothing to a screen reader. */}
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
                    <td className="py-1">{formatBucket(i18n.language, point.bucket)}</td>
                    <td className="py-1 text-right tabular-nums">
                      {formatMoney(i18n.language, point.revenueMinor)}
                    </td>
                    <td className="py-1 text-right tabular-nums">
                      {formatMoney(i18n.language, point.netEarningMinor)}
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
