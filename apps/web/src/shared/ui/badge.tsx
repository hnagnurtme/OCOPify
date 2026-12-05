import { cva, type VariantProps } from 'class-variance-authority';
import { type HTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

/**
 * Every tone carries a border, not only the status ones: a bordered success chip
 * next to a borderless neutral chip reads as two different components.
 */
const TONE_STYLES = {
  neutral: 'bg-muted text-muted-foreground border-border',
  primary: 'bg-primary-light text-primary border-primary/25',
  success: 'bg-success-light text-success border-success-border',
  warning: 'bg-warning-light text-warning border-warning-border',
  danger: 'bg-destructive-light text-destructive border-destructive-border',
  info: 'bg-info-light text-info border-info-border',
} as const;

export type BadgeTone = keyof typeof TONE_STYLES;

const badgeVariants = cva(
  'text-caption rounded-inner inline-flex shrink-0 items-center whitespace-nowrap border leading-none',
  {
    variants: {
      size: {
        sm: 'h-4.5 px-1.5 font-medium',
        md: 'h-5 px-2',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  tone?: BadgeTone | undefined;
}

export function Badge({
  tone = 'neutral',
  size = 'md',
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ size }), TONE_STYLES[tone], className)} {...props}>
      {children}
    </span>
  );
}
