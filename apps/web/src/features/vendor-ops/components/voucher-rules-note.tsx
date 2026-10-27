import { Trans, useTranslation } from 'react-i18next';

import { Alert, Stack } from '@/shared/ui';

/**
 * Figma `221:7688`: the two ways a voucher is paid for, stated above the table.
 *
 * It is copy, not data — no column anywhere says who funds a given voucher
 * (DR-0024 Q22, DR-0030) — so it lives in the locale and reads the same for
 * every shop.
 */
export function VoucherRulesNote() {
  const { t } = useTranslation('vendorOps');

  return (
    <Alert tone="info">
      <Stack gap="tight">
        <p className="font-semibold">{t('promotions.rules.title')}</p>
        <ul className="text-label space-y-1">
          <li>
            <Trans
              i18nKey="promotions.rules.vendorFunded"
              ns="vendorOps"
              components={{ strong: <strong className="font-semibold" /> }}
            />
          </li>
          <li>
            <Trans
              i18nKey="promotions.rules.platformFunded"
              ns="vendorOps"
              components={{ strong: <strong className="font-semibold" /> }}
            />
          </li>
        </ul>
      </Stack>
    </Alert>
  );
}
