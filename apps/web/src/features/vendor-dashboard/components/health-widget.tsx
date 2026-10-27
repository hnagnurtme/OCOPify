import { useTranslation } from 'react-i18next';

import { formatCount, formatPercent, share } from '@/features/vendor-dashboard/format';
import type { VendorOrderStats } from '@/features/vendor-orders';
import { Card, ProgressBar, Skeleton } from '@/shared/ui';

export interface HealthWidgetProps {
  stats: VendorOrderStats | undefined;
  isLoading: boolean;
}

interface HealthRow {
  id: string;
  label: string;
  done: number;
  total: number;
  /** `true` turns the fill to the warning tone — used for the bar read backwards. */
  isAdverse: boolean;
}

/** Above this share of cancellations the bar turns to the warning tone. */
const CANCELLATION_ALARM = 0.1;

/**
 * `Health-Widget` of Figma `200:13299`, built from `GET /vendor/orders/stats`
 * alone.
 *
 * Three measures, not the four the drawing suggests: the average review score
 * has no source among the four endpoints this screen is allowed to call, and
 * `plan/08` §4.3 is explicit that a block without data is dropped rather than
 * given an endpoint of its own (DR-0039).
 *
 * Each row prints the ratio as a number beside the bar: a bar alone says "a
 * bit more than half" and a cooperative reconciling its week needs the count.
 */
export function HealthWidget({ stats, isLoading }: HealthWidgetProps) {
  const { t, i18n } = useTranslation('vendorDashboard');

  if (isLoading && stats === undefined) {
    return (
      <Card className="flex flex-col gap-4">
        <h2 className="text-heading text-foreground">{t('health.title')}</h2>
        <Skeleton className="h-32 w-full" />
      </Card>
    );
  }

  const byStatus = stats?.byStatus;
  const total = stats?.total ?? 0;
  const awaiting = byStatus?.AWAITING_CONFIRMATION ?? 0;
  const overdue = Math.min(stats?.overdueConfirmationCount ?? 0, awaiting);

  const rows: HealthRow[] = [
    {
      id: 'onTime',
      label: t('health.onTime'),
      done: awaiting - overdue,
      total: awaiting,
      isAdverse: false,
    },
    {
      id: 'fulfilment',
      label: t('health.fulfilment'),
      done: (byStatus?.DELIVERED ?? 0) + (byStatus?.COMPLETED ?? 0),
      total,
      isAdverse: false,
    },
    {
      id: 'cancellation',
      label: t('health.cancellation'),
      done: byStatus?.CANCELLED ?? 0,
      total,
      isAdverse: true,
    },
  ];

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground">{t('health.title')}</h2>
        <p className="text-muted-foreground text-label">{t('health.subtitle')}</p>
      </div>

      {total === 0 ? (
        <p className="text-muted-foreground text-body py-6 text-center">{t('health.empty')}</p>
      ) : (
        rows.map((row) => {
          const ratio = share(row.done, row.total);

          return (
            <div key={row.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-foreground text-body">{row.label}</span>
                <span className="text-foreground text-body font-semibold tabular-nums">
                  {row.total === 0 ? '—' : formatPercent(i18n.language, ratio)}
                </span>
              </div>
              <ProgressBar
                label={row.label}
                value={row.done}
                total={row.total}
                isOverdue={row.isAdverse && ratio >= CANCELLATION_ALARM}
              />
              <span className="text-muted-foreground text-caption tabular-nums">
                {t('health.ratio', {
                  done: formatCount(i18n.language, row.done),
                  total: formatCount(i18n.language, row.total),
                })}
              </span>
            </div>
          );
        })
      )}
    </Card>
  );
}
