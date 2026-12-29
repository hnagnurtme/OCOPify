import { useTranslation } from 'react-i18next';
import { Navigate, useLocation } from 'react-router-dom';

import { useDisputeCases } from '@/features/disputes/api/use-dispute-cases';
import { CASE_PAGE_SIZE, CaseTable } from '@/features/disputes/components/case-table';
import { DISPUTE_LINKS } from '@/features/disputes/endpoints';
import { useQueueParams } from '@/features/disputes/hooks/use-queue-params';
import { DISPUTE_STATUSES } from '@/features/disputes/types';
import { PageHeader, PageShell } from '@/shared/ui';

/**
 * "Giải quyết tranh chấp" — `/disputes/cases`, Figma `395:16902` (DR-0046).
 *
 * The case table alone: the queue by default, any status through the filter.
 * Evidence and verdict are on the case's own page. Its link carries this
 * page's filters, so "back" returns to the same list. `?case=` is how one case
 * was linked before it had a page, and still leads there.
 */
export function DisputeCasesPage() {
  const { t } = useTranslation('disputes');
  const { search } = useLocation();
  const { q, status, page, selectedId, setSearch, setStatus, setPage } = useQueueParams(
    DISPUTE_STATUSES,
    'case',
  );

  const cases = useDisputeCases({
    q: q === '' ? undefined : q,
    status,
    page,
    limit: CASE_PAGE_SIZE,
  });

  if (selectedId !== null) {
    return <Navigate to={`${DISPUTE_LINKS.CASES}/${encodeURIComponent(selectedId)}`} replace />;
  }

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('cases.subtitle')} />}>
      <CaseTable
        query={cases}
        search={q}
        status={status}
        onSearchChange={setSearch}
        onStatusChange={setStatus}
        onPageChange={setPage}
        linkToCase={(id) => `${DISPUTE_LINKS.CASES}/${id}${search}`}
      />
    </PageShell>
  );
}
