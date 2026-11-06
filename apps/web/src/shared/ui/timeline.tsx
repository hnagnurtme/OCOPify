import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

export type TimelineTone = 'neutral' | 'primary' | 'success' | 'danger' | 'warning';

export interface TimelineEntry {
  id: string;
  title: ReactNode;
  /** One line of context under the title, e.g. the note that was sent. */
  detail?: ReactNode;
  /** Rendered last, small; pass a `<time>` for a date. */
  meta?: ReactNode;
  tone?: TimelineTone;
}

export interface TimelineProps {
  entries: readonly TimelineEntry[];
  className?: string | undefined;
}

const DOT_TONES: Record<TimelineTone, string> = {
  neutral: 'bg-muted-foreground',
  primary: 'bg-primary',
  success: 'bg-success',
  danger: 'bg-destructive',
  warning: 'bg-warning',
};

/**
 * A vertical list of things that happened, in the order given: a dot per entry
 * joined by one rule. The first entry's dot is ringed, because the list is read
 * newest-first and the top row is the current state.
 */
export function Timeline({ entries, className }: TimelineProps) {
  return (
    <ol className={cn('relative', className)}>
      {entries.map((entry, index) => (
        <li key={entry.id} className="relative pb-5 pl-6 last:pb-0">
          {index < entries.length - 1 ? (
            <span
              aria-hidden="true"
              className="bg-border absolute bottom-0 left-[5px] top-3 w-px"
            />
          ) : null}
          <span
            aria-hidden="true"
            className={cn(
              'rounded-pill absolute left-0 top-1.5 size-[11px]',
              DOT_TONES[entry.tone ?? 'neutral'],
              index === 0 && 'ring-primary/25 ring-4',
            )}
          />
          <div className="min-w-0 space-y-0.5">
            <p className="text-body text-foreground font-medium">{entry.title}</p>
            {entry.detail ? (
              <p className="text-label text-muted-foreground break-words">{entry.detail}</p>
            ) : null}
            {entry.meta ? <p className="text-caption text-muted-foreground">{entry.meta}</p> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
