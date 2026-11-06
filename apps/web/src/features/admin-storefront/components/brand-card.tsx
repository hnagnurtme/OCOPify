import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { isShownOnHome, type StorefrontVendor } from '@/features/admin-storefront/types';
import { Avatar, Badge, Button, Card, TEXT_LINK } from '@/shared/ui';

export interface BrandCardProps {
  vendor: StorefrontVendor;
  isPending: boolean;
  onRemove: () => void;
}

const LOGO_SIZE = 64;

/**
 * One tile of the 4-column grid (`449:23429`).
 *
 * Figma prints an external website and no action. A brand here is an HTX
 * already on the platform (user decision 2026-11-01), so the link goes to its
 * storefront page, and the tile carries "Gỡ" — what was added must be
 * removable from the same screen (DR-0042 deviations #32–#34).
 */
export function BrandCard({ vendor, isPending, onRemove }: BrandCardProps) {
  const { t } = useTranslation('adminStorefront');
  const isShown = isShownOnHome(vendor);

  return (
    <Card className="flex flex-col items-center gap-2 text-center">
      {vendor.logoUrl === null ? (
        <Avatar name={vendor.name} size="md" />
      ) : (
        <img
          src={vendor.logoUrl}
          alt={t('brands.logoAlt', { name: vendor.name })}
          width={LOGO_SIZE}
          height={LOGO_SIZE}
          loading="lazy"
          className="rounded-pill border-border size-16 border object-cover"
        />
      )}

      <h3 className="text-foreground text-body font-semibold">{vendor.name}</h3>
      {vendor.provinceName === null ? null : (
        <p className="text-muted-foreground text-caption">{vendor.provinceName}</p>
      )}

      <Link to={`/vendors/${vendor.slug}`} className={TEXT_LINK}>
        {t('brands.viewStore')}
      </Link>

      <Badge tone={isShown ? 'success' : 'neutral'}>
        {isShown ? t('brands.status.shown') : t('brands.status.notShown')}
      </Badge>
      {isShown ? null : (
        <p className="text-muted-foreground text-caption">{t('brands.status.notShownHint')}</p>
      )}

      <Button
        size="sm"
        variant="outline"
        className="mt-auto"
        disabled={isPending}
        onClick={onRemove}
      >
        {t('brands.remove')}
      </Button>
    </Card>
  );
}
