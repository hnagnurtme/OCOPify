import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface SectionCardProps {
  /** Optional anchor id for scrolling. */
  id?: string | undefined;
  /** Section number index (e.g. 1, 2, 3). */
  index?: number | string | undefined;
  /** Section heading title. */
  title: ReactNode;
  /** Visual variant: 'card' (default) with raised box, or 'plain' without outer box. */
  variant?: 'card' | 'plain' | undefined;
  /** Status badge displayed next to title. */
  badge?: ReactNode | undefined;
  /** Action buttons positioned on the right of the header. */
  action?: ReactNode | undefined;
  /** Card body content. */
  children: ReactNode;
  /** Outer container class overrides. */
  className?: string | undefined;
  /** Content container class overrides. */
  contentClassName?: string | undefined;
}

/**
 * Clean, lightweight section container for settings and records.
 * Renders a clean heading with optional index and badge, subtle divider,
 * and spacious body for data fields to span naturally.
 */
export function SectionCard({
  id,
  index,
  title,
  variant = 'card',
  badge,
  action,
  children,
  className,
  contentClassName,
}: SectionCardProps) {
  const isCard = variant === 'card';

  return (
    <section
      id={id}
      aria-label={typeof title === 'string' ? title : undefined}
      className={cn(
        isCard
          ? 'rounded-surface border-border bg-card shadow-raised space-y-5 border p-5 sm:p-6'
          : 'space-y-4',
        className,
      )}
    >
      <header className="border-border/80 flex items-center justify-between border-b pb-2.5">
        <div className="flex items-center gap-2">
          <h2 className="text-foreground text-body sm:text-heading font-bold">
            {index !== undefined ? `${String(index)}. ` : null}
            {title}
          </h2>
          {badge}
        </div>
        {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
      </header>

      <div className={contentClassName}>{children}</div>
    </section>
  );
}
