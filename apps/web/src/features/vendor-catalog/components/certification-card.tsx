import { useTranslation } from 'react-i18next';

import { OcopCertificateCard } from '@/entities/ocop-certification';
import { certificationExpiry } from '@/features/vendor-catalog/certification';
import { formatDate } from '@/features/vendor-catalog/format';
import type { VendorProductCertification } from '@/features/vendor-catalog/types';
import type { BadgeTone } from '@/shared/ui';

const EXPIRY_TONE: Record<string, BadgeTone> = {
  VALID: 'success',
  EXPIRING: 'warning',
  EXPIRED: 'danger',
};

const STATUS_TONE: Record<VendorProductCertification['status'], BadgeTone> = {
  VERIFIED: 'success',
  PENDING: 'neutral',
  REVOKED: 'danger',
};

export interface CertificationCardProps {
  certification: VendorProductCertification;
}

/**
 * One OCOP certificate shown on the vendor product detail / form screen.
 *
 * Re-uses the unified `OcopCertificateCard` entity component to maintain
 * visual consistency with Compliance Review and Vendor Operations.
 */
export function CertificationCard({ certification }: CertificationCardProps) {
  const { t, i18n } = useTranslation('vendorCatalog');

  const expiry = certificationExpiry(certification.expiresAt);
  const tone = EXPIRY_TONE[expiry.state] ?? 'neutral';
  const statusTone = STATUS_TONE[certification.status] ?? 'neutral';

  const validityNotice =
    expiry.state === 'EXPIRED' ? (
      <span className="text-destructive font-normal"> · {t('certification.expired')}</span>
    ) : (
      <span className="text-muted-foreground font-normal">
        {' · '}
        {t('certification.remaining', { days: expiry.daysRemaining })}
      </span>
    );

  return (
    <OcopCertificateCard
      title={t('certification.listTitle')}
      starRating={certification.starRating}
      starsLabel={t('ocop.stars', { count: certification.starRating })}
      isCurrent={certification.isCurrent}
      status={certification.status}
      statusLabel={t(`certification.status.${certification.status}`)}
      statusTone={statusTone}
      validityState={expiry.state}
      validityLabel={t(`certification.state.${expiry.state}`)}
      validityTone={tone}
      validityNotice={validityNotice}
      certificateNumber={certification.certificateNumber}
      issuingAuthority={certification.issuingAuthority}
      issuedAt={formatDate(i18n.language, certification.issuedAt)}
      expiresAt={formatDate(i18n.language, certification.expiresAt)}
      documentUrl={certification.documentUrl}
      labels={{
        certificateNumber: t('certification.number'),
        issuingAuthority: t('certification.authority'),
        issuedAt: t('form.certIssuedAt'),
        expiresAt: t('form.certExpiresAt'),
        document: t('certification.documentFile'),
        documentEmpty: t('certification.documentMissing'),
        documentOpen: t('certification.documentOpen'),
      }}
    />
  );
}
