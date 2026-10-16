import { useTranslation } from 'react-i18next';

import type { VendorTabType } from '@/features/vendors/types';

export interface VendorTabNavProps {
  activeTab: VendorTabType;
  onTabChange: (tab: VendorTabType) => void;
}

export function VendorTabNav({ activeTab, onTabChange }: VendorTabNavProps) {
  const { t } = useTranslation('vendor');

  const tabs: { key: VendorTabType; label: string }[] = [
    { key: 'storefront', label: t('tabs.storefront') },
    { key: 'products', label: t('tabs.allProducts') },
    { key: 'collections', label: t('tabs.collections') },
  ];

  return (
    <div className="mb-6 flex items-center justify-center py-3">
      <div className="flex items-center gap-2 sm:gap-6">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                onTabChange(tab.key);
              }}
              className={`rounded-control text-body sm:text-body px-6 py-2 font-semibold transition-colors duration-150 ${
                isActive
                  ? 'bg-primary-50 text-primary font-bold'
                  : 'text-foreground-secondary hover:text-foreground font-medium'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
