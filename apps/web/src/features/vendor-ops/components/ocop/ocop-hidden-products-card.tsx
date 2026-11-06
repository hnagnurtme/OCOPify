import { EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { Card, buttonVariants } from '@/shared/ui';

export interface OcopHiddenProductsCardProps {
  /** Products whose current certificate has lapsed. */
  productNames: readonly string[];
}

/** Figma `497:42740`: the products the lapse took off the storefront. */
export function OcopHiddenProductsCard({ productNames }: OcopHiddenProductsCardProps) {
  const { t } = useTranslation('vendorOps');

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-foreground text-heading">{t('ocop.hidden.title')}</h2>
        <p className="text-muted-foreground text-caption">{t('ocop.hidden.subtitle')}</p>
      </div>

      {productNames.length === 0 ? (
        <p className="text-muted-foreground text-label">{t('ocop.hidden.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {productNames.map((name) => (
            <li key={name} className="text-foreground text-caption flex items-center gap-2">
              <EyeOff className="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
              {name}
            </li>
          ))}
        </ul>
      )}

      <Link
        to="/vendor/products"
        className={buttonVariants({ variant: 'outline', className: 'w-full' })}
      >
        {t('certifications.linkedProducts')}
      </Link>
    </Card>
  );
}
