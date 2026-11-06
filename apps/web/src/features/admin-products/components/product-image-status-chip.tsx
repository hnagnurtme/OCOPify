import { useTranslation } from 'react-i18next';

import type { ProductImageStatus } from '@/features/admin-products/types';
import { StatusChip, type BadgeTone } from '@/shared/ui';

/**
 * Image state to chip tone. `VERIFIED` is a certificate word the shared enum
 * also carries; for an image it reads like `PUBLISHED`.
 */
const TONE: Record<ProductImageStatus, BadgeTone> = {
  PENDING: 'warning',
  VERIFIED: 'success',
  PUBLISHED: 'success',
  REJECTED: 'danger',
};

export interface ProductImageStatusChipProps {
  status: ProductImageStatus | null;
}

export function ProductImageStatusChip({ status }: ProductImageStatusChipProps) {
  const { t } = useTranslation('adminProducts');
  return (
    <StatusChip
      tone={status === null ? 'neutral' : TONE[status]}
      label={t(`images.status.${status ?? 'unknown'}`)}
    />
  );
}
