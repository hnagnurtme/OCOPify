import { useTranslation } from 'react-i18next';

import { StatusChip } from '@/shared/ui';

export interface ShopStatusChipProps {
  /**
   * The answer `RouteGuard` already has: `selectHasActiveVendor`. Passed in
   * rather than read here, because `entities` may not import `entities`
   * (rule 04 §A1) and the session store lives one module over.
   */
  isActive: boolean;
}

/**
 * "Cửa hàng Hoạt động" beside the page title, on every screen of the seller
 * channel (Figma `Header-Right`, DR-0028).
 */
export function ShopStatusChip({ isActive }: ShopStatusChipProps) {
  const { t } = useTranslation('nav');

  return (
    <StatusChip
      tone={isActive ? 'success' : 'neutral'}
      label={isActive ? t('shopActive') : t('shopInactive')}
    />
  );
}
