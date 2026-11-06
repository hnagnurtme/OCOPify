import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRefundAllocation } from '@/features/finance/api/use-finance-ops';
import { messageOf } from '@/features/finance/components/error-message';
import { formatMoney } from '@/features/finance/format';
import type { FinanceRefundRow, RefundScope } from '@/features/finance/types';
import { Alert, Button, DataList, Dialog, SegmentedControl, useToast } from '@/shared/ui';

/**
 * The split the API will store (DR-0045 §5): the platform gives back its
 * commission share, rounded down; the shop bears the rest. Shown before the
 * accountant confirms, recomputed by the server on save.
 */
export function previewSplit(
  amountMinor: number,
  commissionRateBps: number,
): { vendorMinor: number; platformMinor: number } {
  const platformMinor = Math.floor((amountMinor * commissionRateBps) / 10_000);
  return { vendorMinor: amountMinor - platformMinor, platformMinor };
}

/**
 * "Xác nhận Bồi hoàn Bán phần" (Figma `292:15709`), as an allocation: the desk
 * records the scope and the pro-rata split; the money itself is paid by the
 * dispute desk's `resolve` (DR-0043), so the button says "Xác nhận phân bổ".
 */
export function RefundAllocationDialog({
  refund,
  onClose,
}: {
  refund: FinanceRefundRow;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const allocate = useRefundAllocation();
  const basis = refund.subOrderPayableMinor ?? 0;
  const [scope, setScope] = useState<RefundScope>(
    refund.vendorBorneMinor !== null
      ? refund.refundScope
      : refund.amountMinor < basis
        ? 'PARTIAL'
        : 'FULL',
  );
  const split = previewSplit(refund.amountMinor, refund.commissionRateBps ?? 0);
  const isInvalid =
    refund.amountMinor > basis || (scope === 'PARTIAL' && refund.amountMinor >= basis);
  const money = (value: number) => formatMoney(i18n.language, value);

  return (
    <Dialog
      title={t('refunds.allocation.title')}
      closeLabel={t('common.close')}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button
            disabled={isInvalid}
            isLoading={allocate.isPending}
            onClick={() => {
              allocate.mutate(
                { id: refund.id, refundScope: scope },
                {
                  onSuccess: () => {
                    showToast({
                      type: 'success',
                      message: t('refunds.allocation.done', { code: refund.refundCode }),
                    });
                    onClose();
                  },
                },
              );
            }}
          >
            {t('refunds.allocation.confirm')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="text-center">
          <p className="text-muted-foreground text-body">{t('refunds.allocation.total')}</p>
          <p className="text-display text-foreground tabular-nums">{money(refund.amountMinor)}</p>
        </div>

        <SegmentedControl
          value={scope}
          onValueChange={(value) => {
            setScope(value === 'PARTIAL' ? 'PARTIAL' : 'FULL');
          }}
          options={[
            { value: 'FULL', label: t('refunds.scope.FULL') },
            { value: 'PARTIAL', label: t('refunds.scope.PARTIAL') },
          ]}
        />

        <DataList
          entries={[
            { id: 'basis', label: t('refunds.allocation.basis'), value: money(basis) },
            {
              id: 'rate',
              label: t('refunds.allocation.rate'),
              value: t('refunds.allocation.rateValue', {
                rate: ((refund.commissionRateBps ?? 0) / 100).toLocaleString(i18n.language),
              }),
            },
            {
              id: 'vendor',
              label: t('refunds.allocation.vendorShare'),
              value: money(split.vendorMinor),
            },
            {
              id: 'platform',
              label: t('refunds.allocation.platformShare'),
              value: money(split.platformMinor),
            },
          ]}
        />

        {isInvalid ? (
          <Alert tone="danger">{t('refunds.allocation.invalid')}</Alert>
        ) : (
          <Alert tone="warning">{t('refunds.allocation.notice')}</Alert>
        )}
        {allocate.isError ? (
          <Alert tone="danger">{messageOf(allocate.error, t('refunds.allocation.failed'))}</Alert>
        ) : null}
      </div>
    </Dialog>
  );
}
