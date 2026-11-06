import type { TFunction } from 'i18next';

import type { AdminUserSummary } from '@/features/admin-users/types';

/**
 * The desk a platform admin works at (DR-0043): `null` on a `PLATFORM_ADMIN` is
 * the full admin. Any other role has no desk to name.
 */
export function deskLabel(
  t: TFunction<'adminUsers'>,
  user: Pick<AdminUserSummary, 'role' | 'platformDesk'>,
): string | null {
  if (user.role !== 'PLATFORM_ADMIN') return null;
  return user.platformDesk === null ? t('desk.FULL') : t(`desk.${user.platformDesk}`);
}
