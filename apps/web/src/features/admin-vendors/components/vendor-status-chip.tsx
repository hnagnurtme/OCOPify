import { useTranslation } from 'react-i18next';

import type { VendorOperationalStatus } from '@/features/admin-vendors/types';
import { OpsStatusBadge } from '@/shared/components';
import { EmptyCell, type BadgeTone } from '@/shared/ui';

const TONE: Record<VendorOperationalStatus, BadgeTone> = {
  READY_FOR_SALE: 'success',
  ONBOARDING: 'warning',
  OFFLINE: 'neutral',
};

/**
 * A status outside the enum is bad data, not a colour: it prints the empty
 * marker and no chip, so it cannot pass for a legitimate state (plan/03 §6.4).
 * Lives in the feature, not `entities/`, until a second lane needs it.
 */
export function VendorStatusChip({ status }: { status: VendorOperationalStatus | undefined }) {
  const { t } = useTranslation('adminVendors');
  if (status === undefined) return <EmptyCell />;
  return <OpsStatusBadge tone={TONE[status]} label={t(`status.${status}`)} />;
}
