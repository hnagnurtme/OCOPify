import { useTranslation } from 'react-i18next';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import { HealthWidget } from '@/features/vendor-dashboard/components/health-widget';
import { MoneyKpiTiles } from '@/features/vendor-dashboard/components/money-kpi-tiles';
import { OcopAlert } from '@/features/vendor-dashboard/components/ocop-alert';
import { OrderKpiTiles } from '@/features/vendor-dashboard/components/order-kpi-tiles';
import { RecentOrdersCard } from '@/features/vendor-dashboard/components/recent-orders-card';
import { RevenueTrendCard } from '@/features/vendor-dashboard/components/revenue-trend-card';
import { SlaAlert } from '@/features/vendor-dashboard/components/sla-alert';
import { useVendorOrderStats } from '@/features/vendor-orders';
import { Alert, CanAction, PageHeader, PageShell } from '@/shared/ui';

/**
 * "Tổng quan" — Figma `200:13299`.
 *
 * Six blocks in the order the drawing stacks them: the two alert bands, the
 * four KPI tiles, the revenue trend beside the health widget, then the five
 * most recent orders. Not one of them adds an endpoint: every figure comes
 * from `GET /vendor/orders/stats`, `GET /vendor/orders?limit=5`,
 * `GET /vendor/finance/summary` and `GET /vendor/finance/revenue-series`,
 * which the two lanes before this one already built (plan/08 §4.3).
 *
 * `GET /vendor/orders/stats` is asked for once, here, and handed down: three
 * blocks read it, and three components each running the query would be three
 * answers that can disagree mid-render.
 *
 * Money is behind `can('manage', 'Payout')`, which only an OWNER holds. The
 * guard is a `CanAction` around the components rather than a condition inside
 * them, because `/api/v1/vendor/finance/**` is guarded by the same ability: a
 * STAFF session that rendered them would fire two requests that come back 403.
 * STAFF still opens this page — they simply see the work, not the takings.
 */
export function VendorDashboardPage() {
  const { t } = useTranslation('vendorDashboard');
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

  const stats = useVendorOrderStats();

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
        />
      }
    >
      {stats.isError ? <Alert tone="danger">{t('common.loadFailed')}</Alert> : null}

      <SlaAlert stats={stats.data} />
      <OcopAlert />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <OrderKpiTiles stats={stats.data} isLoading={stats.isPending} />
        <CanAction I="manage" a="Payout">
          <MoneyKpiTiles />
        </CanAction>
      </div>

      {/* The trend takes two thirds and the health widget one, so the bars stay
          readable; below `xl` they stack rather than shrink. With no `Payout`
          permission the trend is absent and the widget keeps its own column —
          an empty card in its place would read as a block that failed to
          load. */}
      <div className="grid gap-4 xl:grid-cols-3">
        <CanAction I="manage" a="Payout">
          <div className="xl:col-span-2">
            <RevenueTrendCard />
          </div>
        </CanAction>
        <HealthWidget stats={stats.data} isLoading={stats.isPending} />
      </div>

      <RecentOrdersCard />
    </PageShell>
  );
}
