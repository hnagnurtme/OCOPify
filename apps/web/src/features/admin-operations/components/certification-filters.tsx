import { useTranslation } from 'react-i18next';

import {
  CERTIFICATION_KINDS,
  CERTIFICATION_STATES,
  CERTIFICATION_WINDOWS,
  type CertificationFilter,
} from '@/features/admin-operations/types';
import { SegmentedControl, Select } from '@/shared/ui';

export interface CertificationFiltersProps {
  filter: CertificationFilter;
  onChange: (key: 'within' | 'kind' | 'state', value: string | undefined) => void;
}

/**
 * Figma's "30 ngày tới" becomes a 30 / 60 / 90 switch (DR-0042 §7, default 90
 * per Lệch #39), and "Lọc" becomes the two filters the API takes: certificate
 * kind and state.
 */
export function CertificationFilters({ filter, onChange }: CertificationFiltersProps) {
  const { t } = useTranslation('adminOperations');

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label={t('certifications.filters.window')}
        className="w-full sm:w-auto"
      >
        <SegmentedControl
          value={String(filter.withinDays)}
          options={CERTIFICATION_WINDOWS.map((days) => ({
            value: String(days),
            label: t('certifications.filters.windowOption', { days }),
          }))}
          onValueChange={(value) => {
            onChange('within', value);
          }}
        />
      </div>
      <Select
        size="sm"
        aria-label={t('certifications.filters.kind')}
        className="sm:w-44"
        value={filter.kind ?? ''}
        options={[
          { value: '', label: t('certifications.filters.kindAll') },
          ...CERTIFICATION_KINDS.map((kind) => ({
            value: kind,
            label: t(`certifications.kind.${kind}`),
          })),
        ]}
        onChange={(event) => {
          onChange('kind', event.target.value);
        }}
      />
      <Select
        size="sm"
        aria-label={t('certifications.filters.state')}
        className="sm:w-44"
        value={filter.state ?? ''}
        options={[
          { value: '', label: t('certifications.filters.stateAll') },
          ...CERTIFICATION_STATES.map((state) => ({
            value: state,
            label: t(`certifications.filters.stateOption.${state}`),
          })),
        ]}
        onChange={(event) => {
          onChange('state', event.target.value);
        }}
      />
    </div>
  );
}
