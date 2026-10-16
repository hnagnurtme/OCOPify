import { AlarmClock, CheckCheck, Inbox } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { QueueStats } from '@/features/compliance-review/api/use-queue-stats';
import { Alert, Button, Card, Skeleton } from '@/shared/ui';

export interface QueueStatsBarProps {
  stats: QueueStats | undefined;
  isPending: boolean;
  /** True while the queue is already narrowed to the overdue hồ sơ. */
  isOverdueFilterOn: boolean;
  onShowOverdue: () => void;
}

/**
 * The warning strip and the three tiles above the queue (Figma `504:50363`).
 *
 * The strip is not decoration: a breached SLA is the one thing a reviewer must
 * not have to find by scrolling, and the button on it is the shortest path from
 * "two are late" to the two rows themselves.
 */
export function QueueStatsBar({
  stats,
  isPending,
  isOverdueFilterOn,
  onShowOverdue,
}: QueueStatsBarProps) {
  const { t } = useTranslation('compliance');

  if (isPending || stats === undefined) {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
    );
  }

  const tiles = [
    {
      id: 'awaitingReview',
      icon: Inbox,
      label: t('stats.awaitingReview'),
      value: stats.awaitingReview,
      tone: 'default' as const,
    },
    {
      id: 'overdue',
      icon: AlarmClock,
      label: t('stats.overdue'),
      value: stats.overdue,
      tone: stats.overdue > 0 ? ('danger' as const) : ('default' as const),
    },
    {
      id: 'decidedToday',
      icon: CheckCheck,
      label: t('stats.decidedToday'),
      value: stats.decidedToday,
      tone: 'default' as const,
    },
  ];

  return (
    <div className="space-y-3">
      {stats.overdue > 0 && !isOverdueFilterOn ? (
        <Alert tone="danger" className="flex flex-wrap items-center justify-between gap-2">
          <span>{t('stats.overdueBanner', { count: stats.overdue })}</span>
          <Button size="sm" variant="destructive" onClick={onShowOverdue}>
            {t('stats.showOverdue')}
          </Button>
        </Alert>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        {tiles.map((tile) => (
          <Card
            key={tile.id}
            className={tile.tone === 'danger' ? 'border-destructive bg-destructive-light' : ''}
          >
            <div className="flex items-center gap-3">
              <tile.icon
                aria-hidden="true"
                className={
                  tile.tone === 'danger'
                    ? 'text-destructive size-5'
                    : 'text-muted-foreground size-5'
                }
              />
              <div>
                <p className="text-caption text-muted-foreground">{tile.label}</p>
                {/* `tabular-nums` so the three tiles do not jitter as the
                    numbers change width (rule 11 §C2). */}
                <p className="text-title text-foreground tabular-nums">{tile.value}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
