import { cva, type VariantProps } from 'class-variance-authority';
import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';
import { FOCUS_RING_INSET } from '@/shared/ui/focus-ring';

export interface SegmentedControlOption<T extends string = string> {
  icon?: ReactNode;
  label: ReactNode;
  value: T;
}

const trackVariants = cva('bg-muted border-border items-center border', {
  variants: {
    size: {
      sm: 'rounded-control inline-flex shrink-0 gap-0.5 p-0.5',
      md: 'rounded-surface flex gap-1 p-1',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

const itemVariants = cva(
  cn(
    'cursor-pointer items-center justify-center whitespace-nowrap font-medium transition-all',
    FOCUS_RING_INSET,
  ),
  {
    variants: {
      size: {
        sm: 'rounded-inner text-caption inline-flex h-6 gap-1 px-2.5',
        md: 'rounded-control text-label flex h-7 flex-1 gap-1.5 px-3 font-semibold',
      },
      selected: {
        true: 'bg-card text-primary shadow-raised',
        false: 'text-muted-foreground hover:text-foreground',
      },
    },
    defaultVariants: {
      size: 'md',
      selected: false,
    },
  },
);

export interface SegmentedControlProps<T extends string = string> extends VariantProps<
  typeof trackVariants
> {
  'aria-label'?: string | undefined;
  className?: string | undefined;
  onValueChange?: ((value: T) => void) | undefined;
  onChange?: ((value: T) => void) | undefined;
  options: readonly SegmentedControlOption<T>[];
  value: T;
}

export function SegmentedControl<T extends string = string>({
  'aria-label': ariaLabel,
  className,
  onValueChange,
  onChange,
  options,
  size = 'md',
  value,
}: SegmentedControlProps<T>) {
  const handleSelect = (next: T): void => {
    onValueChange?.(next);
    onChange?.(next);
  };

  return (
    <div role="group" aria-label={ariaLabel} className={cn(trackVariants({ size }), className)}>
      {options.map((option) => {
        const isSelected = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isSelected}
            onClick={() => {
              handleSelect(option.value);
            }}
            className={itemVariants({ size, selected: isSelected })}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
