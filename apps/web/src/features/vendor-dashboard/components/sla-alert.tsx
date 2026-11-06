import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import type { VendorOrderStats } from '@/features/vendor-orders';
import { Alert, TEXT_LINK } from '@/shared/ui';

export interface SlaAlertProps {
  stats: VendorOrderStats | undefined;
  /** Set when an admin reads another shop: the shop's own order desk is not theirs to open. */
  isReadOnly?: boolean;
}

/**
 * `Alert-SLA` of Figma `200:13299`.
 *
 * The count comes from `GET /vendor/orders/stats`, where
 * `overdueConfirmationCount` is "sub-orders past `confirm_by_at` that nobody
 * has confirmed" — the shop's own backlog, not a platform-wide figure.
 *
 * Renders nothing when the backlog is clear: a band that is always on screen
 * is a band nobody notices on the day it turns red.
 */
export function SlaAlert({ stats, isReadOnly = false }: SlaAlertProps) {
  const { t } = useTranslation('vendorDashboard');

  const overdue = stats?.overdueConfirmationCount ?? 0;
  if (overdue === 0) return null;

  return (
    <Alert tone="warning">
      <p className="font-semibold">{t('sla.title', { count: overdue })}</p>
      <p>{t('sla.body')}</p>
      {isReadOnly ? null : (
        <Link className={TEXT_LINK} to="/vendor/orders?status=AWAITING_CONFIRMATION">
          {t('sla.action')}
        </Link>
      )}
    </Alert>
  );
}
