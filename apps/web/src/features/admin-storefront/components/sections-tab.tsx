import { LayoutGrid } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { EmptyState, Stack } from '@/shared/ui';

import { TabHeading } from './tab-heading';

/**
 * "Phân khu Nổi bật" (`449:23138`) has no table behind it yet: what a section
 * is — a hand-picked block, a rule, a flash sale — waits on Q39 (plan/09
 * §3.5). Until then the tab says so instead of drawing controls that cannot
 * save. `categories.is_active` is deliberately not used as a stand-in: turning
 * it off hides every product in the category from the platform.
 */
export function SectionsTab() {
  const { t } = useTranslation('adminStorefront');

  return (
    <Stack gap="normal">
      <TabHeading title={t('sections.title')} description={t('sections.description')} />
      <EmptyState
        icon={<LayoutGrid className="size-8" aria-hidden="true" />}
        title={t('sections.pending.title')}
        description={t('sections.pending.description')}
      />
    </Stack>
  );
}
