import { useTranslation } from 'react-i18next';

import { PayoutBatchDetailView } from '@/features/finance/components/payout-batch-detail';
import { PayoutBatchesPanel } from '@/features/finance/components/payout-batches-panel';
import { ShippingAdjustmentsPanel } from '@/features/finance/components/shipping-adjustments-panel';
import { useFilterParams } from '@/features/finance/hooks/use-filter-params';
import { PageHeader, PageShell, Tabs } from '@/shared/ui';

const TABS = ['batches', 'shipping'] as const;
type PayoutTab = (typeof TABS)[number];

function toTab(value: string | null): PayoutTab {
  return TABS.find((tab) => tab === value) ?? 'batches';
}

/**
 * "Đối soát & Chi trả" — `/finance/payouts` (Figma `287:10966`, step 4c).
 *
 * Two tabs: the payout periods, and the shipping fee differences of
 * `504:51006` (plan/10 §5.1 puts that frame under this entry). A period opens
 * in place with `?batch=<id>` — its lines, approval dialogs and statements —
 * so no route is added to `router.tsx` (Pha 4 convergence rule).
 */
export function FinancePayoutsPage() {
  const { t } = useTranslation('finance');
  const filters = useFilterParams({ dropOnChange: [] });
  const tab = toTab(filters.params.get('tab'));
  const batchId = filters.params.get('batch');

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('payouts.subtitle')} />}>
      {batchId !== null && tab === 'batches' ? (
        <PayoutBatchDetailView batchId={batchId} backTo={filters.linkTo({ batch: undefined })} />
      ) : (
        <Tabs
          label={t('payouts.tabs.label')}
          value={tab}
          options={[
            { value: 'batches', label: t('payouts.tabs.batches') },
            { value: 'shipping', label: t('payouts.tabs.shipping') },
          ]}
          onValueChange={(next) => {
            const params = new URLSearchParams();
            if (next !== 'batches') params.set('tab', next);
            filters.setParams(params);
          }}
        >
          {tab === 'batches' ? (
            <PayoutBatchesPanel filters={filters} />
          ) : (
            <ShippingAdjustmentsPanel filters={filters} />
          )}
        </Tabs>
      )}
    </PageShell>
  );
}
