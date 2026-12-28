import { Check, Clock, Gavel, PackageOpen, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatAmount, formatDateTime } from '@/features/disputes/format';
import type { DisputeCase, DisputeDecision } from '@/features/disputes/types';
import { Alert, Button, Card, ConfirmDialog, DataList, Input, Textarea } from '@/shared/ui';

/** Matches the API: "Từ chối Khiếu nại" needs a reason of at least five characters. */
const MIN_REJECT_REASON = 5;

type ApprovalDecision = Exclude<DisputeDecision, 'REJECT'>;

export interface CaseVerdictCardProps {
  dispute: DisputeCase;
  pendingDecision: DisputeDecision | null;
  onDecide: (decision: DisputeDecision, notes: string, approvedAmountMinor?: number) => void;
}

/**
 * "Đánh giá hệ thống" (Figma `400:20148`): the 150k ceiling, the Q52 quota of
 * two fast refunds per rolling twelve months, the near-expiry exception, and
 * whether the Q51 job will refund the case on its own.
 */
function AssessmentBox({ dispute }: { dispute: DisputeCase }) {
  const { t, i18n } = useTranslation('disputes');
  const box = dispute.assessment;
  const threshold = formatAmount(i18n.language, box.smallClaimThresholdMinor);
  const quota = { used: box.quotaUsed, limit: box.quotaLimit, months: box.quotaWindowMonths };

  return (
    <section className="flex flex-col gap-2" aria-labelledby="dispute-assessment-heading">
      <h3 id="dispute-assessment-heading" className="text-foreground text-body font-semibold">
        {t('cases.verdict.assessment')}
      </h3>
      {box.isSmallClaim ? (
        <Alert tone="success" title={t('cases.verdict.smallClaim.title', { threshold })}>
          <p>{t('cases.verdict.smallClaim.detail')}</p>
        </Alert>
      ) : (
        <Alert tone="info" title={t('cases.verdict.largeClaim.title', { threshold })}>
          <p>{t('cases.verdict.largeClaim.detail')}</p>
        </Alert>
      )}
      {box.isQuotaExceeded ? (
        <Alert tone="warning" title={t('cases.verdict.quota.exceeded', quota)}>
          <p>
            {box.isNearExpiryException
              ? t('cases.verdict.quota.nearExpiry')
              : t('cases.verdict.quota.exceededDetail')}
          </p>
        </Alert>
      ) : (
        <Alert tone="success" title={t('cases.verdict.quota.within', quota)}>
          <p>
            {box.isSmallClaim
              ? t('cases.verdict.quota.withinDetail')
              : t('cases.verdict.quota.withinLargeClaim')}
          </p>
        </Alert>
      )}
      {box.isFastTrack && box.autoResolveAt !== null && dispute.status === 'PENDING' ? (
        <p className="text-muted-foreground text-caption flex items-center gap-1">
          <Clock aria-hidden="true" className="size-3.5" />
          {t('cases.verdict.autoResolveAt', {
            at: formatDateTime(i18n.language, box.autoResolveAt),
          })}
        </p>
      ) : null}
    </section>
  );
}

/** A case no longer waiting: what was decided, by whom, and the return waybill. */
function DecidedPanel({ dispute }: { dispute: DisputeCase }) {
  const { t, i18n } = useTranslation('disputes');
  return (
    <DataList
      fallback={t('cases.verdict.decided.none')}
      entries={[
        {
          id: 'status',
          label: t('cases.verdict.decided.status'),
          value: t(`cases.status.${dispute.status}`),
        },
        {
          id: 'decidedAt',
          label: t('cases.verdict.decided.at'),
          value:
            dispute.decidedAt === null ? null : formatDateTime(i18n.language, dispute.decidedAt),
        },
        {
          id: 'actor',
          label: t('cases.verdict.decided.by'),
          value:
            dispute.decidedByActor === null
              ? null
              : t(`cases.verdict.decided.actor.${dispute.decidedByActor}`),
        },
        {
          id: 'destination',
          label: t('cases.verdict.destinationLabel'),
          value:
            dispute.refund === null
              ? null
              : t(`cases.verdict.destination.${dispute.refund.destinationType}`),
        },
        {
          id: 'approved',
          label: t('cases.verdict.decided.approvedAmount'),
          value:
            dispute.approvedAmountMinor === null
              ? null
              : `${formatAmount(i18n.language, dispute.approvedAmountMinor)}đ`,
        },
        {
          id: 'returnShipment',
          label: t('cases.verdict.decided.returnShipment'),
          value:
            dispute.returnShipment === null
              ? null
              : t('cases.verdict.decided.returnShipmentValue', {
                  code: dispute.returnShipment.trackingCode,
                  status: dispute.returnShipment.shippingStatus,
                }),
        },
        {
          id: 'note',
          label: t('cases.verdict.decided.note'),
          value: dispute.decisionNote,
          isStacked: true,
        },
      ]}
    />
  );
}

/**
 * "Phán quyết & Công cụ Hỗ trợ" (Figma `399:19857`, DR-0046 §6). The three
 * buttons are three outcomes: refund and the customer disposes of the goods,
 * refund and a return waybill is created, or reject with a reason. The
 * customer's own return choice is shown as a hint, not enforced: the officer
 * decides.
 *
 * Both approvals ask first, naming the package, the customer and the amount:
 * they cannot be undone, and after a decision the page moves on to the next
 * case, so a second click would land on another customer.
 */
