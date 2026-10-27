import { useTranslation } from 'react-i18next';

import { formatDateTime } from '@/features/vendor-orders/format';
import type { VendorOrderHistoryEntry } from '@/features/vendor-orders/types';

export interface OrderTimelineProps {
  entries: readonly VendorOrderHistoryEntry[];
  language: string;
}

/**
 * `order_state_history` as the shop reads it, oldest first.
 *
 * The status words come from the locale file rather than from the row, and an
 * unknown value falls back to the raw string: this table also records steps
 * the buyer, the courier and the escrow job took, and their vocabulary is
 * wider than the sub-order statuses this screen names.
 */
export function OrderTimeline({ entries, language }: OrderTimelineProps) {
  const { t } = useTranslation('vendorOrders');

  if (entries.length === 0) {
    return <p className="text-muted-foreground text-label">{t('detail.noHistory')}</p>;
  }

  return (
    <ol className="border-border space-y-3 border-l pl-4">
      {entries.map((entry) => (
        <li key={entry.id} className="relative">
          <span
            className="bg-primary absolute -left-5 top-2 size-2 rounded-full"
            aria-hidden="true"
          />
          <p className="text-foreground text-body">
            {t(`status.${entry.toStatus}`, { defaultValue: entry.toStatus })}
          </p>
          <p className="text-muted-foreground text-label">
            {formatDateTime(language, entry.createdAt) ?? ''} ·{' '}
            {t(`actor.${entry.actorType}`, { defaultValue: entry.actorType })}
          </p>
          {entry.reason === null ? null : (
            <p className="text-muted-foreground text-label">{entry.reason}</p>
          )}
        </li>
      ))}
    </ol>
  );
}
