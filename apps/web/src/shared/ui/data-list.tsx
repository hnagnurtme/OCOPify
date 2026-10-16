import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';

export interface DataListEntry {
  id: string;
  label: string;
  /** Pre-formatted. `null` or `undefined` prints `fallback` in the muted tone. */
  value: ReactNode;
  /** Chips or a long sentence: the value drops under the label instead of beside it. */
  isStacked?: boolean | undefined;
}

export interface DataListProps {
  entries: readonly DataListEntry[];
  /** What an entry with no value prints, e.g. "Not yet". */
  fallback?: string | undefined;
  className?: string | undefined;
}

/**
 * A label/value record: the `<dl>` every detail panel was hand-rolling.
 *
 * Three pages had their own local `Row`, each with its own spacing, so one
 * panel's rows were 8px apart and the next one's 4px, and only one of them had
 * the rule that keeps numbers on `tabular-nums`. The hairline between rows is
 * what the hand-rolled version kept missing: a label/value pair with nothing
 * between it and the next pair reads as a wall of words, and the eye has to
 * count to find which value belongs to which label.
 *
 * The value is a `ReactNode`, so chips, a link or a formatted number all go in
 * without this component learning any vocabulary.
 */
export function DataList({ entries, fallback, className }: DataListProps) {
  return (
    <dl className={cn('divide-border text-body divide-y', className)}>
      {entries.map((entry) => {
        const isEmpty = entry.value === null || entry.value === undefined;

        return (
          <div
            key={entry.id}
            className={cn(
              'gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0',
              entry.isStacked === true
                ? 'flex flex-col'
                : 'flex flex-wrap items-baseline justify-between',
            )}
          >
            <dt className="text-muted-foreground text-caption">{entry.label}</dt>
            <dd
              className={cn(
                'min-w-0',
                entry.isStacked === true ? '' : 'text-right',
                isEmpty ? 'text-muted-foreground' : 'tabular-nums',
              )}
            >
              {isEmpty ? (fallback ?? '') : entry.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
