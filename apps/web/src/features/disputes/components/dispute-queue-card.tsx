import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { DISPUTE_LINKS } from '@/features/disputes/endpoints';
import { formatAmount, formatCount } from '@/features/disputes/format';
import type { DisputeSummary } from '@/features/disputes/types';
import { Alert, Card, Skeleton, buttonVariants } from '@/shared/ui';

export interface DisputeQueueCardProps {
  summary: DisputeSummary | undefined;
  isLoading: boolean;
}

/**
 * "Cần xử lý" (Figma `397:18980`). Only the small-claim row is drawn, without
 * its "tự động hoàn tiền sau 2 giờ" line: the auto-refund job does not exist
 * yet (Q51, Pha 4f). The "bưu tá chậm thu hồi quá 48h" row needs carrier call
 * logs (Pha 3f) and is left out — TODO(plan10-3f).
 */
export function DisputeQueueCard({ summary, isLoading }: DisputeQueueCardProps) {
  const { t, i18n } = useTranslation('disputes');
  const language = i18n.language;

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground uppercase">{t('overview.queue.title')}</h2>
        <p className="text-muted-foreground text-label">{t('overview.queue.subtitle')}</p>
      </div>

      {isLoading || summary === undefined ? (
        <div aria-busy="true">
          <Skeleton className="h-14 w-full" />
        </div>
      ) : summary.smallClaimsOpen === 0 ? (
        <Alert tone="success">{t('overview.queue.empty')}</Alert>
      ) : (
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
          <p>{t('overview.queue.smallClaims.detail')}</p>
        </Alert>
      )}
    </Card>
  );
}
