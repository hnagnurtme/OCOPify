import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router-dom';

import { useRtoAssessment } from '@/features/disputes/api/use-rto-assessment';
import { useAssessRto } from '@/features/disputes/api/use-rto-assessment-decision';
import { RtoCallLogCard } from '@/features/disputes/components/rto-call-log-card';
import { RTO_STATUS_TONE } from '@/features/disputes/components/rto-table';
import { RtoVerdictCard } from '@/features/disputes/components/rto-verdict-card';
import { DISPUTE_LINKS } from '@/features/disputes/endpoints';
import type { RtoVerdict } from '@/features/disputes/types';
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
 * One returned parcel — `/disputes/returns/:parcelId` (DR-0046): the courier's
 * call log and the customer's report on the left, the fee verdict on the
 * right. A verdict keeps the officer here, where the parcel shows its outcome.
 */
export function DisputeReturnDetailPage() {
  const { t } = useTranslation('disputes');
  const { parcelId = '' } = useParams<{ parcelId: string }>();
  const { search } = useLocation();
  const { showToast } = useToast();
  const query = useRtoAssessment(parcelId);
  const assess = useAssessRto();
  const parcel = query.data;
  const isMissing = query.error?.status === 404;

  function submit(verdict: RtoVerdict) {
    if (parcel === undefined) return;
    const code = parcel.shipment.trackingCode;
    assess.mutate(
      { id: parcel.id, verdict },
      {
        onSuccess: () => {
          showToast({ type: 'success', message: t(`returns.toast.${verdict}`, { code }) });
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
            parcel === undefined
              ? t('returns.detail.title')
              : t('returns.detail.titleWithCode', { code: parcel.shipment.trackingCode })
          }
          {...(parcel === undefined
            ? {}
            : {
                subtitle: [
                  t('returns.detail.order', { code: parcel.subOrder.code }),
                  parcel.customer.fullName,
                  parcel.vendor.name,
                  ...(parcel.declaredReason === null
                    ? []
                    : [
                        t('returns.reasonWithCalls', {
                          reason: parcel.declaredReason,
                          count: parcel.deliveryAttempts,
                        }),
                      ]),
                ].join(' · '),
                titleAdornment: (
                  <OpsStatusBadge
                    tone={RTO_STATUS_TONE[parcel.status]}
                    label={t(`returns.status.${parcel.status}`)}
                  />
                ),
              })}
          actions={
            <Link to={`${DISPUTE_LINKS.RETURNS}${search}`} className={cn(TEXT_LINK, 'text-label')}>
              {t('returns.detail.back')}
            </Link>
          }
        />
      }
    >
      {query.isPending ? (
        <div role="status" aria-busy="true" className="grid gap-4 lg:grid-cols-2">
          <span className="sr-only">{t('returns.detail.loading')}</span>
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : parcel === undefined ? (
        <ErrorState
          isInline
          title={isMissing ? t('returns.detail.notFound') : t('returns.detail.loadFailed')}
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
          <RtoCallLogCard assessment={parcel} />
          <RtoVerdictCard
            key={parcel.id}
            assessment={parcel}
            pendingVerdict={assess.isPending ? assess.variables.verdict : null}
            onAssess={submit}
          />
        </div>
      )}
    </PageShell>
  );
}
