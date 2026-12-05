import { cva } from 'class-variance-authority';
import type { HTMLAttributes, ReactNode } from 'react';

import { cn } from '@/lib/utils';
import type { BadgeTone } from '@/shared/ui';

/**
 * Ported from `device-service`'s Cloudflare-style `Badge` (D4), mapped onto
 * OCOPify's Layer 2 semantic tokens (`globals.css`):
 * - `status` (default for non-neutral tones in list rows): 8px status dot +
 *   crisp `text-foreground` word — scannable down a 20-row column with zero
 *   pale-tint visual noise.
 * - `solid`: high-attention status fill for urgent items (`Quá hạn SLA`,
 *   `Vi phạm`, `CRITICAL`).
 * - `outline` (default for `neutral`): crisp `border-border-strong` pill for
 *   facts, categories, or inactive states.
 * - `tinted`: compatible with OCOPify's soft `Badge` where an existing screen
 *   explicitly opts into a tinted chip.
 */
export type OpsBadgeVariant = 'status' | 'solid' | 'outline' | 'tinted';

const DOT_TONE: Record<BadgeTone, string> = {
  neutral: 'bg-muted-foreground',
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
  info: 'bg-info',
};

const SOLID_TONE: Record<BadgeTone, string> = {
  neutral: 'bg-foreground text-background border-transparent',
  primary: 'bg-primary text-primary-foreground border-transparent',
  success: 'bg-success text-success-foreground border-transparent',
  warning: 'bg-warning text-warning-foreground border-transparent',
  danger: 'bg-destructive text-destructive-foreground border-transparent',
  info: 'bg-info text-info-foreground border-transparent',
};

const TINTED_TONE: Record<BadgeTone, string> = {
  neutral: 'bg-muted text-muted-foreground border-border',
  primary: 'bg-primary-light text-primary border-primary/25',
  success: 'bg-success-light text-success border-success-border',
  warning: 'bg-warning-light text-warning border-warning-border',
  danger: 'bg-destructive-light text-destructive border-destructive-border',
  info: 'bg-info-light text-info border-info-border',
};

const pillVariants = cva(
  'text-caption rounded-pill inline-flex h-5 items-center gap-1 whitespace-nowrap border px-2',
  {
    variants: {
      variant: {
        solid: 'font-semibold',
        outline: 'border-border-strong bg-card text-foreground-secondary font-medium',
        tinted: 'rounded-inner font-semibold',
      },
    },
    defaultVariants: {
      variant: 'outline',
    },
  },
);

export interface OpsStatusBadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  tone?: BadgeTone | undefined;
  variant?: OpsBadgeVariant | undefined;
  label?: ReactNode | undefined;
  icon?: ReactNode | undefined;
  children?: ReactNode | undefined;
}

export function OpsStatusBadge({
  tone = 'neutral',
  variant,
  label,
  icon,
  children,
  className,
  ...props
}: OpsStatusBadgeProps) {
  const resolvedVariant: OpsBadgeVariant = variant ?? (tone === 'neutral' ? 'outline' : 'status');
  const content = label ?? children;

  if (resolvedVariant === 'status') {
    return (
      <span
        className={cn(
          'text-label text-foreground inline-flex items-center gap-1.5 whitespace-nowrap font-medium',
          className,
        )}
        {...props}
      >
        {icon ?? (
          <span aria-hidden="true" className={cn('rounded-pill size-2 shrink-0', DOT_TONE[tone])} />
        )}
        {content}
      </span>
    );
  }

  return (
    <span
      className={cn(
        pillVariants({ variant: resolvedVariant }),
        resolvedVariant === 'solid' && SOLID_TONE[tone],
        resolvedVariant === 'tinted' && TINTED_TONE[tone],
        className,
      )}
      {...props}
    >
      {icon === undefined ? null : <span className="inline-flex shrink-0">{icon}</span>}
      {content}
    </span>
  );
}
