import { useEffect, useState } from 'react';

import { QUICK_PRICE_CHIPS, type QuickPriceChip } from '@/features/catalog/types';
import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui';

export interface PriceRangeFilterProps {
  minPrice?: number | undefined;
  maxPrice?: number | undefined;
  onApplyPrice: (min?: number, max?: number) => void;
}

export function PriceRangeFilter({ minPrice, maxPrice, onApplyPrice }: PriceRangeFilterProps) {
  const [minInput, setMinInput] = useState(minPrice ? String(minPrice) : '');
  const [maxInput, setMaxInput] = useState(maxPrice ? String(maxPrice) : '');

  useEffect(() => {
    setMinInput(minPrice !== undefined ? String(minPrice) : '');
    setMaxInput(maxPrice !== undefined ? String(maxPrice) : '');
  }, [minPrice, maxPrice]);

  const handleApply = () => {
    const min = minInput.trim() ? Number(minInput.replace(/\D/g, '')) : undefined;
    const max = maxInput.trim() ? Number(maxInput.replace(/\D/g, '')) : undefined;
    onApplyPrice(min, max);
  };

  const handleSelectQuickChip = (chip: QuickPriceChip) => {
    setMinInput(chip.min !== undefined ? String(chip.min) : '');
    setMaxInput(chip.max !== undefined ? String(chip.max) : '');
    onApplyPrice(chip.min, chip.max);
  };

  const isChipActive = (chip: QuickPriceChip) => {
    if (chip.min === 0 && chip.max === 200_000) {
      return (minPrice === 0 || minPrice === undefined) && maxPrice === 200_000;
    }
    if (chip.min === 200_000 && chip.max === 1_000_000) {
      return minPrice === 200_000 && maxPrice === 1_000_000;
    }
    if (chip.min === 1_000_000 && chip.max === 2_000_000) {
      return minPrice === 1_000_000 && maxPrice === 2_000_000;
    }
    if (chip.min === 2_000_000 && chip.max === undefined) {
      return minPrice === 2_000_000 && (maxPrice === undefined || maxPrice === 0);
    }
    return false;
  };

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-body text-foreground font-bold">Khoảng Giá (VNĐ)</h3>

      {/* From - To Inputs matching Figma Node 306:12594 */}
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-muted/50 border-border/60 focus-within:border-primary rounded-control flex items-center border px-2.5 py-1.5 transition-colors">
          <span className="text-muted-foreground text-caption mr-1.5 font-medium">Từ</span>
          <input
            type="text"
            inputMode="numeric"
            value={minInput}
            onChange={(e) => {
              setMinInput(e.target.value.replace(/\D/g, ''));
            }}
            placeholder="0"
            className="text-foreground text-caption outline-hidden w-full bg-transparent font-semibold"
          />
        </div>

        <div className="bg-muted/50 border-border/60 focus-within:border-primary rounded-control flex items-center border px-2.5 py-1.5 transition-colors">
          <span className="text-muted-foreground text-caption mr-1.5 font-medium">Đến</span>
          <input
            type="text"
            inputMode="numeric"
            value={maxInput}
            onChange={(e) => {
              setMaxInput(e.target.value.replace(/\D/g, ''));
            }}
            placeholder="1.000.000"
            className="text-foreground text-caption outline-hidden w-full bg-transparent font-semibold"
          />
        </div>
      </div>

      {/* Quick chips matching Figma Node 306:12611 */}
      <div className="grid grid-cols-2 gap-1.5 pt-1">
        {QUICK_PRICE_CHIPS.map((chip) => {
          const active = isChipActive(chip);
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => {
                handleSelectQuickChip(chip);
              }}
              className={cn(
                'rounded-control text-caption cursor-pointer border px-2 py-1.5 text-center font-medium transition-colors',
                active
                  ? 'bg-primary border-primary shadow-2xs font-semibold text-white'
                  : 'bg-muted/60 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground',
              )}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleApply}
        className="rounded-control text-caption mt-1 w-full font-semibold"
      >
        Áp dụng khoảng giá
      </Button>
    </div>
  );
}
