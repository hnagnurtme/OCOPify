import { useTranslation } from 'react-i18next';

import { formatCount, formatPercent, share } from '@/features/vendor-dashboard/format';
import type { VendorOrderStats } from '@/features/vendor-orders';
import { Card, Skeleton } from '@/shared/ui';

export interface HealthWidgetProps {
  stats: VendorOrderStats | undefined;
  isLoading: boolean;
}

interface HealthRow {
  id: string;
  label: string;
  done: number;
  total: number;
  /** `true` reads the ratio backwards: a high share is the bad outcome. */
  isAdverse: boolean;
}

/** Above this share of cancellations the figure turns to the warning tone. */
const CANCELLATION_ALARM = 0.1;

/**
 * `Health-Widget` of Figma `200:13299` — "Chỉ số vận hành HTX": a list of
 * label on the left, figure on the right, nothing between them. The drawing
 * carries no progress bars, so neither does this: at 340px a bar under every
 * row makes the card twice as tall and says less than the number does.
 *
 * Three measures, not the four the drawing lists: message response rate and
 * average response time have no source among the four endpoints this screen
 * may call, and `plan/08` §4.3 is explicit that a block without data is
 * dropped rather than given an endpoint of its own (DR-0039).
 *
 * The count stays beside the percentage: "98%" of four orders and of four
 * hundred are different facts, and the cooperative reconciling its week needs
 * the second number.
 */
export function HealthWidget({ stats, isLoading }: HealthWidgetProps) {
  const { t, i18n } = useTranslation('vendorDashboard');

  if (isLoading && stats === undefined) {
    return (
      <Card className="flex flex-col gap-4 p-5">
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
    <Card className="flex flex-col gap-4 p-5">
      <div>
        <h2 className="text-heading text-foreground">{t('health.title')}</h2>
        <p className="text-muted-foreground text-label">{t('health.subtitle')}</p>
      </div>

      {total === 0 ? (
        <p className="text-muted-foreground text-body py-6 text-center">{t('health.empty')}</p>
      ) : (
        <dl className="flex flex-col gap-3">
          {rows.map((row) => {
            const ratio = share(row.done, row.total);
            const isAlarming = row.isAdverse && ratio >= CANCELLATION_ALARM;

            return (
              <div key={row.id} className="flex items-baseline justify-between gap-3">
                <dt className="text-foreground-secondary text-body">{row.label}</dt>
                <dd className="flex items-baseline gap-2 text-right">
                  <span className="text-muted-foreground text-caption normal-case tabular-nums">
                    {t('health.ratio', {
                      done: formatCount(i18n.language, row.done),
                      total: formatCount(i18n.language, row.total),
                    })}
                  </span>
                  <span
                    className={
                      isAlarming
                        ? 'text-warning text-body font-bold tabular-nums'
                        : 'text-primary text-body font-bold tabular-nums'
                    }
                  >
                    {row.total === 0 ? '—' : formatPercent(i18n.language, ratio)}
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>
      )}
    </Card>
  );
}
