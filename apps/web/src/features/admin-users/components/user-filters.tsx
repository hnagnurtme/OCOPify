import { useTranslation } from 'react-i18next';

import { USER_ROLES, type AdminUserFilter } from '@/features/admin-users/types';
import { Select } from '@/shared/ui';

export interface UserFiltersProps {
  filter: AdminUserFilter;
  onChange: (key: 'role' | 'isActive' | 'isEmailVerified', value: string | undefined) => void;
}

function booleanValue(value: boolean | undefined): string {
  return value === undefined ? '' : String(value);
}

/** Role, status and verification filters for the list toolbar. Empty means "all". */
export function UserFilters({ filter, onChange }: UserFiltersProps) {
  const { t } = useTranslation('adminUsers');

  return (
    <>
      <Select
        size="sm"
        aria-label={t('filters.role')}
        value={filter.role ?? ''}
        options={[
          { value: '', label: t('filters.allRoles') },
          ...USER_ROLES.map((role) => ({ value: role, label: t(`role.${role}`) })),
        ]}
        onChange={(event) => {
          onChange('role', event.target.value);
        }}
      />
      <Select
        size="sm"
        aria-label={t('filters.status')}
        value={booleanValue(filter.isActive)}
        options={[
          { value: '', label: t('filters.allStatuses') },
          { value: 'true', label: t('status.active') },
          { value: 'false', label: t('status.inactive') },
        ]}
        onChange={(event) => {
          onChange('isActive', event.target.value);
        }}
      />
      <Select
        size="sm"
        aria-label={t('filters.verified')}
        value={booleanValue(filter.isEmailVerified)}
        options={[
          { value: '', label: t('filters.allVerified') },
          { value: 'true', label: t('filters.verifiedYes') },
          { value: 'false', label: t('filters.verifiedNo') },
        ]}
        onChange={(event) => {
          onChange('isEmailVerified', event.target.value);
        }}
      />
    </>
  );
}
