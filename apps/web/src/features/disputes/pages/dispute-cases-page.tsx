import { useTranslation } from 'react-i18next';

import { useDisputeCases } from '@/features/disputes/api/use-dispute-cases';
import { useDecideDispute } from '@/features/disputes/api/use-dispute-decision';
import { CaseEvidenceCard } from '@/features/disputes/components/case-evidence-card';
import { CASE_PAGE_SIZE, CaseTable } from '@/features/disputes/components/case-table';
import { CaseVerdictCard } from '@/features/disputes/components/case-verdict-card';
import { useCaseParams } from '@/features/disputes/hooks/use-case-params';
import type { DisputeDecision } from '@/features/disputes/types';
import { PageHeader, PageShell, useToast } from '@/shared/ui';

/** Q51 small-claim ceiling, mirrored from `disputes/summary` for the assessment box. */
const SMALL_CLAIM_THRESHOLD_MINOR = 150_000;

/**
 * "Giải quyết tranh chấp" — `/disputes/cases`, Figma `395:16902` (DR-0046).
 *
 * The open-case table on top; below it, the selected case's evidence on the
 * left and the verdict tools on the right. With no `?case=` the first row of
 * the page is shown, so the panels are never empty while a case is waiting.
 * A decision removes the case from the open list, so the selection moves on
 * to the next row by itself.
 */
export function DisputeCasesPage() {
  const { t } = useTranslation('disputes');
  const { showToast } = useToast();
  const { q, page, selectedId, setSearch, setPage, linkToCase, clearSelection } = useCaseParams();

  const cases = useDisputeCases({ q: q === '' ? undefined : q, page, limit: CASE_PAGE_SIZE });
  const decide = useDecideDispute();

  const rows = cases.data?.items ?? [];
  const selected = rows.find((row) => row.id === selectedId) ?? rows[0];
  const pendingDecision: DisputeDecision | null =
    decide.isPending && decide.variables.id === selected?.id ? decide.variables.decision : null;

  function submit(decision: DisputeDecision, notes: string) {
    if (selected === undefined) return;
    const code = selected.subOrder?.code ?? selected.orderCode;
    decide.mutate(
      { id: selected.id, decision, notes },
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
        selectedId={selected?.id ?? null}
        onSearchChange={setSearch}
        onPageChange={setPage}
        linkToCase={linkToCase}
      />

      {selected === undefined ? null : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <CaseEvidenceCard dispute={selected} />
          <CaseVerdictCard
            key={selected.id}
            dispute={selected}
            smallClaimThresholdMinor={SMALL_CLAIM_THRESHOLD_MINOR}
            pendingDecision={pendingDecision}
            onDecide={submit}
          />
        </div>
      )}
    </PageShell>
  );
}
