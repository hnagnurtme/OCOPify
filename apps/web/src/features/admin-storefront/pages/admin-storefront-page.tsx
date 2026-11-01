import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { BannersTab } from '@/features/admin-storefront/components/banners-tab';
import { BrandsTab } from '@/features/admin-storefront/components/brands-tab';
import { SectionsTab } from '@/features/admin-storefront/components/sections-tab';
import { STOREFRONT_TABS, type StorefrontTab } from '@/features/admin-storefront/types';
import { PageHeader, PageShell, Tabs } from '@/shared/ui';

const DEFAULT_TAB: StorefrontTab = 'banners';

/**
 * "Quản lý hiển thị" — `/admin/storefront` (plan/09 §3.5, DR-0042 §5).
 *
 * Three tabs on one route, the active one in `?tab=` so a link reopens the
 * same tab and the back button walks between them (rule 04 §C3). The default
 * tab is left out of the URL, as `vendor-reviews-page.tsx` does.
 */
export function AdminStorefrontPage() {
  const { t } = useTranslation('adminStorefront');
  const [params, setParams] = useSearchParams();
  const tab: StorefrontTab =
    STOREFRONT_TABS.find((candidate) => candidate === params.get('tab')) ?? DEFAULT_TAB;

  function setTab(value: string): void {
    const next = new URLSearchParams(params);
    if (value === DEFAULT_TAB) next.delete('tab');
    else next.set('tab', value);
    setParams(next);
  }

  return (
    <PageShell width="full" header={<PageHeader title={t('title')} subtitle={t('subtitle')} />}>
      <Tabs
        label={t('tabs.label')}
        variant="underline"
        value={tab}
        options={STOREFRONT_TABS.map((value) => ({ value, label: t(`tabs.${value}`) }))}
        onValueChange={setTab}
      >
        {tab === 'banners' ? <BannersTab /> : null}
        {tab === 'sections' ? <SectionsTab /> : null}
        {tab === 'brands' ? <BrandsTab /> : null}
      </Tabs>
    </PageShell>
  );
}
