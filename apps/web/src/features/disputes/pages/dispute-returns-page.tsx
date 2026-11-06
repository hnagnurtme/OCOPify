import { useTranslation } from 'react-i18next';

import { useAssessRto } from '@/features/disputes/api/use-rto-assessment-decision';
import { useRtoAssessments } from '@/features/disputes/api/use-rto-assessments';
import { RtoCallLogCard } from '@/features/disputes/components/rto-call-log-card';
import { RTO_PAGE_SIZE, RtoTable } from '@/features/disputes/components/rto-table';
import { RtoVerdictCard } from '@/features/disputes/components/rto-verdict-card';
import { useQueueParams } from '@/features/disputes/hooks/use-queue-params';
import { RTO_STATUSES, type RtoVerdict } from '@/features/disputes/types';
import { PageHeader, PageShell, useToast } from '@/shared/ui';

/**
 * "Thẩm định chuyển hoàn" — `/disputes/returns`, Figma `395:17071`
 * (plan/10 §2.3, DR-0046 §6). The returned parcels on top; below, the
 * selected parcel's courier call log and customer report on the left, and
 * the fee verdict on the right. Figma's "Tháng này" control is dropped: this
 * is a queue, not a period.
 */
export function DisputeReturnsPage() {
  const { t } = useTranslation('disputes');
  const { showToast } = useToast();
  const { q, status, page, selectedId, setSearch, setStatus, setPage, linkTo, clearSelection } =
    useQueueParams(RTO_STATUSES, 'parcel');

  const returns = useRtoAssessments({
    q: q === '' ? undefined : q,
    status,
    page,
    limit: RTO_PAGE_SIZE,
  });
  const assess = useAssessRto();

  const rows = returns.data?.items ?? [];
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
  const pendingVerdict: RtoVerdict | null =
    assess.isPending && assess.variables.id === selected?.id ? assess.variables.verdict : null;

  function submit(verdict: RtoVerdict) {
    if (selected === undefined) return;
    const code = selected.shipment.trackingCode;
    assess.mutate(
      { id: selected.id, verdict },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t(`returns.toast.${verdict}`, { code }) });
          clearSelection();
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('returns.subtitle')} />}>
      <RtoTable
        query={returns}
        search={q}
        status={status}
        selectedId={selected?.id ?? null}
        onSearchChange={setSearch}
        onStatusChange={setStatus}
        onPageChange={setPage}
        linkTo={linkTo}
      />

      {selected === undefined ? null : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <RtoCallLogCard assessment={selected} />
          <RtoVerdictCard
            key={selected.id}
            assessment={selected}
            pendingVerdict={pendingVerdict}
            onAssess={submit}
          />
        </div>
      )}
    </PageShell>
  );
}
