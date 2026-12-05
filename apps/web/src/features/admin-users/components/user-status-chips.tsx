import { useTranslation } from 'react-i18next';

import { OpsStatusBadge } from '@/shared/components';

export interface UserStatusChipsProps {
  isActive: boolean;
  deletedAt: string | null;
}

/**
 * `isActive` as the status dot+text badge, plus a solid danger badge when the
 * row is soft-deleted.
 */
export function UserStatusChips({ isActive, deletedAt }: UserStatusChipsProps) {
  const { t } = useTranslation('adminUsers');

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <OpsStatusBadge
        tone={isActive ? 'success' : 'neutral'}
        label={t(isActive ? 'status.active' : 'status.inactive')}
      />
      {deletedAt === null ? null : (
        <OpsStatusBadge variant="solid" tone="danger" label={t('status.deleted')} />
      )}
    </span>
  );
}
