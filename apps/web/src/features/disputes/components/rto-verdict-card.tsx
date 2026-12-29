import { Scale, Truck, UserX } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatAmount } from '@/features/disputes/format';
import type { RtoAssessment, RtoVerdict } from '@/features/disputes/types';
import { Alert, Button, Card, ConfirmDialog } from '@/shared/ui';

export interface RtoVerdictCardProps {
  assessment: RtoAssessment;
  pendingVerdict: RtoVerdict | null;
  onAssess: (verdict: RtoVerdict) => void;
}

/**
 * "Phân xử Cước phí RTO" (Figma `399:20051`). The two legs and their sum,
 * then two verdicts. Figma's orange / blue fills become the `destructive` and
 * `primary` primitives (rule 12 §B). A row already assessed shows its outcome.
 * A refused COD parcel was never paid: nothing is refunded, and the platform
 * bears the fee when the customer is at fault (DR-0057 A6).
 *
 * Both verdicts ask first, naming the parcel, the customer and who pays: they
 * settle money and cannot be undone.
 */
export function RtoVerdictCard({ assessment, pendingVerdict, onAssess }: RtoVerdictCardProps) {
  const { t, i18n } = useTranslation('disputes');
  const money = (value: number) => `${formatAmount(i18n.language, value)} VND`;
  const fee = money(assessment.disputedFeeMinor);
  const isBusy = pendingVerdict !== null;
  const [confirming, setConfirming] = useState<RtoVerdict | null>(null);
  const consequence: Record<RtoVerdict, string> = {
    CUSTOMER_FAULT: t(
      assessment.isCod
        ? 'returns.verdict.customerFaultCodHint'
        : 'returns.verdict.customerFaultHint',
      { fee },
    ),
    CARRIER_FAULT: t(
      assessment.isCod ? 'returns.verdict.carrierFaultCodHint' : 'returns.verdict.carrierFaultHint',
      { fee },
    ),
  };

  return (
    <Card isFlush className="flex flex-col">
      <div className="border-border flex items-center gap-2 border-b px-5 py-3">
        <Scale aria-hidden="true" className="text-muted-foreground size-4" />
        <h2 className="text-heading text-foreground font-semibold">{t('returns.verdict.title')}</h2>
      </div>

      <div className="flex flex-col gap-6 p-5">
        <dl className="border-border bg-muted/40 rounded-surface flex flex-col gap-2 border p-4">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground text-body">{t('returns.verdict.outbound')}</dt>
            <dd className="text-foreground text-body font-medium">
              {money(assessment.outboundFeeMinor)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground text-body">{t('returns.verdict.return')}</dt>
            <dd className="text-foreground text-body font-medium">
              {money(assessment.returnFeeMinor)}
            </dd>
          </div>
          <div className="border-border flex items-center justify-between gap-3 border-t pt-3">
            <dt className="text-foreground text-body font-semibold">
              {t('returns.verdict.total')}
            </dt>
            <dd className="text-destructive text-title font-bold">{fee}</dd>
          </div>
        </dl>

        {assessment.status === 'PENDING' ? (
          <section className="flex flex-col gap-4" aria-labelledby="rto-verdict-heading">
            <h3
              id="rto-verdict-heading"
              className="text-foreground text-body text-center font-semibold"
            >
              {t('returns.verdict.decide')}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Button
                  variant="destructive"
                  size="lg"
                  isFullWidth
                  disabled={isBusy}
                  isLoading={pendingVerdict === 'CUSTOMER_FAULT'}
                  onClick={() => {
                    setConfirming('CUSTOMER_FAULT');
                  }}
                >
                  <UserX aria-hidden="true" className="size-4" />
                  {t('returns.verdict.customerFault')}
                </Button>
                <p className="text-muted-foreground text-caption text-center">
                  {consequence.CUSTOMER_FAULT}
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <Button
                  size="lg"
                  isFullWidth
                  disabled={isBusy}
                  isLoading={pendingVerdict === 'CARRIER_FAULT'}
                  onClick={() => {
                    setConfirming('CARRIER_FAULT');
                  }}
                >
                  <Truck aria-hidden="true" className="size-4" />
                  {t('returns.verdict.carrierFault')}
                </Button>
                <p className="text-muted-foreground text-caption text-center">
                  {consequence.CARRIER_FAULT}
                </p>
              </div>
            </div>
          </section>
        ) : (
          <Alert
            tone={assessment.status === 'CARRIER_FAULT' ? 'info' : 'warning'}
            title={t(`returns.status.${assessment.status}`)}
          >
            <p>
              {assessment.status === 'CUSTOMER_FAULT' && assessment.isCod
                ? t('returns.verdict.chargedPlatform', { fee })
                : assessment.status === 'CUSTOMER_FAULT' && assessment.customerChargeMinor !== null
                  ? t('returns.verdict.chargedCustomer', {
                      fee: money(assessment.customerChargeMinor),
                    })
                  : assessment.status === 'CARRIER_FAULT' &&
                      assessment.carrierCompensationMinor !== null
                    ? t('returns.verdict.chargedCarrier', {
                        fee: money(assessment.carrierCompensationMinor),
                      })
                    : t('returns.verdict.closed')}
            </p>
          </Alert>
        )}
      </div>

      {confirming === null ? null : (
        <ConfirmDialog
          tone={confirming === 'CUSTOMER_FAULT' ? 'danger' : 'default'}
          title={t(`returns.verdict.confirm.${confirming}`)}
          message={t('returns.verdict.confirm.message', {
            code: assessment.shipment.trackingCode,
            customer: assessment.customer.fullName,
            consequence: consequence[confirming],
          })}
          confirmLabel={t('returns.verdict.confirm.submit')}
          cancelLabel={t('cases.verdict.confirm.cancel')}
          closeLabel={t('cases.verdict.confirm.close')}
          onCancel={() => {
            setConfirming(null);
          }}
          onConfirm={() => {
            // Closed before sending, so a double click cannot submit twice.
            setConfirming(null);
            onAssess(confirming);
          }}
        />
      )}
    </Card>
  );
}
