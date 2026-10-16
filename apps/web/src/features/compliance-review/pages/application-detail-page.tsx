import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';

import { ApplicationStatusBadge } from '@/entities/vendor-application';
import { useApplicationDetail } from '@/features/compliance-review/api/use-application-detail';
import { useAcceptApplication } from '@/features/compliance-review/api/use-review-actions';
import { EventTimeline } from '@/features/compliance-review/components/event-timeline';
import { RejectModal } from '@/features/compliance-review/components/reject-modal';
import { RevisionModal } from '@/features/compliance-review/components/revision-modal';
import { slaState } from '@/features/compliance-review/sla';
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  DataList,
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

  return (
    <div className="space-y-6 p-6">
      <PageHeader
        title={application.legalName}
        subtitle={t(`entityTypes.${application.entityType}`)}
        titleAdornment={<ApplicationStatusBadge status={application.status} />}
      />

      {sla.kind === 'overdue' && !isDecided ? (
        <Alert tone="danger">{t('sla.overdueBanner', { hours: sla.hours })}</Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Card>
            <h2 className="text-heading text-foreground mb-4">{t('sections.legal')}</h2>
            <DataList
              entries={[
                { id: 'taxId', label: t('fields.taxId'), value: application.taxId },
                { id: 'hotline', label: t('fields.hotline'), value: application.hotline },
                { id: 'repName', label: t('fields.repName'), value: application.legalRepName },
                {
                  id: 'repCccd',
                  label: t('fields.repCccd'),
                  /*
                   * Unmasked here, because a reviewer checking an ID card
                   * against a scan needs the number. It is never put in a URL,
                   * a query key or a log — this cell is the only place it is
                   * rendered.
                   */
                  value: application.legalRepCccd ?? '—',
                },
                {
                  id: 'address',
                  label: t('fields.address'),
                  isStacked: true,
                  // Two levels, narrowest first, as an envelope is addressed.
                  value: [
                    application.addressDetail,
                    application.addressWard,
                    application.addressProvince,
                  ].join(', '),
                },
              ]}
            />
          </Card>

          <Card>
            <h2 className="text-heading text-foreground mb-4">{t('sections.certificates')}</h2>
            {application.products.length === 0 ? (
              <p className="text-body text-muted-foreground">{t('noCertificates')}</p>
            ) : (
              <ul className="space-y-2">
                {application.products.map((product) => (
                  <li key={product.id} className="border-border rounded-surface border p-3">
                    <p className="text-body text-foreground font-medium">{product.productName}</p>
                    <p className="text-caption text-muted-foreground">
                      {t('stars', { count: product.starRating })} ·{' '}
                      {new Date(product.expiresAt).toLocaleDateString(i18n.language)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-heading text-foreground mb-4">{t('sections.documents')}</h2>
            {application.documents.length === 0 ? (
              <p className="text-body text-muted-foreground">{t('noDocuments')}</p>
            ) : (
              <ul className="space-y-2">
                {application.documents.map((document) => (
                  <li key={document.id}>
                    {document.signedUrl === null || document.signedUrl === undefined ? (
                      <span className="text-body text-muted-foreground">{document.fileName}</span>
                    ) : (
                      /* A new tab: the signed URL is short-lived, and
                         navigating away from a half-reviewed hồ sơ to look at a
                         scan loses the reviewer's place. */
                      <a
                        className="text-primary text-body hover:underline"
                        href={document.signedUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t(`documentTypes.${document.documentType}`)} — {document.fileName}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <Card>
          <h2 className="text-heading text-foreground mb-4">{t('sections.history')}</h2>
          <EventTimeline events={application.events} />
        </Card>
      </div>

      {isDecided ? null : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setOpenModal('revision');
            }}
          >
            {t('actions.requestInfo')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              setOpenModal('reject');
            }}
          >
            {t('actions.reject')}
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
      )}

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
