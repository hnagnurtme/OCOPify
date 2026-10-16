import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';

export type ProductTabType = 'specs' | 'story' | 'reviews';

export interface ProductTabsNavProps {
  activeTab: ProductTabType;
  onTabChange: (tab: ProductTabType) => void;
  reviewsCount?: number;
}

export function ProductTabsNav({
  activeTab,
  onTabChange,
  reviewsCount = 348,
}: ProductTabsNavProps) {
  const { t } = useTranslation('product');

  const tabs: { key: ProductTabType; label: string }[] = [
    { key: 'specs', label: t('tabs.specs') },
    { key: 'story', label: t('tabs.story') },
    { key: 'reviews', label: t('tabs.reviews', { count: reviewsCount }) },
  ];

  return (
    <div className="border-border/60 scrollbar-none flex items-center gap-2 overflow-x-auto border-b pb-3">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              onTabChange(tab.key);
            }}
            className={cn(
              'rounded-overlay text-body whitespace-nowrap px-5 py-2.5 transition-all duration-150',
              isActive
                ? 'shadow-2xs bg-[#DCFCE7] font-bold text-[#15803D]'
                : 'text-muted-foreground hover:text-foreground hover:bg-muted/50 font-medium',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
