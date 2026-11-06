import { Check, Gavel, PackageOpen, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { formatAmount } from '@/features/disputes/format';
import type { DisputeCase, DisputeDecision } from '@/features/disputes/types';
import { Alert, Button, Card, Textarea } from '@/shared/ui';

/** Matches the API: "Từ chối Khiếu nại" needs a reason of at least five characters. */
const MIN_REJECT_REASON = 5;

export interface CaseVerdictCardProps {
  dispute: DisputeCase;
  smallClaimThresholdMinor: number;
  pendingDecision: DisputeDecision | null;
  onDecide: (decision: DisputeDecision, notes: string) => void;
}

/**
 * "Phán quyết & Công cụ Hỗ trợ" (Figma `399:19857`, DR-0046 §3).
 *
 * The two approve buttons differ only in the return flag the customer chose
 * when filing; the one that does not fit is disabled with a line saying why.
 * "Đánh giá hệ thống" draws only the 150k box — the yearly quota and the
 * near-expiry exception need Pha 3f data (TODO(Q52)).
 */
export function CaseVerdictCard({
  dispute,
  smallClaimThresholdMinor,
  pendingDecision,
  onDecide,
}: CaseVerdictCardProps) {
  const { t, i18n } = useTranslation('disputes');
  const [notes, setNotes] = useState('');
  const [isRejectAttempted, setRejectAttempted] = useState(false);

  const trimmed = notes.trim();
  const isBusy = pendingDecision !== null;
  const rejectError =
    isRejectAttempted && trimmed.length < MIN_REJECT_REASON
      ? t('cases.verdict.rejectReasonRequired', { min: MIN_REJECT_REASON })
      : undefined;
  const threshold = formatAmount(i18n.language, smallClaimThresholdMinor);

  return (
    <Card isFlush className="flex flex-col">
      <div className="border-border bg-info-light flex items-center gap-2 border-b px-5 py-3">
        <Gavel aria-hidden="true" className="text-info size-4" />
        <h2 className="text-heading text-info uppercase">{t('cases.verdict.title')}</h2>
      </div>

      <div className="flex flex-col gap-5 p-5">
        <section className="flex flex-col gap-2" aria-labelledby="dispute-assessment-heading">
          <h3
            id="dispute-assessment-heading"
            className="text-muted-foreground text-caption font-semibold uppercase"
          >
            {t('cases.verdict.assessment')}
          </h3>
          {dispute.isSmallClaim ? (
            <Alert tone="success" title={t('cases.verdict.smallClaim.title', { threshold })}>
              <p>{t('cases.verdict.smallClaim.detail')}</p>
            </Alert>
          ) : (
            <Alert tone="info" title={t('cases.verdict.largeClaim.title', { threshold })}>
              <p>{t('cases.verdict.largeClaim.detail')}</p>
            </Alert>
          )}
        </section>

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

        <div className="flex flex-col gap-3">
          <Button
            size="lg"
            isFullWidth
            disabled={isBusy || dispute.isReturnRequired}
            isLoading={pendingDecision === 'APPROVE_CUSTOMER_DISPOSES'}
            onClick={() => {
              onDecide('APPROVE_CUSTOMER_DISPOSES', trimmed);
            }}
          >
            <Check aria-hidden="true" className="size-4" />
            {t('cases.verdict.approveDispose')}
          </Button>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button
              variant="outline"
              disabled={isBusy || !dispute.isReturnRequired}
              isLoading={pendingDecision === 'APPROVE_WITH_RETURN'}
              onClick={() => {
                onDecide('APPROVE_WITH_RETURN', trimmed);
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
          </p>
        </div>
      </div>
    </Card>
  );
}
