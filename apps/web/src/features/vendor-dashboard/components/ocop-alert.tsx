import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { summariseCertifications, useVendorCertifications } from '@/features/vendor-catalog';
import { formatDate } from '@/features/vendor-dashboard/format';
import { Alert, Stack, TEXT_LINK } from '@/shared/ui';

/**
 * `Alert-OCOP` of Figma `200:13299`.
 *
 * Reads the shop's certificates through the hook `features/vendor-catalog`
 * already owns (plan/08 §4.3) and summarises them with the same helper the
 * product screen uses, so "sắp hết hạn" means the same ninety days on both
 * screens.
 *
 * The wording is this screen's own, and the expired case is the sentence that
 * has to be exact: an expired certificate drops its products out of
 * `catalog_product_is_public` while `products.status` still reads
 * `PUBLISHED`, so the band says the products are hidden, never withdrawn.
 */
export function OcopAlert() {
  const { t, i18n } = useTranslation('vendorDashboard');
  const certifications = useVendorCertifications();

  const { expiring, expiredCount } = summariseCertifications(certifications.data?.items ?? []);
  if (expiring === null && expiredCount === 0) return null;

  return (
    <Stack gap="snug">
      {expiring === null ? null : (
        <Alert tone="warning">
          <p className="font-semibold">
            {t('ocop.expiringTitle', {
              number: expiring.row.certificateNumber,
              days: expiring.expiry.daysRemaining,
            })}
          </p>
          <p>
            {t('ocop.expiringBody', { date: formatDate(i18n.language, expiring.row.expiresAt) })}
          </p>
          <Link className={TEXT_LINK} to="/vendor/certifications">
            {t('ocop.action')}
          </Link>
        </Alert>
      )}

      {expiredCount === 0 ? null : (
        <Alert tone="danger">
          <p className="font-semibold">{t('ocop.expiredTitle', { count: expiredCount })}</p>
          <p>{t('ocop.expiredBody')}</p>
          <Link className={TEXT_LINK} to="/vendor/certifications">
            {t('ocop.action')}
          </Link>
        </Alert>
      )}
    </Stack>
  );
}
