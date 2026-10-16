import { AlertTriangle } from 'lucide-react';

import { cn } from '@/lib/utils';

import { TEXT_LINK } from './link';

export interface MissingEntry {
  id: string;
  label: string;
}

export interface MissingListProps {
  /** Pre-translated heading, e.g. "3 items still missing". */
  title: string;
  entries: readonly MissingEntry[];
  /**
   * Called with the entry's id. The caller must both scroll the item into view
   * and focus its control — scrolling without focusing abandons the keyboard
   * user at the top of the page.
   */
  onSelect: (id: string) => void;
  className?: string | undefined;
}

/**
 * What a failed submit says instead of a toast. A generic "please complete the
 * form" on a nine-item checklist is a treasure hunt; each missing item is a
 * button that takes the user to the control it is about.
 */
export function MissingList({ title, entries, onSelect, className }: MissingListProps) {
  if (entries.length === 0) return null;

  return (
    <div
      className={cn('bg-warning-light border-warning-border rounded-inner border p-3', className)}
    >
      <p className="text-warning text-label flex items-center gap-2 font-semibold">
        <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
        {title}
      </p>
      <ul className="mt-2 space-y-1">
        {entries.map((entry) => (
          <li key={entry.id}>
            <button
              type="button"
              onClick={() => {
                onSelect(entry.id);
              }}
              className={cn(TEXT_LINK, 'text-left')}
            >
              {entry.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
