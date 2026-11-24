import { useTranslation } from 'react-i18next';

import { useDisputeCases } from '@/features/disputes/api/use-dispute-cases';
import { useDecideDispute } from '@/features/disputes/api/use-dispute-decision';
import { CaseEvidenceCard } from '@/features/disputes/components/case-evidence-card';
import { CASE_PAGE_SIZE, CaseTable } from '@/features/disputes/components/case-table';
import { CaseVerdictCard } from '@/features/disputes/components/case-verdict-card';
import { useQueueParams } from '@/features/disputes/hooks/use-queue-params';
import { DISPUTE_STATUSES, type DisputeDecision } from '@/features/disputes/types';
import { PageHeader, PageShell, useToast } from '@/shared/ui';

/**
 * "Giải quyết tranh chấp" — `/disputes/cases`, Figma `395:16902` (DR-0046).
 *
 * The case table on top (the queue by default, any status through the
 * filter); below it, the selected case's evidence on the left and the verdict
 * tools on the right. With no `?case=` the first row of the page is shown, so
 * the panels are never empty while a case is waiting. A decision moves the
 * case out of the queue, so the selection moves on to the next row by itself.
 */
export function DisputeCasesPage() {
  const { t } = useTranslation('disputes');
  const { showToast } = useToast();
  const { q, status, page, selectedId, setSearch, setStatus, setPage, linkTo, clearSelection } =
    useQueueParams(DISPUTE_STATUSES, 'case');

  const cases = useDisputeCases({
    q: q === '' ? undefined : q,
    status,
    page,
    limit: CASE_PAGE_SIZE,
  });
  const decide = useDecideDispute();

  const rows = cases.data?.items ?? [];
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
  const pendingDecision: DisputeDecision | null =
    decide.isPending && decide.variables.id === selected?.id ? decide.variables.decision : null;

  function submit(decision: DisputeDecision, notes: string, approvedAmountMinor?: number) {
    if (selected === undefined) return;
    const code = selected.subOrder.code;
    decide.mutate(
      { id: selected.id, decision, notes, approvedAmountMinor },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t(`cases.toast.${decision}`, { code }) });
          clearSelection();
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('cases.subtitle')} />}>
      <CaseTable
        query={cases}
        search={q}
        status={status}
        selectedId={selected?.id ?? null}
        onSearchChange={setSearch}
        onStatusChange={setStatus}
        onPageChange={setPage}
        linkToCase={linkTo}
      />

      {selected === undefined ? null : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <CaseEvidenceCard dispute={selected} />
          <CaseVerdictCard
            key={selected.id}
            dispute={selected}
            pendingDecision={pendingDecision}
            onDecide={submit}
          />
        </div>
      )}
    </PageShell>
  );
}
