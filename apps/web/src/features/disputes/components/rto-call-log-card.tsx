import { MessageSquareQuote, PhoneCall, PhoneMissed } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatDateTime } from '@/features/disputes/format';
import type { RtoAssessment } from '@/features/disputes/types';
import { Badge, Card, EmptyState } from '@/shared/ui';

export interface RtoCallLogCardProps {
  assessment: RtoAssessment;
}

/**
 * "Minh chứng" of an RTO (Figma `399:19994`): the courier's calls, newest
 * first, then what the customer told support about this order. The calls
 * come from the mock carrier (Q53), so the subtitle says so instead of
 * Figma's "Theo ghi nhận từ API hệ thống tổng đài" — TODO(Q53).
 */
export function RtoCallLogCard({ assessment }: RtoCallLogCardProps) {
  const { t, i18n } = useTranslation('disputes');
  const calls = assessment.calls;

  return (
    <Card isFlush className="flex flex-col">
      <div className="border-border border-b px-5 py-3">
        <h2 className="text-heading text-foreground font-semibold">
          {t('returns.evidence.title')}
        </h2>
      </div>

      <div className="bg-muted/40 border-border flex items-center justify-between gap-3 border-b p-4">
        <div>
          <p className="text-foreground text-body font-semibold">
            {t('returns.evidence.callsTitle', { carrier: assessment.shipment.carrierCode })}
          </p>
          <p className="text-muted-foreground text-caption">{t('returns.evidence.callsSource')}</p>
        </div>
        <Badge tone="neutral">{t('returns.evidence.callCount', { count: calls.length })}</Badge>
      </div>

      <div className="p-4">
        {calls.length === 0 ? (
          <EmptyState isInline title={t('returns.evidence.noCalls')} />
        ) : (
          <ol
            className="flex flex-col gap-4"
            aria-label={t('returns.evidence.callsTitle', {
              carrier: assessment.shipment.carrierCode,
            })}
          >
            {calls.map((call, index) => {
              const answered = call.outcome === 'ANSWERED';
              const Icon = answered ? PhoneCall : PhoneMissed;
              return (
                <li key={call.id} className="flex gap-3">
                  <span
                    className={
                      answered
                        ? 'bg-muted text-muted-foreground rounded-pill flex size-8 shrink-0 items-center justify-center'
                        : 'bg-destructive-light text-destructive rounded-pill flex size-8 shrink-0 items-center justify-center'
                    }
                  >
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-foreground text-body font-medium">
                      {t('returns.evidence.callLine', {
                        index: calls.length - index,
                        outcome: t(`returns.outcome.${call.outcome}`),
                      })}
                    </p>
                    <p className="text-muted-foreground text-caption">
                      {t('returns.evidence.callMeta', {
                        at: formatDateTime(i18n.language, call.calledAt),
                        seconds: call.durationSeconds,
                      })}
                    </p>
                    {call.note === null || call.note === '' ? null : (
                      <p className="text-muted-foreground text-caption pt-1 italic">
                        {t('returns.evidence.carrierNote', { note: call.note })}
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="bg-muted/40 border-border border-t p-4">
        <div className="border-border bg-card rounded-surface shadow-raised border p-3">
          <p className="text-foreground text-body flex items-center gap-1.5 font-semibold">
            <MessageSquareQuote aria-hidden="true" className="size-3.5" />
            {t('returns.evidence.customerReports')}
          </p>
          {assessment.customerReports.length === 0 ? (
            <p className="text-muted-foreground text-body pt-1">
              {t('returns.evidence.noCustomerReports')}
            </p>
          ) : (
            <ul className="flex flex-col gap-2 pt-1.5">
              {assessment.customerReports.map((report) => (
                <li
                  key={`${report.createdAt}-${report.body}`}
                  className="border-info-border text-foreground text-body border-l-2 pl-2 italic"
                >
                  “{report.body}”
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
