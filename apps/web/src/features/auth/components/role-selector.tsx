import { User, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { SegmentedControl } from '@/shared/ui';

interface RoleSelectorProps {
  role: 'customer' | 'vendor';
  onRoleChange: (role: 'customer' | 'vendor') => void;
}

export function RoleSelector({ role, onRoleChange }: RoleSelectorProps) {
  const { t } = useTranslation('auth');

  return (
    <SegmentedControl
      value={role}
      onValueChange={(value) => {
        onRoleChange(value === 'vendor' ? 'vendor' : 'customer');
      }}
      options={[
        { value: 'customer', label: t('roles.customer'), icon: <User className="h-4 w-4" /> },
        { value: 'vendor', label: t('roles.vendor'), icon: <Store className="h-4 w-4" /> },
      ]}
    />
  );
}
