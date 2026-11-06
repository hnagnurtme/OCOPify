import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { FINANCE_LINKS } from '@/features/finance/endpoints';
import { formatCount } from '@/features/finance/format';
import type { FinanceSummary } from '@/features/finance/types';
import { Alert, Card, Skeleton, buttonVariants, type AlertTone } from '@/shared/ui';

export interface FinanceQueueCardProps {
  queue: FinanceSummary['queue'] | undefined;
  isLoading: boolean;
}

interface QueueRow {
  id: string;
  tone: AlertTone;
  title: string;
  detail: string;
  actionLabel: string;
  to: string;
}

/**
 * "Nghiệp vụ cần xử lý" (Figma `287:12532`). Two rows, each left out when
 * nothing waits. Figma's "sắp vi phạm SLA 48h" is not claimed: no document
 * defines a refund SLA, so the row counts open refunds only
 * (`TODO(plan10-finance-refund-sla)`, DR-0045 Lệch).
 */
export function FinanceQueueCard({ queue, isLoading }: FinanceQueueCardProps) {
  const { t, i18n } = useTranslation('finance');
  const language = i18n.language;

  const rows: QueueRow[] = [];
  if (queue !== undefined && queue.openRefundCount > 0) {
    rows.push({
      id: 'refunds',
      tone: 'warning',
      title: t('overview.queue.refunds.title', {
        count: queue.openRefundCount,
        formatted: formatCount(language, queue.openRefundCount),
      }),
      detail: t('overview.queue.refunds.detail'),
      actionLabel: t('overview.queue.refunds.action'),
      to: FINANCE_LINKS.OPEN_REFUNDS,
    });
  }
  if (queue !== undefined && queue.vendorsMissingTaxIdCount > 0) {
    rows.push({
      id: 'tax',
      tone: 'danger',
      title: t('overview.queue.tax.title', {
        count: queue.vendorsMissingTaxIdCount,
        formatted: formatCount(language, queue.vendorsMissingTaxIdCount),
      }),
      detail: t('overview.queue.tax.detail'),
      actionLabel: t('overview.queue.tax.action'),
      to: FINANCE_LINKS.TAX,
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground">{t('overview.queue.title')}</h2>
        <p className="text-muted-foreground text-label">{t('overview.queue.subtitle')}</p>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <Alert tone="success">{t('overview.queue.empty')}</Alert>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.id}>
              <Alert
                tone={row.tone}
                title={row.title}
                action={
                  <Link
                    to={row.to}
                    className={buttonVariants({
                      size: 'sm',
                      variant: row.tone === 'danger' ? 'destructive' : 'primary',
                    })}
                  >
                    {row.actionLabel}
                  </Link>
                }
              >
                <p>{row.detail}</p>
              </Alert>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
