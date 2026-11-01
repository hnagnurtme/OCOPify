import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { ProductRejection, VendorProductSummary } from '@/features/vendor-catalog/types';
import { Alert, Stack, TEXT_LINK } from '@/shared/ui';

/**
 * Only a draft shows its refusal. The API already clears it on resubmission,
 * so a product in review or on sale never carries one; the status check is
 * there so a stale cache entry cannot show "bị từ chối" on a live product.
 */
export function isShownRejection(
  status: string,
  rejection: ProductRejection | null,
): rejection is ProductRejection {
  return status === 'DRAFT' && rejection !== null;
}

export interface RejectionAlertProps {
  rejection: ProductRejection;
}

/**
 * Why the platform sent this product back (Q37): every reason the reviewer
 * ticked, the note if there was one, and what to do next. Shown on the
 * product's own page, where the shop fixes it.
 */
export function RejectionAlert({ rejection }: RejectionAlertProps) {
  const { t, i18n } = useTranslation('vendorCatalog');

  return (
    <Alert
      tone="danger"
      title={t('rejection.title', {
        date: new Date(rejection.rejectedAt).toLocaleDateString(i18n.language),
      })}
    >
      <Stack gap="snug">
        <ul className="list-disc space-y-1 pl-5">
          {rejection.reasonCodes.map((code) => (
            <li key={code}>{t(`rejection.reasons.${code}`)}</li>
          ))}
        </ul>
        {rejection.note === null ? null : (
          <p>
            <span className="font-semibold">{t('rejection.noteLabel')}</span> {rejection.note}
          </p>
        )}
        <p>{t('rejection.nextStep')}</p>
      </Stack>
    </Alert>
  );
}

export interface RejectedProductsAlertProps {
  rows: readonly VendorProductSummary[];
}

/**
 * The list's band: one line per refused draft on the current page, each with
 * its reasons and a link to the product. Renders nothing when no row on the
 * page was refused. Scoped to the page on purpose — a shop-wide count would
 * need a query the list endpoint does not run (DR-0029 says the same about the
 * tab counts).
 */
export function RejectedProductsAlert({ rows }: RejectedProductsAlertProps) {
  const { t } = useTranslation('vendorCatalog');
  const rejected = rows.filter((row) => isShownRejection(row.status, row.rejection));

  if (rejected.length === 0) return null;

  return (
    <Alert tone="danger" title={t('rejection.listTitle', { count: rejected.length })}>
      <Stack gap="snug">
        <ul className="space-y-1">
          {rejected.map((row) => (
            <li key={row.id}>
              <Link to={`/vendor/products/${row.id}`} className={TEXT_LINK}>
                {row.name}
              </Link>
              {': '}
              {(row.rejection?.reasonCodes ?? [])
                .map((code) => t(`rejection.reasons.${code}`))
                .join('; ')}
            </li>
          ))}
        </ul>
        <p>{t('rejection.listHint')}</p>
      </Stack>
    </Alert>
  );
}
