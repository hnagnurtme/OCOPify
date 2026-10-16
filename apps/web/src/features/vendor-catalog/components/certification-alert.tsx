import { useTranslation } from 'react-i18next';

import { summariseCertifications } from '@/features/vendor-catalog/certification';
import type { VendorCertificationRow } from '@/features/vendor-catalog/types';
import { Alert, Stack } from '@/shared/ui';

export interface CertificationAlertProps {
  rows: readonly VendorCertificationRow[];
}

/**
 * The expiry band at the top of the screen. Renders nothing while every
 * certificate is comfortably valid — a permanent "all good" banner is a banner
 * nobody reads when it changes.
 *
 * Two separate bands rather than one combined sentence, because the two say
 * different things to the reader. A certificate inside the warning window is a
 * deadline; one that has lapsed is a product that buyers can no longer see
 * right now. The second wording is the one that has to be exact: an expired
 * certificate drops its products out of `catalog_product_is_public` while
 * `products.status` still reads `PUBLISHED`, so the screen says "đang bị ẩn",
 * never "đã gỡ bán" (`plan/02-vendor-catalog.md` §5.1).
 */
export function CertificationAlert({ rows }: CertificationAlertProps) {
  const { t, i18n } = useTranslation('vendorCatalog');
  const { expiring, expiredCount } = summariseCertifications(rows);

  if (expiring === null && expiredCount === 0) return null;

  return (
    <Stack gap="snug">
      {expiring === null ? null : (
        <Alert tone="warning">
          <p className="font-semibold">
            {t('certification.expiringTitle', {
              number: expiring.row.certificateNumber,
              days: expiring.expiry.daysRemaining,
            })}
          </p>
          <p>
            {t('certification.expiringBody', {
              date: new Date(expiring.row.expiresAt).toLocaleDateString(i18n.language),
            })}
          </p>
        </Alert>
      )}

      {expiredCount === 0 ? null : (
        <Alert tone="danger">
          <p className="font-semibold">
            {t('certification.expiredTitle', { count: expiredCount })}
          </p>
          <p>{t('certification.expiredBody')}</p>
        </Alert>
      )}
    </Stack>
  );
}
