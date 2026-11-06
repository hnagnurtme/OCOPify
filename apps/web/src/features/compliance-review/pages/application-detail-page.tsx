import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';

import { ApplicationStatusBadge } from '@/entities/vendor-application';
import { useApplicationDetail } from '@/features/compliance-review/api/use-application-detail';
import { useAcceptApplication } from '@/features/compliance-review/api/use-review-actions';
import { ApplicationFormView } from '@/features/compliance-review/components/application-form-view';
import { EventTimeline } from '@/features/compliance-review/components/event-timeline';
import { RejectModal } from '@/features/compliance-review/components/reject-modal';
import { RevisionModal } from '@/features/compliance-review/components/revision-modal';
import { applicationCode } from '@/features/compliance-review/format';
import { slaState } from '@/features/compliance-review/sla';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  PageHeader,
  PageLoader,
} from '@/shared/ui';
import { useToast } from '@/shared/ui';

/**
 * One hồ sơ, and the three decisions a reviewer can take on it.
 *
 * The event log is on the page rather than behind a tab: "who was slow" is a
 * question this page has to answer, and a timeline behind a click answers only
 * "who acted last".
 */
export function ApplicationDetailPage() {
  const { t, i18n } = useTranslation('compliance');
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const { data: application, isPending, isError, refetch } = useApplicationDetail(id);
  const accept = useAcceptApplication(id);

  const [openModal, setOpenModal] = useState<'reject' | 'revision' | 'accept' | null>(null);

  if (isPending) return <PageLoader />;
  if (isError) {
    return (
      <ErrorState
        title={t('loadFailed')}
        action={
          <Button
            onClick={() => {
              void refetch();
            }}
          >
            {t('reload')}
          </Button>
        }
      />
    );
  }

  const sla = slaState(application.reviewDueAt);
  const isDecided = !['SUBMITTED', 'RESUBMITTED'].includes(application.status);

  const submittedAt =
    application.submittedAt === null || application.submittedAt === undefined
      ? '—'
      : new Date(application.submittedAt).toLocaleString(i18n.language);
  /* Figma `225:13188`: Từ chối, Yêu cầu bổ sung, Phê duyệt — in the page header,
     so the decision stays in reach of the summary it is made on. */
  const decisionActions = isDecided ? null : (
    <div className="flex flex-wrap justify-end gap-2">
      <Button
        variant="destructive"
        onClick={() => {
          setOpenModal('reject');
        }}
      >
        {t('actions.reject')}
      </Button>
      <Button
        variant="outline"
        onClick={() => {
          setOpenModal('revision');
        }}
      >
        {t('actions.requestInfo')}
      </Button>
      {/* Approval asks once before it fires: it creates the vendor, grants
          the owner membership and sends the partner an email, and none of
          the three can be taken back from this screen. */}
      <Button
        isLoading={accept.isPending}
        onClick={() => {
          setOpenModal('accept');
        }}
      >
        {t('actions.accept')}
      </Button>
    </div>
  );

  return (
    <div className="space-y-6 p-6">
      <PageHeader
        title={application.legalName}
        subtitle={t('detailMeta', {
          type: t(`entityTypes.${application.entityType}`),
          at: submittedAt,
        })}
        titleAdornment={
          <span className="flex items-center gap-2">
            <Badge tone="info">{applicationCode(application.id)}</Badge>
            <ApplicationStatusBadge status={application.status} />
          </span>
        }
        actions={decisionActions}
      />

      {/* NEED_INFO is the applicant's move: no decision applies until they resubmit,
          so say that instead of showing a page with no buttons and no reason. */}
      {application.status === 'NEED_INFO' ? (
        <Alert tone="info">{t('waitingApplicant')}</Alert>
      ) : null}

      {sla.kind === 'overdue' && !isDecided ? (
        <Alert tone="danger">{t('sla.overdueBanner', { hours: sla.hours })}</Alert>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
        <ApplicationFormView application={application} />

        {/* Beside the form, and kept in view while the scans are scrolled. */}
        <Card className="lg:sticky lg:top-6">
          <h2 className="text-heading text-foreground mb-4">{t('sections.history')}</h2>
          <EventTimeline events={application.events} />
        </Card>
      </div>

      {openModal === 'reject' ? (
        <RejectModal
          applicationId={id}
          onClose={() => {
            setOpenModal(null);
          }}
        />
      ) : null}

      {openModal === 'accept' ? (
        <ConfirmDialog
          tone="default"
          title={t('accept.title')}
          message={t('accept.message', { name: application.legalName })}
          confirmLabel={t('accept.confirm')}
          cancelLabel={t('cancel')}
          closeLabel={t('close')}
          isPending={accept.isPending}
          onCancel={() => {
            setOpenModal(null);
          }}
          onConfirm={() => {
            accept.mutate(undefined, {
              onSuccess: () => {
                showToast({ type: 'success', message: t('toasts.accepted') });
                setOpenModal(null);
              },
            });
          }}
        />
      ) : null}

      {openModal === 'revision' ? (
        <RevisionModal
          applicationId={id}
          onClose={() => {
            setOpenModal(null);
          }}
        />
      ) : null}
    </div>
  );
}
