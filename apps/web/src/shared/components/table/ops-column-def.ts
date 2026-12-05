import { cn } from '@/lib/utils';
import type { DataTableColumn } from '@/shared/ui';

export interface OpsTableColumn<T> extends DataTableColumn<T> {
  /** Pins a leading column (such as a batch selection checkbox) to the left edge from `md` up. */
  isStickyStart?: boolean | undefined;
  /** Explicit sticky edge override (`'right'` for action columns, `'left'` for selection columns). */
  sticky?: 'left' | 'right' | undefined;
}

/**
 * Sticky classes ported from `device-service`'s `columnStickyClass`.
 *
 * From `md` upwards, the `actions` column stays pinned to the right edge with
 * an opaque surface (`bg-card`, `group-hover:bg-muted`, `bg-selected` when
 * highlighted) and a hairline start border so horizontally scrolling cells
 * never bleed through it. Below `md`, `table[data-stacked]` stacks every cell
 * vertically so sticky positioning stays off.
 */
export function opsColumnStickyClass<T>(
  column: OpsTableColumn<T>,
  part: 'head' | 'cell',
  isRowSelected = false,
): string {
  if (column.kind === 'actions' || column.sticky === 'right') {
    return cn(
      'md:border-border md:sticky md:right-0 md:z-10 md:border-l',
      part === 'head'
        ? 'md:bg-muted'
        : isRowSelected
          ? 'md:bg-selected md:group-hover:bg-selected'
          : 'md:bg-card md:group-hover:bg-muted',
    );
  }

  if (column.isStickyStart === true || column.sticky === 'left') {
    return cn(
      'md:sticky md:left-0 md:z-10',
      part === 'head'
        ? 'md:bg-muted'
        : isRowSelected
          ? 'md:bg-selected md:group-hover:bg-selected'
          : 'md:bg-card md:group-hover:bg-muted',
    );
  }

  return '';
}
