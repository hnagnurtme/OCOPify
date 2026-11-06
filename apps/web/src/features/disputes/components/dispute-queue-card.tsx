import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { DISPUTE_LINKS } from '@/features/disputes/endpoints';
import { formatAmount, formatCount, formatDateTime } from '@/features/disputes/format';
import type { DisputeSummary } from '@/features/disputes/types';
import { Alert, Card, Skeleton, buttonVariants } from '@/shared/ui';

export interface DisputeQueueCardProps {
  summary: DisputeSummary | undefined;
  isLoading: boolean;
}

/**
 * "Cần xử lý" (Figma `397:18980`). Two rows, each shown only when it has
 * cases:
 *
 * 1. small claims (≤ 150.000đ) waiting — with the Q51 promise "tự động hoàn
 *    tiền sau 2 giờ" now that `DisputesJob` keeps it, and the earliest time;
 * 2. return waybills still waiting for pick-up 48 hours after the decision
 *    ("bưu tá chậm thu hồi"), linking to the RETRIEVING cases.
 */
export function DisputeQueueCard({ summary, isLoading }: DisputeQueueCardProps) {
  const { t, i18n } = useTranslation('disputes');
  const language = i18n.language;

  if (isLoading || summary === undefined) {
    return (
      <Card className="flex flex-col gap-4">
        <QueueHeader />
        <div aria-busy="true">
          <Skeleton className="h-14 w-full" />
        </div>
      </Card>
    );
  }

  const hasSmallClaims = summary.smallClaimsOpen > 0;
  const hasOverdue = summary.overdueRetrievals > 0;

  return (
    <Card className="flex flex-col gap-4">
      <QueueHeader />

      {!hasSmallClaims && !hasOverdue ? (
        <Alert tone="success">{t('overview.queue.empty')}</Alert>
      ) : null}

      {hasSmallClaims ? (
        <Alert
          tone="danger"
          title={t('overview.queue.smallClaims.title', {
            count: summary.smallClaimsOpen,
            formatted: formatCount(language, summary.smallClaimsOpen),
            threshold: formatAmount(language, summary.smallClaimThresholdMinor),
          })}
          action={
            <Link
              to={DISPUTE_LINKS.CASES}
              className={buttonVariants({ size: 'sm', variant: 'destructive' })}
            >
              {t('overview.queue.smallClaims.action')}
            </Link>
          }
        >
          <p>
            {summary.autoResolve.pending > 0 && summary.autoResolve.nextAt !== null
              ? t('overview.queue.smallClaims.autoResolve', {
                  count: summary.autoResolve.pending,
                  formatted: formatCount(language, summary.autoResolve.pending),
                  at: formatDateTime(language, summary.autoResolve.nextAt),
                })
              : t('overview.queue.smallClaims.detail')}
          </p>
        </Alert>
      ) : null}

      {hasOverdue ? (
        <Alert
          tone="warning"
          title={t('overview.queue.overdue.title', {
            count: summary.overdueRetrievals,
            formatted: formatCount(language, summary.overdueRetrievals),
          })}
          action={
            <Link
              to={DISPUTE_LINKS.RETRIEVING}
              className={buttonVariants({ size: 'sm', variant: 'outline' })}
            >
              {t('overview.queue.overdue.action')}
            </Link>
          }
        >
          <p>{t('overview.queue.overdue.detail')}</p>
        </Alert>
      ) : null}
    </Card>
  );
}

function QueueHeader() {
  const { t } = useTranslation('disputes');
  return (
    <div>
      <h2 className="text-heading text-foreground font-semibold">{t('overview.queue.title')}</h2>
      <p className="text-muted-foreground text-label">{t('overview.queue.subtitle')}</p>
    </div>
  );
}
