import { useTranslation } from 'react-i18next';

import { useDisputeSummary } from '@/features/disputes/api/use-dispute-summary';
import { DisputeKpiGrid } from '@/features/disputes/components/dispute-kpi-grid';
import { DisputeQueueCard } from '@/features/disputes/components/dispute-queue-card';
import { Alert, Button, PageHeader, PageShell } from '@/shared/ui';

/**
 * "Tổng quan" of the Cán bộ Phân xử — `/disputes`, Figma `314:19044`
 * (DR-0046). Three tiles, then the "Cần xử lý" card.
 *
 * Figma's "Tháng này" control is dropped: every number here is "now", not a
 * period. No title: the shell prints the `h1` from the nav entry.
 */
export function DisputeOverviewPage() {
  const { t } = useTranslation('disputes');
  const summary = useDisputeSummary();

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('overview.subtitle')} />}>
      {summary.isError ? (
        <Alert
          tone="danger"
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void summary.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          }
        >
          <p>{t('overview.loadFailed')}</p>
        </Alert>
      ) : null}

      <DisputeKpiGrid summary={summary.data} isLoading={summary.isPending} />
      {summary.isError ? null : (
        <DisputeQueueCard summary={summary.data} isLoading={summary.isPending} />
      )}
    </PageShell>
  );
}
