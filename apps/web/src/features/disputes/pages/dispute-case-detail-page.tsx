import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';

import { useDisputeCase } from '@/features/disputes/api/use-dispute-case';
import { useDecideDispute } from '@/features/disputes/api/use-dispute-decision';
import { CaseEvidenceCard } from '@/features/disputes/components/case-evidence-card';
import { DISPUTE_STATUS_TONE } from '@/features/disputes/components/case-table';
import { CaseVerdictCard } from '@/features/disputes/components/case-verdict-card';
import { DISPUTE_LINKS } from '@/features/disputes/endpoints';
import { formatAmount } from '@/features/disputes/format';
import type { DisputeDecision } from '@/features/disputes/types';
import { cn } from '@/lib/utils';
import { OpsStatusBadge } from '@/shared/components';
import {
  Button,
  ErrorState,
  PageHeader,
  PageShell,
  Skeleton,
  TEXT_LINK,
  useToast,
} from '@/shared/ui';

/**
 * One complaint — `/disputes/cases/:caseId` (DR-0046): evidence on the left,
 * the verdict tools on the right. A decision keeps the officer here, where the
 * case turns read-only and shows what was decided.
 */
export function DisputeCaseDetailPage() {
  const { t, i18n } = useTranslation('disputes');
  const { caseId = '' } = useParams<{ caseId: string }>();
  const { search } = useLocation();
  const { showToast } = useToast();
  const query = useDisputeCase(caseId);
  const decide = useDecideDispute();
  const dispute = query.data;
  const isMissing = query.error?.status === 404;

  function submit(decision: DisputeDecision, notes: string, approvedAmountMinor?: number) {
    if (dispute === undefined) return;
    const code = dispute.subOrder.code;
    decide.mutate(
      { id: dispute.id, decision, notes, approvedAmountMinor },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t(`cases.toast.${decision}`, { code }) });
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={
            dispute === undefined
              ? t('cases.detail.title')
              : t('cases.detail.titleWithCode', { code: dispute.subOrder.code })
          }
          {...(dispute === undefined
            ? {}
            : {
                subtitle: t('cases.detail.subtitle', {
                  customer: dispute.customer.fullName,
                  vendor: dispute.vendor.name,
                  reason: t(`cases.reason.${dispute.reasonCode}`),
                  amount: formatAmount(i18n.language, dispute.claimedAmountMinor),
                }),
                titleAdornment: (
                  <OpsStatusBadge
                    variant={dispute.status === 'PENDING' ? 'solid' : 'status'}
                    tone={DISPUTE_STATUS_TONE[dispute.status]}
                    label={t(`cases.status.${dispute.status}`)}
                  />
                ),
              })}
          actions={
            <Link to={`${DISPUTE_LINKS.CASES}${search}`} className={cn(TEXT_LINK, 'text-label')}>
              {t('cases.detail.back')}
            </Link>
          }
        />
      }
    >
      {query.isPending ? (
        <div role="status" aria-busy="true" className="grid gap-4 lg:grid-cols-2">
          <span className="sr-only">{t('cases.detail.loading')}</span>
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : dispute === undefined ? (
        <ErrorState
          isInline
          title={isMissing ? t('cases.detail.notFound') : t('cases.detail.loadFailed')}
          action={
            isMissing ? undefined : (
              <Button
                variant="outline"
                onClick={() => {
                  void query.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            )
          }
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <CaseEvidenceCard dispute={dispute} />
          <CaseVerdictCard
            key={dispute.id}
            dispute={dispute}
            pendingDecision={decide.isPending ? decide.variables.decision : null}
            onDecide={submit}
          />
        </div>
      )}
    </PageShell>
  );
}
