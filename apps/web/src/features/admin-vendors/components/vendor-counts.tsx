import { CircleCheck, Hourglass, PowerOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useVendorCounts } from '@/features/admin-vendors/api/use-vendor-counts';
import { formatCount } from '@/features/admin-vendors/format';
import {
  VENDOR_OPERATIONAL_STATUSES,
  type VendorOperationalStatus,
} from '@/features/admin-vendors/types';
import { Button, StatTile, type BadgeTone } from '@/shared/ui';

const ICON: Record<VendorOperationalStatus, LucideIcon> = {
  READY_FOR_SALE: CircleCheck,
  ONBOARDING: Hourglass,
  OFFLINE: PowerOff,
};

export interface VendorCountsProps {
  activeStatus: VendorOperationalStatus | undefined;
  onSelect: (status: VendorOperationalStatus) => void;
}

/**
 * Three tiles, each a shortcut to the table filtered to that status. While a
 * count is unknown the tile shows a skeleton, never `0`: printing 0 before the
 * answer is a claim. A failed count prints the empty marker for the same reason.
 * "Đang tắt" turns amber above zero: an OFFLINE shop has taken every product
 * off the storefront and nobody should let that number drift unnoticed.
 */
export function VendorCounts({ activeStatus, onSelect }: VendorCountsProps) {
  const { t, i18n } = useTranslation('adminVendors');
  const counts = useVendorCounts();

  return (
    <section aria-label={t('counts.heading')} className="grid gap-4 sm:grid-cols-3">
      {VENDOR_OPERATIONAL_STATUSES.map((status) => {
        const count = counts[status];
        const isWarning = status === 'OFFLINE' && (count.total ?? 0) > 0;
        const tone: BadgeTone = isWarning
          ? 'warning'
          : status === 'READY_FOR_SALE'
            ? 'success'
            : 'primary';

        return (
          <StatTile
            key={status}
            label={t(`counts.${status}`)}
            value={
              count.total === undefined
                ? t('counts.unknown')
                : formatCount(i18n.language, count.total)
            }
            isLoading={count.isPending}
            icon={ICON[status]}
            iconTone={tone}
          >
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={activeStatus === status}
              aria-label={t('counts.filterLabel', { status: t(`counts.${status}`) })}
              onClick={() => {
                onSelect(status);
              }}
            >
              {t('counts.filter')}
            </Button>
          </StatTile>
        );
      })}
    </section>
  );
}
