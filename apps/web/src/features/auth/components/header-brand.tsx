import { Sprout } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface HeaderBrandProps {
  role: 'customer' | 'vendor';
}

export function HeaderBrand({ role }: HeaderBrandProps) {
  const { t } = useTranslation('auth');

  return (
    <div className="flex items-center gap-3">
      <div className="bg-primary text-primary-foreground shadow-primary/20 flex h-10 w-10 items-center justify-center rounded-xl shadow-md">
        <Sprout className="h-6 w-6" />
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-foreground text-xl font-bold tracking-tight">OCOPify</span>
        {role === 'vendor' && (
          <span className="bg-primary-light text-primary rounded-md px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider">
            {t('header.vendor.tag')}
          </span>
        )}
      </div>
    </div>
  );
}
