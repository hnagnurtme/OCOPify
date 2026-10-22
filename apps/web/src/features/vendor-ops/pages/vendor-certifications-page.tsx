import { FilePlus2, ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import {
  useDeleteCertification,
  useSubmitCertification,
  useVendorCertifications,
} from '@/features/vendor-ops/api/use-certifications';
import { CertificationFormPanel } from '@/features/vendor-ops/components/certification-form-panel';
import { formatDate } from '@/features/vendor-ops/format';
import type { CertificationValidityState, VendorCertification } from '@/features/vendor-ops/types';
import {
  Alert,
  Badge,
  Button,
  Card,
  DataList,
  EmptyState,
  PageHeader,
  PageLoader,
  Stack,
  buttonVariants,
  useToast,
  type BadgeTone,
} from '@/shared/ui';

/**
 * Three states, three words, three tones — never one chip that says "valid"
 * for a paper expiring tomorrow. The state itself is derived on the server so
 * the 30-day threshold lives in one place (DR-0025 Q28).
 */
const VALIDITY_TONE: Record<CertificationValidityState, BadgeTone> = {
  VALID: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRED: 'danger',
};

const STATUS_TONE: Record<VendorCertification['status'], BadgeTone> = {
  DRAFT: 'neutral',
  PENDING: 'info',
  VERIFIED: 'success',
  REJECTED: 'danger',
  REVOKED: 'danger',
};

/** "Hồ sơ sao & ATTP": the cooperative's certificates, as cards. */
export function VendorCertificationsPage() {
  const { t, i18n } = useTranslation('vendorOps');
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
    <div className="p-4 sm:p-6">
      <Stack gap="loose">
        <PageHeader
          title={t('certifications.title')}
          subtitle={t('certifications.subtitle')}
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

        {certifications.isError ? <Alert tone="danger">{t('common.loadFailed')}</Alert> : null}

        {expiringSoon === 0 ? null : (
          <Alert tone="warning">
            {t('certifications.expiringBanner', { count: expiringSoon })}
          </Alert>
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
        ) : null}

        {rows.map((row) => (
          <Card key={row.id}>
            <Stack gap="normal">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Stack direction="row" gap="snug">
                  <h2 className="text-foreground text-heading">
                    {t(`certifications.type.${row.certificationType}`)}
                  </h2>
                  <Badge tone={STATUS_TONE[row.status]}>
                    {t(`certifications.status.${row.status}`)}
                  </Badge>
                  {/* The validity chip only means something once the platform
                      has verified the paper; on a draft it would describe a
                      date nobody has checked. */}
                  {row.status === 'VERIFIED' ? (
                    <Badge tone={VALIDITY_TONE[row.validityState]}>
                      {t(`certifications.validity.${row.validityState}`)}
                    </Badge>
                  ) : null}
                </Stack>

                <Link
                  to="/vendor/products"
                  className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                  {t('certifications.linkedProducts')}
                </Link>
              </div>

              {row.rejectionReason === null ? null : (
                <Alert tone="danger">
                  {t('certifications.rejectionReason', { reason: row.rejectionReason })}
                </Alert>
              )}

              <DataList
                entries={[
                  {
                    id: 'number',
                    label: t('certifications.fields.number'),
                    value: row.certificateNumber,
                  },
                  {
                    id: 'authority',
                    label: t('certifications.fields.authority'),
                    value: row.issuingAuthority,
                  },
                  {
                    id: 'issuedAt',
                    label: t('certifications.fields.issuedAt'),
                    value: formatDate(i18n.language, row.issuedAt),
                  },
                  {
                    id: 'expiresAt',
                    label: t('certifications.fields.expiresAt'),
                    value: formatDate(i18n.language, row.expiresAt),
                  },
                ]}
                fallback={t('common.notProvided')}
              />

              <Stack direction="row" gap="snug" isWrapping>
                {/* The scan is in the private bucket; this link is a signed URL
                    that expires, never a public object (DR-0023). */}
                {row.documentUrl === null ? null : (
                  <a
                    href={row.documentUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  >
                    {t('certifications.actions.viewDocument')}
                  </a>
                )}

                {row.status === 'DRAFT' || row.status === 'REJECTED' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setPanel(row.id);
                    }}
                  >
                    {t('certifications.actions.edit')}
                  </Button>
                ) : null}

                {row.status === 'DRAFT' ? (
                  <>
                    <Button
                      size="sm"
                      isLoading={submitCertification.isPending}
                      onClick={() => {
                        onSubmitCertification(row.id);
                      }}
                    >
                      {t('certifications.actions.submit')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        onDelete(row.id);
                      }}
                    >
                      {t('certifications.actions.delete')}
                    </Button>
                  </>
                ) : null}
              </Stack>
            </Stack>
          </Card>
        ))}
      </Stack>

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
