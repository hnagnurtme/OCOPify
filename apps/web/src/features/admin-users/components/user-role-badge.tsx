import { useTranslation } from 'react-i18next';

import type { AdminUserRole } from '@/features/admin-users/types';
import { OpsStatusBadge } from '@/shared/components';
import type { BadgeTone } from '@/shared/ui';

const ROLE_TONE: Record<AdminUserRole, BadgeTone> = {
  PLATFORM_ADMIN: 'primary',
  VENDOR_ADMIN: 'info',
  VENDOR_STAFF: 'info',
  CUSTOMER: 'neutral',
};

/** One name per role in the table, the panel and the role dialog (plan/04 §5.4). */
export function UserRoleBadge({ role }: { role: AdminUserRole }) {
  const { t } = useTranslation('adminUsers');

  return <OpsStatusBadge variant="outline" tone={ROLE_TONE[role]} label={t(`role.${role}`)} />;
}
