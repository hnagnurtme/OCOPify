import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatDate } from '@/features/vendor-ops/format';
import type { CertificationValidityState, VendorCertification } from '@/features/vendor-ops/types';
import { ConfirmActionButton, OpsStatusBadge } from '@/shared/components';
import { Alert, Button, Card, DataList, Stack, buttonVariants, type BadgeTone } from '@/shared/ui';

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

export interface CertificateCardProps {
  certification: VendorCertification;
  onEdit: () => void;
  onSubmit: () => void;
  onDelete: () => void;
  isSubmitting: boolean;
  isDeleting: boolean;
}

/**
 * One certificate as one card in the grid (Figma `Cert-Card`).
 *
 * It was the body of a `.map()` in the page before, which is why the page knew
 * about tones, dates and five buttons at once. The card keeps the whole record
 * in one place; the page keeps the layout.
 */
export function CertificateCard({
  certification,
  onEdit,
  onSubmit,
  onDelete,
  isSubmitting,
  isDeleting,
}: CertificateCardProps) {
  const { t, i18n } = useTranslation('vendorOps');
  const row = certification;

  return (
    <Card className="flex h-full flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <Stack direction="row" gap="snug">
          <h2 className="text-foreground text-heading">
            {t(`certifications.type.${row.certificationType}`)}
          </h2>
          <OpsStatusBadge
            variant={row.status === 'REVOKED' ? 'solid' : 'status'}
            tone={STATUS_TONE[row.status]}
            label={t(`certifications.status.${row.status}`)}
          />
          {/* The validity chip only means something once the platform has
              verified the paper; on a draft it would describe a date nobody
              has checked. */}
          {row.status === 'VERIFIED' ? (
            <OpsStatusBadge
              variant={row.validityState === 'EXPIRED' ? 'solid' : 'status'}
              tone={VALIDITY_TONE[row.validityState]}
              label={t(`certifications.validity.${row.validityState}`)}
            />
          ) : null}
        </Stack>

        <Link to="/vendor/products" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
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
            isStacked: true,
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

      {/* `mt-auto`, so the action row sits on the card's floor whatever the
          card beside it is: a grid row is as tall as its tallest card, and two
          buttons floating at different heights read as two different cards. */}
      <Stack direction="row" gap="snug" isWrapping className="mt-auto">
        {/* The scan is in the private bucket; this link is a signed URL that
            expires, never a public object (DR-0023). */}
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
          <Button variant="outline" size="sm" onClick={onEdit}>
            {t('certifications.actions.edit')}
          </Button>
        ) : null}

        {row.status === 'DRAFT' ? (
          <>
            <Button size="sm" isLoading={isSubmitting} onClick={onSubmit}>
              {t('certifications.actions.submit')}
            </Button>
            <ConfirmActionButton
              variant="ghost"
              size="sm"
              label={t('certifications.actions.delete')}
              isLoading={isDeleting}
              confirm={{
                title: t('certifications.actions.delete'),
                message:
                  row.certificateNumber.trim() !== ''
                    ? row.certificateNumber
                    : t(`certifications.type.${row.certificationType}`),
                tone: 'danger',
              }}
              onConfirm={onDelete}
            />
          </>
        ) : null}
      </Stack>
    </Card>
  );
}
