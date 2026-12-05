import { ArrowDown, ArrowUp, ChevronsUpDown, Search } from 'lucide-react';
import { isValidElement, useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utils';
import {
  Alert,
  Button,
  COLUMN_ALIGN_CLASS,
  COLUMN_WIDTH_CLASS,
  Card,
  ColumnVisibilityMenu,
  EmptyState,
  ErrorState,
  FOCUS_RING_INSET,
  Skeleton,
  columnAlign,
  columnNumericClass,
  columnPriorityClass,
  nextSort,
  useColumnVisibility,
  type DataTableState,
  type SortState,
} from '@/shared/ui';

import { opsColumnStickyClass, type OpsTableColumn } from './ops-column-def';

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const;

export interface OpsEmptyPlaceholderConfig {
  icon?: ReactNode | undefined;
  title?: string | undefined;
  description?: string | undefined;
  action?: ReactNode | undefined;
}

export interface OpsNoResultsPlaceholderConfig {
  title?: string | undefined;
  description?: string | undefined;
  clearLabel?: string | undefined;
  onClearFilters?: (() => void) | undefined;
  action?: ReactNode | undefined;
}

export interface OpsErrorPlaceholderConfig {
  title?: string | undefined;
  description?: string | undefined;
  retryLabel?: string | undefined;
  onRetry?: (() => void) | undefined;
  action?: ReactNode | undefined;
}

export interface OpsCardHeader {
  title: ReactNode;
  subtitle?: ReactNode | undefined;
  actions?: ReactNode | undefined;
}

export interface OpsDataTableProps<T> {
  /** Stable localStorage key enabling `ColumnVisibilityMenu` automatically. */
  tableId?: string | undefined;
  /** Screen-reader table caption and accessible name for the scrollable region. */
  caption: string;
  /** Optional heading band inside the same `Card`, avoiding nested cards. */
  cardHeader?: OpsCardHeader | undefined;
  columns: readonly OpsTableColumn<T>[];
  rows: readonly T[];
  rowKey: (row: T) => string;
  /** Current state (`loading`, `reloading`, `ready`, `empty`, `no-results`, `error`). */
  state?: DataTableState | undefined;
  /** Shows a non-blocking warning banner while preserving existing rows on screen. */
  isRefetchError?: boolean | undefined;
  errorDetail?: string | undefined;
  onRetry?: (() => void) | undefined;
  /** Row height: `'default'` (`h-row` 48px) or `'compact'` (`h-row-compact` 40px). */
  density?: 'default' | 'compact' | undefined;
  /** Skeleton row count while `loading`; defaults to 10. */
  pageSize?: number | undefined;
  sort?: SortState | null | undefined;
  onSortChange?: ((next: SortState | null) => void) | undefined;
  sortLabel?: string | undefined;
  /** Highlights the active row (e.g. opened in a `SidePanel` or detail pane) in `bg-selected`. */
  highlightedRowId?: string | null | undefined;
  isRowDimmed?: ((row: T) => boolean) | undefined;
  rowClassName?: ((row: T) => string | undefined) | undefined;
  /** Toolbar node or render-prop receiving the auto-wired `ColumnVisibilityMenu`. */
  toolbar?: ReactNode | ((columnsControl: ReactNode) => ReactNode) | undefined;
  /** Optional `FilterChips` strip rendered directly beneath the toolbar inside the card. */
  filterChips?: ReactNode | undefined;
  /** `OpsPagination` or custom summary footer rendered at the bottom of the card. */
  footer?: ReactNode | undefined;
  /** Convenience shorthand for a simple empty sentence. */
  emptyLabel?: string | undefined;
  emptyState?: ReactNode | OpsEmptyPlaceholderConfig | undefined;
  noResultsState?: ReactNode | OpsNoResultsPlaceholderConfig | undefined;
  errorState?: ReactNode | OpsErrorPlaceholderConfig | undefined;
  /** Optional custom control inside a leading header cell (such as a select-all checkbox). */
  headerCellOverride?: Readonly<Record<string, ReactNode>> | undefined;
  className?: string | undefined;
}

function isCustomElement(node: unknown): node is ReactNode {
  return typeof node === 'string' || typeof node === 'number' || isValidElement(node);
}

function isPlaceholderRecord<T extends object>(value: ReactNode | T | undefined): value is T {
  return (
    typeof value === 'object' && value !== null && !isValidElement(value) && !Array.isArray(value)
  );
}

/**
 * Unified Admin & Vendor `DataTable` ported from `device-service` onto OCOPify
 * semantic tokens:
 * - One `Card` shell containing `cardHeader`, `toolbar`, `filterChips`,
 *   stale-refetch warning `Alert`, thin `reloading` bar, `<table>`, and `footer`.
 * - Sticky right `actions` column (`md:sticky md:right-0 md:z-10`) with opaque
 *   surfaces on rest, hover (`group-hover:bg-muted`), and selection (`bg-selected`).
 * - Built-in `useColumnVisibility(tableId, columns)` — identity and actions
 *   columns are automatically marked non-hideable.
 * - Guaranteed non-blank `error`, `no-results`, and `empty` states inside `<tbody>`.
 */
export function OpsDataTable<T>({
  tableId,
  caption,
  cardHeader,
  columns,
  rows,
  rowKey,
  state,
  isRefetchError = false,
  errorDetail,
  onRetry,
  density = 'default',
  pageSize = 10,
  sort = null,
  onSortChange,
  sortLabel,
  highlightedRowId,
  isRowDimmed,
  rowClassName,
  toolbar,
  filterChips,
  footer,
  emptyLabel,
  emptyState,
  noResultsState,
  errorState,
  headerCellOverride,
  className,
}: OpsDataTableProps<T>) {
  const { t } = useTranslation('common');
  const captionId = useId();

  // Identity, leading sticky, and actions columns must never be hidden by the user.
  const normalizedColumns: readonly OpsTableColumn<T>[] = columns.map((column) =>
    column.kind === 'identity' || column.kind === 'actions' || column.isStickyStart === true
      ? { ...column, hideable: false }
      : column,
  );

  const visibility = useColumnVisibility(tableId ?? 'ephemeral-table', normalizedColumns);
  const visibleColumns: readonly OpsTableColumn<T>[] =
    tableId === undefined ? normalizedColumns : visibility.visibleColumns;

  const columnsControl =
    tableId !== undefined && visibility.hideableColumns.length > 0 ? (
      <ColumnVisibilityMenu
        label={t('table.columns')}
        resetLabel={t('table.columnsReset')}
        hideableColumns={visibility.hideableColumns}
        hiddenIds={visibility.hiddenIds}
        toggle={visibility.toggle}
        reset={visibility.reset}
      />
    ) : undefined;

  const toolbarNode = typeof toolbar === 'function' ? toolbar(columnsControl) : toolbar;

  const resolvedState: DataTableState = state ?? (rows.length === 0 ? 'empty' : 'ready');
  const isLoading = resolvedState === 'loading';
  const isReloading = resolvedState === 'reloading';
  const rowHeightClass = density === 'compact' ? 'h-row-compact' : 'h-row';
  const resolvedSortLabel = sortLabel ?? t('table.sortBy', { column: '{{column}}' });

  function renderPlaceholder(): ReactNode {
    if (resolvedState === 'error') {
      if (errorState !== undefined && isCustomElement(errorState)) {
        return errorState;
      }
      const config: OpsErrorPlaceholderConfig = isPlaceholderRecord(errorState) ? errorState : {};
      const retryHandler = config.onRetry ?? onRetry;
      return (
        <ErrorState
          isInline
          title={config.title ?? t('table.errorTitle')}
          description={config.description ?? errorDetail ?? t('table.errorDescription')}
          action={
            config.action ??
            (retryHandler === undefined ? undefined : (
              <Button variant="outline" size="sm" onClick={retryHandler}>
                {config.retryLabel ?? t('table.retry')}
              </Button>
            ))
          }
        />
      );
    }

    if (resolvedState === 'no-results') {
      if (noResultsState !== undefined && isCustomElement(noResultsState)) {
        return noResultsState;
      }
      const config: OpsNoResultsPlaceholderConfig = isPlaceholderRecord(noResultsState)
        ? noResultsState
        : {};
      return (
        <EmptyState
          isInline
          icon={<Search aria-hidden="true" className="size-8" />}
          title={config.title ?? t('table.noResultsTitle')}
          description={config.description ?? t('table.noResultsDescription')}
          action={
            config.action ??
            (config.onClearFilters === undefined ? undefined : (
              <Button variant="outline" size="sm" onClick={config.onClearFilters}>
                {config.clearLabel ?? t('table.clearFilters')}
              </Button>
            ))
          }
        />
      );
    }

    if (emptyState !== undefined && isCustomElement(emptyState)) {
      return emptyState;
    }
    const config: OpsEmptyPlaceholderConfig = isPlaceholderRecord(emptyState) ? emptyState : {};
    const emptyDescription =
      config.description ??
      (emptyLabel === undefined && config.title === undefined
        ? t('table.emptyDescription')
        : undefined);
    return (
      <EmptyState
        isInline
        icon={config.icon}
        title={config.title ?? emptyLabel ?? t('table.emptyTitle')}
        {...(emptyDescription === undefined ? {} : { description: emptyDescription })}
        action={config.action}
      />
    );
  }

  const skeletonRowCount = Math.min(Math.max(pageSize, 1), 20);

  return (
    <Card isFlush className={cn('relative min-w-0 overflow-hidden', className)}>
      {cardHeader === undefined ? null : (
        <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-heading text-foreground font-semibold">{cardHeader.title}</h2>
            {cardHeader.subtitle === undefined ? null : (
              <p className="text-muted-foreground text-label">{cardHeader.subtitle}</p>
            )}
          </div>
          {cardHeader.actions === undefined ? null : (
            <div className="flex shrink-0 flex-wrap items-center gap-2">{cardHeader.actions}</div>
          )}
        </div>
      )}

      {toolbarNode}
      {filterChips}

      {isRefetchError && resolvedState !== 'error' ? (
        <div className="border-border border-b p-3">
          <Alert
            tone="warning"
            title={t('table.refetchErrorTitle')}
            action={
              onRetry === undefined ? undefined : (
                <Button size="sm" variant="outline" onClick={onRetry}>
                  {t('table.retry')}
                </Button>
              )
            }
          >
            {errorDetail ?? t('table.refetchErrorDescription')}
          </Alert>
        </div>
      ) : null}

      {isReloading ? (
        <div
          role="progressbar"
          aria-label={t('table.reloading')}
          className="bg-sunken h-0.5 overflow-hidden"
        >
          <div className="bg-primary h-full w-1/3 animate-pulse" />
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table
          data-stacked
          aria-busy={isLoading || isReloading}
          className="text-body w-full border-collapse text-left"
        >
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
          <thead className="bg-muted text-foreground-secondary border-border border-b">
            <tr className="h-row-compact">
              {visibleColumns.map((column) => {
                const align = columnAlign(column);
                const isSortable = column.sortable === true && onSortChange !== undefined;
                const isSorted = sort?.field === column.id;
                const SortIcon = !isSorted
                  ? ChevronsUpDown
                  : sort.direction === 'asc'
                    ? ArrowUp
                    : ArrowDown;
                const customHeader = headerCellOverride?.[column.id];

                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={
                      isSortable ? (isSorted ? ARIA_SORT[sort.direction] : 'none') : undefined
                    }
                    className={cn(
                      'text-caption whitespace-nowrap px-3 uppercase first:pl-4 last:pr-4',
                      COLUMN_ALIGN_CLASS[align],
                      COLUMN_WIDTH_CLASS[column.width ?? 'fill'],
                      columnPriorityClass(column),
                      opsColumnStickyClass(column, 'head'),
                    )}
                  >
                    {customHeader !== undefined ? (
                      customHeader
                    ) : isSortable ? (
                      <button
                        type="button"
                        aria-label={resolvedSortLabel.replace('{{column}}', column.header)}
                        onClick={() => {
                          onSortChange(nextSort(sort ?? null, column.id));
                        }}
                        className={cn(
                          'hover:text-foreground inline-flex cursor-pointer items-center gap-1 uppercase transition-colors',
                          align === 'end' && 'flex-row-reverse',
                          isSorted && 'text-foreground',
                          FOCUS_RING_INSET,
                        )}
                      >
                        {column.header}
                        <SortIcon
                          aria-hidden="true"
                          className={cn('size-3', !isSorted && 'opacity-50')}
                        />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody className="divide-border divide-y">
            {isLoading ? (
              Array.from({ length: skeletonRowCount }, (_, rowIndex) => (
                <tr
                  key={`skeleton-${String(rowIndex)}`}
                  aria-hidden="true"
                  className={rowHeightClass}
                >
                  {visibleColumns.map((column) => (
                    <td
                      key={column.id}
                      className={cn(
                        'px-3 first:pl-4 last:pr-4',
                        COLUMN_WIDTH_CLASS[column.width ?? 'fill'],
                        columnPriorityClass(column),
                        opsColumnStickyClass(column, 'cell'),
                      )}
                    >
                      {column.kind === 'identity' ? (
                        <div className="space-y-1.5">
                          <Skeleton className="h-3.5 w-32" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                      ) : column.kind === 'status' || column.kind === 'badge' ? (
                        <Skeleton className="h-5 w-20" />
                      ) : column.kind === 'image' ? (
                        <Skeleton className="rounded-control size-12" />
                      ) : column.kind === 'actions' ? (
                        <Skeleton className="ml-auto h-7 w-16" />
                      ) : (
                        <Skeleton className="h-3.5 w-3/4" />
                      )}
                    </td>
                  ))}
                </tr>
              ))
            ) : resolvedState === 'error' || rows.length === 0 ? (
              <tr>
                <td
                  colSpan={Math.max(visibleColumns.length, 1)}
                  className="text-muted-foreground px-4 py-8 text-center"
                >
                  {renderPlaceholder()}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const id = rowKey(row);
                const isSelected =
                  highlightedRowId !== undefined &&
                  highlightedRowId !== null &&
                  id === highlightedRowId;
                return (
                  <tr
                    key={id}
                    data-row-id={id}
                    data-selected={isSelected || undefined}
                    className={cn(
                      rowHeightClass,
                      'group transition-colors',
                      isSelected ? 'bg-selected hover:bg-selected' : 'hover:bg-muted',
                      isRowDimmed?.(row) === true && 'text-muted-foreground',
                      rowClassName?.(row),
                    )}
                  >
                    {visibleColumns.map((column) => (
                      <td
                        key={column.id}
                        data-label={
                          column.header !== '' && column.kind !== 'identity'
                            ? column.header
                            : undefined
                        }
                        className={cn(
                          'px-3 py-2 align-middle first:pl-4 last:pr-4',
                          COLUMN_ALIGN_CLASS[columnAlign(column)],
                          COLUMN_WIDTH_CLASS[column.width ?? 'fill'],
                          columnPriorityClass(column),
                          columnNumericClass(column),
                          opsColumnStickyClass(column, 'cell', isSelected),
                          column.className,
                        )}
                      >
                        {column.cell(row)}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {footer === undefined || footer === null || footer === false ? null : (
        <div className="border-border border-t px-4 py-3">{footer}</div>
      )}
    </Card>
  );
}
