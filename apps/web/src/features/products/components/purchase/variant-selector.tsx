import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { formatVnd } from '@/features/home';
import type { ProductVariantItem } from '@/features/products/types';
import { cn } from '@/lib/utils';

export interface VariantSelectorProps {
  variants: ProductVariantItem[];
  selectedVariantId: string | null;
  onSelect: (variant: ProductVariantItem) => void;
}

export function VariantSelector({ variants, selectedVariantId, onSelect }: VariantSelectorProps) {
  const { t } = useTranslation('product');

  if (variants.length === 0) return null;

  return (
    <div className="space-y-2">
      <div className="text-foreground text-body font-medium">{t('purchase.typeLabel')}</div>
      <div className="flex flex-wrap gap-2.5">
        {variants.map((v) => {
          const isSelected = v.id === selectedVariantId;
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                onSelect(v);
              }}
              className={cn(
                'rounded-overlay relative flex flex-col items-center justify-center px-4 py-2 text-center transition-all duration-150',
                isSelected
                  ? 'border-primary bg-primary/5 text-primary ring-primary/20 shadow-2xs border-2 font-semibold ring-2'
                  : 'border-border bg-card text-foreground hover:border-primary/50 border',
              )}
            >
              <div className="text-body flex items-center gap-1.5 font-medium">
                <span>{v.name}</span>
                {isSelected && (
                  <span className="bg-primary text-primary-foreground rounded-pill flex size-4 items-center justify-center">
                    <Check className="size-2.5 stroke-[3]" />
                  </span>
                )}
              </div>
              <div
                className={cn(
                  'text-label mt-0.5',
                  isSelected ? 'text-primary font-bold' : 'text-muted-foreground',
                )}
              >
                {formatVnd(v.priceMinor)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
