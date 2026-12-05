import { FilePlus2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import {
  useDeleteCertification,
  useSubmitCertification,
  useVendorCertifications,
} from '@/features/vendor-ops/api/use-certifications';
import { CertificateCard } from '@/features/vendor-ops/components/certificate-card';
import { CertificationFormPanel } from '@/features/vendor-ops/components/certification-form-panel';
import { CertificationHistory } from '@/features/vendor-ops/components/certification-history';
import { CertificationUploadZone } from '@/features/vendor-ops/components/certification-upload-zone';
import { OpsPagination } from '@/shared/components';
import { Alert, Button, EmptyState, PageLoader, useToast } from '@/shared/ui';

/**
 * The cooperative's own licences (food safety, VietGAP, ISO…), the second tab
 * of the certificates screen. These belong to the whole shop, not to one
 * product, so they are not the star certificates of the first tab (DR-0054 Q3).
 */
export function LicenseCertificationsPanel() {
  const { t } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();

  const page = Math.max(1, Number(params.get('page') ?? '1'));
  const openId = params.get('certification') ?? undefined;

  const certifications = useVendorCertifications(page);
  const submitCertification = useSubmitCertification();
  const deleteCertification = useDeleteCertification();

  const rows = certifications.data?.items ?? [];
  const editing = rows.find((row) => row.id === openId);
  const isCreating = openId === 'new';

  function setPanel(value: string | undefined): void {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete('certification');
    else next.set('certification', value);
    setParams(next, { replace: true });
  }

  function setPage(nextPage: number): void {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next);
  }

  function onSubmitCertification(id: string): void {
    submitCertification.mutate(id, {
      onSuccess: () => {
        showToast({ type: 'success', message: t('certifications.toast.submitted') });
      },
      onError: (error) => {
        showToast({ type: 'error', message: error.message });
      },
    });
  }

  function onDelete(id: string): void {
    deleteCertification.mutate(id, {
      onSuccess: () => {
        showToast({ type: 'success', message: t('certifications.toast.deleted') });
      },
      onError: (error) => {
        showToast({ type: 'error', message: error.message });
      },
    });
  }

  if (certifications.isPending) return <PageLoader />;

  const expiringSoon = certifications.data?.meta.expiringSoonCount ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex justify-end">
        <Button
          onClick={() => {
            setPanel('new');
          }}
        >
          <FilePlus2 className="size-4" aria-hidden="true" />
          {t('certifications.actions.create')}
        </Button>
      </div>

      {certifications.isError ? (
        <Alert tone="danger">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{t('common.loadFailed')}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void certifications.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          </div>
        </Alert>
      ) : null}

      {expiringSoon === 0 ? null : (
        <Alert tone="warning">{t('certifications.expiringBanner', { count: expiringSoon })}</Alert>
      )}

      {rows.length === 0 && !certifications.isError ? (
        <EmptyState
          title={t('certifications.empty.title')}
          description={t('certifications.empty.description')}
          action={
            <Button
              onClick={() => {
                setPanel('new');
              }}
            >
              {t('certifications.actions.create')}
            </Button>
          }
        />
      ) : (
        /* One column on a phone, two from `md`, three from `xl`: Figma draws
           three cards of 337px, but a width fixed at the call site is what
           rule 11 §B3 forbids, and three columns on a tablet leave no room
           for an authority's full name. */
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((row) => (
              <CertificateCard
                key={row.id}
                certification={row}
                isSubmitting={
                  submitCertification.isPending && submitCertification.variables === row.id
                }
                isDeleting={
                  deleteCertification.isPending && deleteCertification.variables === row.id
                }
                onEdit={() => {
                  setPanel(row.id);
                }}
                onSubmit={() => {
                  onSubmitCertification(row.id);
                }}
                onDelete={() => {
                  onDelete(row.id);
                }}
              />
            ))}
          </div>
          {certifications.data === undefined || certifications.data.meta.totalPages <= 1 ? null : (
            <OpsPagination
              page={certifications.data.meta.page}
              totalPages={certifications.data.meta.totalPages}
              total={certifications.data.meta.total}
              summary={t('common.pageSummary', { total: certifications.data.meta.total })}
              previousLabel={t('common.previous')}
              nextLabel={t('common.next')}
              onPageChange={setPage}
            />
          )}
        </>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <CertificationUploadZone
          onStart={() => {
            setPanel('new');
          }}
        />
        <CertificationHistory certifications={rows} />
      </div>

      {isCreating || editing !== undefined ? (
        <CertificationFormPanel
          certification={editing}
          onClose={() => {
            setPanel(undefined);
          }}
          onSaved={(message) => {
            showToast({ type: 'success', message });
            setPanel(undefined);
          }}
        />
      ) : null}
    </div>
  );
}
