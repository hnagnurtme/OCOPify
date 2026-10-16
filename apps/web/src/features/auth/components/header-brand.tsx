import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { cn } from '@/lib/utils';

interface HeaderBrandProps {
  className?: string;
}

export function HeaderBrand({ className }: HeaderBrandProps) {
  const { t } = useTranslation('auth');

  return (
    <Link
      to="/"
      className={cn(
        'focus-visible:outline-hidden focus-visible:ring-ring rounded-control group inline-flex items-center gap-2 transition-opacity hover:opacity-90 focus-visible:ring-2',
        className,
      )}
      aria-label={t('header.brandAlt')}
    >
      <img
        src="/images/logo-ocopify.png"
        alt={t('header.brandAlt')}
        className="h-11 w-auto object-contain transition-transform duration-200 group-hover:scale-[1.02] sm:h-12"
        width={157}
        height={60}
        loading="eager"
      />
    </Link>
  );
}
