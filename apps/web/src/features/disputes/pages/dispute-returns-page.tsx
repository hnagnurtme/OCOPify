import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';

import { useRtoAssessments } from '@/features/disputes/api/use-rto-assessments';
import { RTO_PAGE_SIZE, RtoTable } from '@/features/disputes/components/rto-table';
import { DISPUTE_LINKS } from '@/features/disputes/endpoints';
import { useQueueParams } from '@/features/disputes/hooks/use-queue-params';
import { RTO_STATUSES } from '@/features/disputes/types';
import { PageHeader, PageShell } from '@/shared/ui';

/**
 * "Thẩm định chuyển hoàn" — `/disputes/returns`, Figma `395:17071`
 * (plan/10 §2.3, DR-0046 §6). The returned parcels alone; the call log and the
 * fee verdict are on the parcel's own page, like a complaint's. Figma's "Tháng
 * này" control is dropped: this is a queue, not a period. `?parcel=` is how
 * one parcel was linked before it had a page, and still leads there.
 */
export function DisputeReturnsPage() {
  const { t } = useTranslation('disputes');
  const { search } = useLocation();
  const { q, status, page, selectedId, setSearch, setStatus, setPage } = useQueueParams(
    RTO_STATUSES,
    'parcel',
  );

  const returns = useRtoAssessments({
    q: q === '' ? undefined : q,
    status,
    page,
    limit: RTO_PAGE_SIZE,
  });

  if (selectedId !== null) {
    return <Navigate to={`${DISPUTE_LINKS.RETURNS}/${encodeURIComponent(selectedId)}`} replace />;
  }

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('returns.subtitle')} />}>
      <RtoTable
        query={returns}
        search={q}
        status={status}
        onSearchChange={setSearch}
        onStatusChange={setStatus}
        onPageChange={setPage}
        linkTo={(id) => `${DISPUTE_LINKS.RETURNS}/${id}${search}`}
      />
    </PageShell>
  );
}
