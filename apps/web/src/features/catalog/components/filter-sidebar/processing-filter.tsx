import { useState } from 'react';

import { cn } from '@/lib/utils';

export interface ProcessingFilterProps {
  onSelectionChange?: (selected: string[]) => void;
}

const PROCESSING_OPTIONS = [
  'Sao lăn thủ công củi búp',
  'Hút chân không bảo quản trà',
  'Hộp quà tặng gỗ cao cấp',
  'Sấy thăng hoa lạnh giữ vị',
  'Hũ thủy tinh nắp thiếc',
];

export function ProcessingFilter({ onSelectionChange }: ProcessingFilterProps) {
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (opt: string) => {
    const next = selected.includes(opt)
      ? selected.filter((item) => item !== opt)
      : [...selected, opt];
    setSelected(next);
    onSelectionChange?.(next);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <h3 className="text-body text-foreground font-bold">Quy Cách & Chế Biến</h3>

      <div className="flex flex-col gap-1.5">
        {PROCESSING_OPTIONS.map((opt) => {
          const isChecked = selected.includes(opt);
          return (
            <label
              key={opt}
              className={cn(
                'rounded-control hover:bg-muted/60 text-caption flex cursor-pointer select-none items-center gap-2.5 p-2 transition-colors',
                isChecked && 'bg-primary/5 text-primary font-semibold',
              )}
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => {
                  toggle(opt);
                }}
                className="border-border text-primary focus:ring-primary rounded-inner size-4 cursor-pointer"
              />
              <span>{opt}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}