export function CaseVerdictCard({ dispute, pendingDecision, onDecide }: CaseVerdictCardProps) {
  const { t, i18n } = useTranslation('disputes');
  const [confirming, setConfirming] = useState<ApprovalDecision | null>(null);
  const [notes, setNotes] = useState('');
  const [isRejectAttempted, setRejectAttempted] = useState(false);
  const [approvedAmount, setApprovedAmount] = useState('');

  const trimmed = notes.trim();
  const isBusy = pendingDecision !== null;
  const isOpen = dispute.status === 'PENDING';
  const rejectError =
    isRejectAttempted && trimmed.length < MIN_REJECT_REASON
      ? t('cases.verdict.rejectReasonRequired', { min: MIN_REJECT_REASON })
      : undefined;
  // DR-0057 B8: empty refunds the whole claim; a number refunds only that much.
  const parsedAmount = approvedAmount.trim() === '' ? undefined : Number(approvedAmount);
  const amountError =
    parsedAmount !== undefined &&
    (!Number.isInteger(parsedAmount) ||
      parsedAmount <= 0 ||
      parsedAmount > dispute.claimedAmountMinor)
      ? t('cases.verdict.partialAmountInvalid')
      : undefined;
  // A return always refunds the whole claim; only "customer disposes" can be partial.
  const confirmAmount =
    confirming === 'APPROVE_CUSTOMER_DISPOSES' && parsedAmount !== undefined
      ? parsedAmount
      : dispute.claimedAmountMinor;

  return (
    <Card isFlush className="flex flex-col">
      <div className="border-border flex items-center gap-2 border-b px-5 py-3">
        <Gavel aria-hidden="true" className="text-muted-foreground size-4" />
        <h2 className="text-heading text-foreground font-semibold">{t('cases.verdict.title')}</h2>
      </div>

      <div className="flex flex-col gap-5 p-5">
        <AssessmentBox dispute={dispute} />

        {isOpen ? (
          <>
            <Textarea
              label={t('cases.verdict.rejectReason')}
              placeholder={t('cases.verdict.rejectPlaceholder')}
              value={notes}
              maxLength={1000}
              rows={3}
              error={rejectError}
              disabled={isBusy}
              onChange={(event) => {
                setNotes(event.target.value);
              }}
            />

            <Input
              label={t('cases.verdict.partialAmount')}
              hint={t('cases.verdict.partialAmountHint')}
              inputMode="numeric"
              value={approvedAmount}
              error={amountError}
              disabled={isBusy}
              onChange={(event) => {
                setApprovedAmount(event.target.value.replace(/[^0-9]/g, ''));
              }}
            />

            <div className="flex flex-col gap-3">
              <Button
                size="lg"
                isFullWidth
                disabled={isBusy || amountError !== undefined}
                isLoading={pendingDecision === 'APPROVE_CUSTOMER_DISPOSES'}
                onClick={() => {
                  setConfirming('APPROVE_CUSTOMER_DISPOSES');
                }}
              >
                <Check aria-hidden="true" className="size-4" />
                {t('cases.verdict.approveDispose')}
              </Button>
              <div className="grid gap-3 sm:grid-cols-2">
                <Button
                  variant="outline"
                  disabled={isBusy}
                  isLoading={pendingDecision === 'APPROVE_WITH_RETURN'}
                  onClick={() => {
                    setConfirming('APPROVE_WITH_RETURN');
                  }}
                >
                  <PackageOpen aria-hidden="true" className="size-4" />
                  {t('cases.verdict.approveReturn')}
                </Button>
                <Button
                  variant="destructive"
                  disabled={isBusy}
                  isLoading={pendingDecision === 'REJECT'}
                  onClick={() => {
                    setRejectAttempted(true);
                    if (trimmed.length >= MIN_REJECT_REASON) onDecide('REJECT', trimmed);
                  }}
                >
                  <X aria-hidden="true" className="size-4" />
                  {t('cases.verdict.reject')}
                </Button>
              </div>
              <p className="text-muted-foreground text-caption">
                {dispute.isReturnRequired
                  ? t('cases.verdict.returnRequiredHint')
                  : t('cases.verdict.noReturnHint')}
                {dispute.refund === null
                  ? null
                  : ` ${t('cases.verdict.destinationHint', {
                      method: t(`cases.verdict.destination.${dispute.refund.destinationType}`),
                    })}`}
              </p>
            </div>
          </>
        ) : (
          <DecidedPanel dispute={dispute} />
        )}
      </div>

      {confirming === null ? null : (
        <ConfirmDialog
          tone="default"
          title={t(`cases.verdict.confirm.${confirming}.title`)}
          message={t(`cases.verdict.confirm.${confirming}.message`, {
            code: dispute.subOrder.code,
            customer: dispute.customer.fullName,
            amount: formatAmount(i18n.language, confirmAmount),
          })}
          confirmLabel={t('cases.verdict.confirm.submit')}
          cancelLabel={t('cases.verdict.confirm.cancel')}
          closeLabel={t('cases.verdict.confirm.close')}
          onCancel={() => {
            setConfirming(null);
          }}
          onConfirm={() => {
            // Closed before sending, so a double click cannot submit twice.
            setConfirming(null);
            if (confirming === 'APPROVE_CUSTOMER_DISPOSES') {
              onDecide(confirming, trimmed, parsedAmount);
            } else {
              onDecide(confirming, trimmed);
            }
          }}
        />
      )}
    </Card>
  );
}
