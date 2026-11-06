import { ArrowDownLeft, ArrowUpRight, Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatMoney, formatRelativeTime } from '@/features/finance/format';
import type { FinanceActivity } from '@/features/finance/types';
import { Card, EmptyState, Skeleton } from '@/shared/ui';

export interface EscrowActivityCardProps {
  activity: readonly FinanceActivity[] | undefined;
  isLoading: boolean;
  /** The moment "2 giờ trước" is measured from; a prop so a test can pin it. */
  now: Date;
}

const ICON_CLASS = 'size-4';

function iconOf(entry: FinanceActivity) {
  if (entry.entryType === 'REFUND_OUT') return <Undo2 aria-hidden className={ICON_CLASS} />;
  if (entry.direction === 'DEBIT') return <ArrowUpRight aria-hidden className={ICON_CLASS} />;
  return <ArrowDownLeft aria-hidden className={ICON_CLASS} />;
}

/**
 * "Hoạt động Ký quỹ gần nhất" (Figma `287:12533`): the latest ledger entries
 * on the escrow account. Figma's "Đóng băng" row has no source — freezing
 * writes no ledger entry (DR-0045 Lệch).
 */
export function EscrowActivityCard({ activity, isLoading, now }: EscrowActivityCardProps) {
  const { t, i18n } = useTranslation('finance');
  const language = i18n.language;
  const entries = activity ?? [];

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground">{t('overview.activity.title')}</h2>
        <p className="text-muted-foreground text-label">{t('overview.activity.subtitle')}</p>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-2" aria-busy="true">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : entries.length === 0 ? (
        <EmptyState isInline title={t('overview.activity.empty')} />
      ) : (
        <ul className="flex flex-col gap-3">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-start gap-3">
              <span
                className={
                  entry.direction === 'CREDIT'
                    ? 'bg-info-light text-info rounded-pill p-2'
                    : 'bg-primary-light text-primary rounded-pill p-2'
                }
              >
                {iconOf(entry)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body text-foreground">
                  {t(`overview.activity.types.${entry.entryType}`, {
                    amount: formatMoney(language, entry.amountMinor),
                    vendor: entry.vendor?.name ?? t('overview.activity.platform'),
                  })}
                </p>
                <p className="text-muted-foreground text-label">
                  {entry.subOrderCode === null
                    ? formatRelativeTime(language, entry.occurredAt, now)
                    : t('overview.activity.meta', {
                        code: entry.subOrderCode,
                        when: formatRelativeTime(language, entry.occurredAt, now),
                      })}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
