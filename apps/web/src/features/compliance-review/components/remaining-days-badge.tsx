import { useTranslation } from 'react-i18next';

import { Badge } from '@/shared/ui';

/** Within this many days a lapsing certificate reads as urgent (danger). */
const URGENT_DAYS = 7;

/**
 * "Còn 12 ngày" (Figma `504:50742`): how long the replaced certificate has
 * left. Warning while it still holds, danger in the last week and after.
 */
export function RemainingDaysBadge({ days }: { days: number }) {
  const { t } = useTranslation('compliance');
  if (days < 0) {
    return <Badge tone="danger">{t('renewals.expiredDays', { count: -days })}</Badge>;
  }
  if (days === 0) return <Badge tone="danger">{t('renewals.expiresToday')}</Badge>;
  return (
    <Badge tone={days <= URGENT_DAYS ? 'danger' : 'warning'}>
      {t('renewals.daysLeft', { count: days })}
    </Badge>
  );
}
