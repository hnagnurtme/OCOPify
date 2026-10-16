import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Card } from './card';

export interface StickyFormBarProps {
  /** Left side: the dirty state, a count, an unsynced badge. */
  status?: ReactNode;
  /** Right side: cancel beside the primary action. */
  children: ReactNode;
  className?: string | undefined;
}

/**
 * The action bar that stays on screen. A thirty-item builder or a nine-step
 * runner puts Save below the fold, and a Save below the fold is a Save nobody
 * presses — they scroll, lose their place, and leave the page dirty.
 *
 * `shadow-floating` rather than `raised`: the bar sits above the content it
 * covers, and the heavier elevation is what says the content continues behind it.
 */
export function StickyFormBar({ status, children, className }: StickyFormBarProps) {
  return (
    <Card
      isFlush
      className={cn(
        'border-border bg-card shadow-floating sticky bottom-0 z-10 rounded-none border-x-0 border-b-0 border-t',
        'flex flex-wrap items-center justify-between gap-3 p-3',
        className,
      )}
    >
      <div className="text-label text-muted-foreground min-w-0">{status}</div>
      <div className="flex items-center gap-2">{children}</div>
    </Card>
  );
}
