import { FilePlus2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import {
  useDeleteCertification,
  useSubmitCertification,
  useVendorCertifications,
} from '@/features/vendor-ops/api/use-certifications';
import { CertificateCard } from '@/features/vendor-ops/components/certificate-card';
import { CertificationFormPanel } from '@/features/vendor-ops/components/certification-form-panel';
import { CertificationHistory } from '@/features/vendor-ops/components/certification-history';
import { CertificationMetrics } from '@/features/vendor-ops/components/certification-metrics';
import { CertificationUploadZone } from '@/features/vendor-ops/components/certification-upload-zone';
import {
  Alert,
  Button,
  EmptyState,
  PageHeader,
  PageLoader,
  PageShell,
  useToast,
} from '@/shared/ui';

/**
 * "Hồ sơ sao & ATTP": the cooperative's certificates.
 *
 * Four blocks: the renewal warning and the counter strip, then the grid of
 * certificates, then the upload zone beside the inspection history. The first
 * three come from Figma `221:8460`, the counters from `497:42567` — two
 * drawings of one surface (DR-0028, DR-0030).
 */
export function VendorCertificationsPage() {
  const { t } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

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
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('certifications.title')}
          subtitle={t('certifications.subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
          actions={
            <Button
              onClick={() => {
                setPanel('new');
              }}
            >
              <FilePlus2 className="size-4" aria-hidden="true" />
              {t('certifications.actions.create')}
            </Button>
          }
        />
      }
    >
      {certifications.isError ? <Alert tone="danger">{t('common.loadFailed')}</Alert> : null}

      {expiringSoon === 0 ? null : (
        <Alert tone="warning">{t('certifications.expiringBanner', { count: expiringSoon })}</Alert>
      )}

      {/* Figma `497:42567`, the counter strip of the certificate management
          screen. The two screens are one surface, so the strip joins the one
          route the sidebar offers (DR-0030). */}
      <CertificationMetrics
        total={certifications.data?.meta.total ?? 0}
        expiringSoon={expiringSoon}
      />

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
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => (
            <CertificateCard
              key={row.id}
              certification={row}
              isSubmitting={submitCertification.isPending}
              isDeleting={deleteCertification.isPending}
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
    </PageShell>
  );
}
