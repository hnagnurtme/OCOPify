import { ClipboardCheck, Truck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { KpiTile } from '@/features/vendor-dashboard/components/kpi-tile';
import { formatCount } from '@/features/vendor-dashboard/format';
import type { VendorOrderStats } from '@/features/vendor-orders';

export interface OrderKpiTilesProps {
  stats: VendorOrderStats | undefined;
  isLoading: boolean;
}

/**
 * The two tiles of `KPI-Grid` that count work, not money.
 *
 * Every member of the shop sees these: `can('manage', 'Order', { vendorId })`
 * is granted to STAFF as well, because confirming and packing orders is their
 * job (`packages/shared-types/src/auth/ability.ts`).
 */
export function OrderKpiTiles({ stats, isLoading }: OrderKpiTilesProps) {
  const { t, i18n } = useTranslation('vendorDashboard');

  return (
    <>
      <KpiTile
        icon={ClipboardCheck}
        tone="bg-warning-light text-warning"
        label={t('kpi.awaiting.label')}
        value={formatCount(i18n.language, stats?.byStatus.AWAITING_CONFIRMATION ?? 0)}
        hint={t('kpi.awaiting.hint')}
        isLoading={isLoading && stats === undefined}
      />
      <KpiTile
        icon={Truck}
        tone="bg-info-light text-info"
        label={t('kpi.shipping.label')}
        value={formatCount(i18n.language, stats?.byStatus.SHIPPING ?? 0)}
        hint={t('kpi.shipping.hint')}
        isLoading={isLoading && stats === undefined}
      />
    </>
  );
}
