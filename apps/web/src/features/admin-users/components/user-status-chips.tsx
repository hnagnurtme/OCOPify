import { useTranslation } from 'react-i18next';

import { StatusChip } from '@/shared/ui';

export interface UserStatusChipsProps {
  isActive: boolean;
  deletedAt: string | null;
}

/**
 * `isActive` as the chip, plus a second one when the row is soft-deleted. The
 * screen cannot delete (DR-0011 Q-U4), but a row deleted elsewhere is still
 * listed and must say so.
 */
export function UserStatusChips({ isActive, deletedAt }: UserStatusChipsProps) {
  const { t } = useTranslation('adminUsers');

  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <StatusChip
        tone={isActive ? 'success' : 'neutral'}
        label={t(isActive ? 'status.active' : 'status.inactive')}
      />
      {deletedAt === null ? null : <StatusChip tone="danger" label={t('status.deleted')} />}
    </span>
  );
}
