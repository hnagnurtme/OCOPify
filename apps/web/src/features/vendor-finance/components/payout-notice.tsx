import { useTranslation } from 'react-i18next';

import type { VendorFinanceSummary } from '@/features/vendor-finance/types';
import { Alert } from '@/shared/ui';

export interface PayoutNoticeProps {
  policy: VendorFinanceSummary['payoutPolicy'] | undefined;
}

/**
 * Figma `200:14224` writes a period code here — "Chu kỳ đối soát hiện tại: Kỳ
 * 1 tháng 02/2026". Nothing in the database can produce one: payouts are
 * written per sub-order, there is no batch record and no period field
 * (plan/08 §3.2). The notice therefore states the mechanism that really
 * governs the money — delivered, held for 72 hours, COD reconciled, no open
 * dispute — which is the sequence the four gates of `EscrowSchedulerService`
 * check.
 */
export function PayoutNotice({ policy }: PayoutNoticeProps) {
  const { t } = useTranslation('vendorFinance');

  if (policy === undefined) return null;

  return (
    <Alert tone="info">
      <p className="text-body font-semibold">{t('notice.title')}</p>
      <ol className="text-body mt-1 list-decimal space-y-1 ps-5">
        <li>{t('notice.steps.delivered')}</li>
        <li>{t('notice.steps.hold', { hours: policy.holdHours })}</li>
        {policy.requiresCodReconciliation ? <li>{t('notice.steps.codSettled')}</li> : null}
        {policy.pausedByDispute ? <li>{t('notice.steps.noDispute')}</li> : null}
        <li>{t('notice.steps.released')}</li>
      </ol>
      <p className="text-label text-foreground-secondary mt-2">{t('notice.perSubOrder')}</p>
    </Alert>
  );
}
