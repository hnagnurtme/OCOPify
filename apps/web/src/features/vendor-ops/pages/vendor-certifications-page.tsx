import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import { LicenseCertificationsPanel } from '@/features/vendor-ops/components/license-certifications-panel';
import { OcopCertificationsPanel } from '@/features/vendor-ops/components/ocop/ocop-certifications-panel';
import { PageHeader, PageShell, Tabs } from '@/shared/ui';

const TABS = ['ocop', 'licenses'] as const;
type CertificationTab = (typeof TABS)[number];

function isTab(value: string | null): value is CertificationTab {
  return TABS.some((tab) => tab === value);
}

/**
 * "Quản lý chứng nhận OCOP" (Figma `497:42506`, DR-0054).
 *
 * Two kinds of paper live here and they are not the same data: the star
 * certificates of each product (the Figma screen, the first tab) and the
 * cooperative's own licences (`vendor_certifications`, the second). The tab is
 * in the URL so a link to either one survives a reload.
 */
export function VendorCertificationsPage() {
  const { t } = useTranslation('vendorOps');
  const [params, setParams] = useSearchParams();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

  const tabParam = params.get('tab');
  const tab: CertificationTab = isTab(tabParam) ? tabParam : 'ocop';

  function onTabChange(value: string): void {
    const next = new URLSearchParams(params);
    if (value === 'ocop') next.delete('tab');
    else next.set('tab', value);
    next.delete('certification');
    setParams(next, { replace: true });
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('ocop.title')}
          subtitle={t('ocop.subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
        />
      }
    >
      <Tabs
        label={t('ocop.tabsLabel')}
        options={[
          { value: 'ocop', label: t('ocop.tabs.ocop') },
          { value: 'licenses', label: t('ocop.tabs.licenses') },
        ]}
        value={tab}
        onValueChange={onTabChange}
      >
        {tab === 'ocop' ? <OcopCertificationsPanel /> : <LicenseCertificationsPanel />}
      </Tabs>
    </PageShell>
  );
}
