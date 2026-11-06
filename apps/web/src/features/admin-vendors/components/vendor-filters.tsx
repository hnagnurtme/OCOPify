import { useTranslation } from 'react-i18next';

import type { FilterKey } from '@/features/admin-vendors/hooks/use-vendor-params';
import {
  VENDOR_OPERATIONAL_STATUSES,
  type AdminVendorFilter,
} from '@/features/admin-vendors/types';
import { Select } from '@/shared/ui';

export interface VendorFiltersProps {
  filter: AdminVendorFilter;
  onChange: (key: FilterKey, value: string | undefined) => void;
}

function flagValue(flag: boolean | undefined): string {
  return flag === undefined ? '' : String(flag);
}

/**
 * The three `Select`s of the toolbar. An empty value is "all", which the hook
 * turns into "do not send the key": the API rejects `operationalStatus=''`.
 */
export function VendorFilters({ filter, onChange }: VendorFiltersProps) {
  const { t } = useTranslation('adminVendors');
  const flagOptions = (allLabel: string) => [
    { value: '', label: allLabel },
    { value: 'true', label: t('filters.yes') },
    { value: 'false', label: t('filters.no') },
  ];

  return (
    <>
      <Select
        size="sm"
        aria-label={t('filters.status')}
        value={filter.status ?? ''}
        options={[
          { value: '', label: t('filters.allStatuses') },
          ...VENDOR_OPERATIONAL_STATUSES.map((status) => ({
            value: status,
            label: t(`status.${status}`),
          })),
        ]}
        onChange={(event) => {
          onChange('status', event.target.value);
        }}
      />
      <Select
        size="sm"
        aria-label={t('filters.active')}
        value={flagValue(filter.active)}
        options={flagOptions(t('filters.allActive'))}
        onChange={(event) => {
          onChange('active', event.target.value);
        }}
      />
      <Select
        size="sm"
        aria-label={t('filters.featured')}
        value={flagValue(filter.featured)}
        options={flagOptions(t('filters.allFeatured'))}
        onChange={(event) => {
          onChange('featured', event.target.value);
        }}
      />
    </>
  );
}
