import { Banknote, TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { KpiTile } from '@/features/vendor-dashboard/components/kpi-tile';
import { formatMoney } from '@/features/vendor-dashboard/format';
import { DASHBOARD_PERIOD } from '@/features/vendor-dashboard/period';
import { useFinanceSummary } from '@/features/vendor-finance';
import { Alert } from '@/shared/ui';

/**
 * The two tiles of `KPI-Grid` that print money.
 *
 * The query lives inside this component rather than in the page, and the page
 * renders the component only inside `<CanAction I="manage" a="Payout">`. That
 * is not a styling choice: `/api/v1/vendor/finance/**` is guarded by the same
 * ability, so a STAFF session that rendered these tiles would fire two
 * requests that come back 403 and paint an error band on a screen the plan
 * says STAFF may open (plan/08 §4.3). Not rendering the component at all is
 * what keeps the request from being made.
 */
export function MoneyKpiTiles() {
  const { t, i18n } = useTranslation('vendorDashboard');
  const summary = useFinanceSummary(DASHBOARD_PERIOD);

  if (summary.isError) {
    return (
      <Alert tone="danger" className="sm:col-span-2">
        {t('common.loadFailed')}
      </Alert>
    );
  }

  const data = summary.data;

  return (
    <>
      <KpiTile
        icon={TrendingUp}
        tone="bg-primary-light text-primary"
        label={t('kpi.revenue.label')}
        value={formatMoney(i18n.language, data?.periodRevenueMinor ?? 0)}
        hint={t('kpi.revenue.hint')}
        isLoading={data === undefined}
      />
      <KpiTile
        icon={Banknote}
        tone="bg-success-light text-success"
        label={t('kpi.available.label')}
        value={formatMoney(i18n.language, data?.availableBalanceMinor ?? 0)}
        hint={t('kpi.available.hint')}
        isLoading={data === undefined}
      />
    </>
  );
}
