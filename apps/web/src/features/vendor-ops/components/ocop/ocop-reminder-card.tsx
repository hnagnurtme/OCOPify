import { useTranslation } from 'react-i18next';

import { formatDate } from '@/features/vendor-ops/format';
import { Card } from '@/shared/ui';

const MILESTONES = [90, 60, 30] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface OcopReminderCardProps {
  /** The certificate whose countdown the card shows. */
  expiresAt: string;
  now: Date;
}

/**
 * Figma `497:42702`: the 90 / 60 / 30 day milestones before the expiry.
 *
 * It states dates, not deliveries. The API has no record of a reminder having
 * gone out, so the card says which milestone has passed and which is next, and
 * leaves the "Đã gửi" and the channel chips of the drawing out (DR-0054 Q2).
 */
export function OcopReminderCard({ expiresAt, now }: OcopReminderCardProps) {
  const { t, i18n } = useTranslation('vendorOps');
  const expiry = new Date(expiresAt).getTime();

  const milestones = MILESTONES.map((days) => ({
    days,
    at: expiry - days * DAY_MS,
  }));
  const passed = milestones.filter((milestone) => milestone.at <= now.getTime());
  const activeDays = passed.at(-1)?.days;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-foreground text-heading">{t('ocop.reminders.title')}</h2>
        <p className="text-muted-foreground text-caption">{t('ocop.reminders.subtitle')}</p>
      </div>

      <ol className="flex flex-col gap-4">
        {milestones.map((milestone) => {
          const isPassed = milestone.at <= now.getTime();
          const isActive = milestone.days === activeDays;
          const date = formatDate(i18n.language, new Date(milestone.at).toISOString()) ?? '';
          const badgeTone = isActive
            ? 'bg-warning-light text-warning'
            : isPassed
              ? 'bg-primary-light text-primary'
              : 'bg-info-light text-info';

          return (
            <li key={milestone.days} className="flex items-start gap-3">
              <span
                className={`${badgeTone} text-label rounded-pill flex size-10 shrink-0 items-center justify-center font-bold`}
              >
                {milestone.days}
              </span>
              <div className="flex flex-col">
                <span className="text-foreground text-label font-semibold">
                  {t('ocop.reminders.before', { count: milestone.days })}
                </span>
                <span className="text-muted-foreground text-caption">
                  {isActive
                    ? t('ocop.reminders.active', { date })
                    : isPassed
                      ? t('ocop.reminders.passed', { date })
                      : t('ocop.reminders.upcoming', { date })}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
