import { Plus, Trash2 } from 'lucide-react';
import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { Button } from './button';
import { IconButton } from './icon-button';

export interface FieldArrayProps<T> {
  items: readonly T[];
  /**
   * A key that belongs to the row, not to its position. Index keys make React
   * reuse the wrong input when a row is removed: the value stays, the row it
   * belonged to is gone, and the user sees their own data in someone else's row
   * (rule 04, section B5).
   */
  keyOf: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => ReactNode;
  onAdd: () => void;
  onRemove: (index: number) => void;
  addLabel: string;
  removeLabel: string;
  /** False at the configured maximum; the add button disables rather than vanishes. */
  canAdd?: boolean | undefined;
  /** Pre-translated, shown in place of the rows while there are none. */
  emptyLabel?: string | undefined;
  className?: string | undefined;
}

/**
 * The repeating-row layer, with no visual identity of its own: stable keys, one
 * remove per row, one add at the end. Everything it draws comes from `Button`
 * and `IconButton`, so a field array inside a builder looks like the rest of the
 * form rather than like a list widget.
 */
export function FieldArray<T>({
  items,
  keyOf,
  renderItem,
  onAdd,
  onRemove,
  addLabel,
  removeLabel,
  canAdd = true,
  emptyLabel,
  className,
}: FieldArrayProps<T>) {
  return (
    <div className={cn('space-y-2', className)}>
      {items.length === 0 && emptyLabel !== undefined ? (
        <p className="text-muted-foreground text-label">{emptyLabel}</p>
      ) : null}
      {items.map((item, index) => (
        <div key={keyOf(item, index)} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">{renderItem(item, index)}</div>
          <IconButton
            variant="ghost"
            size="sm"
            label={removeLabel}
            icon={<Trash2 aria-hidden="true" className="size-4" />}
            onClick={() => {
              onRemove(index);
            }}
          />
        </div>
      ))}
      <Button variant="outline" size="sm" disabled={!canAdd} onClick={onAdd}>
        <Plus aria-hidden="true" className="size-4" />
        {addLabel}
      </Button>
    </div>
  );
}
