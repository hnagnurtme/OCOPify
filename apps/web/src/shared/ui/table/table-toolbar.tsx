import { RotateCw, Search, X } from 'lucide-react';
import { type ReactNode } from 'react';

import { cn } from '@/lib/utils';
import { IconButton } from '@/shared/ui/icon-button';
import { Input } from '@/shared/ui/input';

export interface TableToolbarProps {
  /** Omit both to render the toolbar without a search box. */
  searchValue?: string;
  onSearchChange?: ((value: string) => void) | undefined;
  searchLabel?: string;
  searchPlaceholder?: string;
  clearSearchLabel?: string;
  /**
   * Up to four always-visible filters. Anything beyond that belongs behind a
   * "More filters" popover at the call site: a toolbar that wraps to three rows
   * pushes the first row of data below the fold.
   */
  filters?: ReactNode;
  /** Slot for `ColumnVisibilityMenu`. */
  columnsControl?: ReactNode;
  onReload?: (() => void) | undefined;
  reloadLabel?: string;
  isReloading?: boolean;
  /** Slot for the page's primary action when it belongs to the table. */
  actions?: ReactNode;
}

/**
 * The strip above a list: search, filters, column control, reload. It sits
 * inside the table's card, above the header row, so filtering reads as part of
 * the table rather than as page furniture floating above it.
 *
 * Debouncing is the caller's job via `use-debounced-search-param`: the toolbar
 * holding its own timer means two sources of truth for the same string, and the
 * URL — which is the one that survives a reload — loses.
 */
export function TableToolbar({
  searchValue,
  onSearchChange,
  searchLabel = 'Search',
  searchPlaceholder,
  clearSearchLabel = 'Clear search',
  filters,
  columnsControl,
  onReload,
  reloadLabel = 'Reload',
  isReloading = false,
  actions,
}: TableToolbarProps) {
  return (
    // The layout follows the width of the card, not of the screen: a list beside
    // a detail panel is narrow on a wide monitor too.
    <div className="border-border @container border-b p-3">
      <div className="@2xl:flex-nowrap flex flex-wrap items-center gap-2">
        {onSearchChange === undefined ? null : (
          // `Input` renders a `w-full` wrapper of its own, which as a direct flex
          // child would claim the whole row and push the controls to a second one.
          // The box is sized here instead, and never gets narrower than its
          // placeholder needs.
          <div className="@2xl:max-w-64 min-w-40 flex-1">
            <Input
              aria-label={searchLabel}
              size="sm"
              value={searchValue ?? ''}
              placeholder={searchPlaceholder}
              onChange={(event) => {
                onSearchChange(event.target.value);
              }}
              startIcon={<Search aria-hidden="true" className="size-4" />}
              endAction={
                searchValue === undefined || searchValue === '' ? undefined : (
                  <IconButton
                    size="sm"
                    label={clearSearchLabel}
                    icon={<X aria-hidden="true" className="size-4" />}
                    onClick={() => {
                      onSearchChange('');
                    }}
                  />
                )
              }
            />
          </div>
        )}
        {filters === undefined ? null : (
          /* In a narrow card the filters take a row of their own and share it. In a
           wide one each keeps `w-44`: a `Select` renders a `w-full` wrapper that
           would otherwise squeeze the search box to nothing. */
          <div className="@2xl:order-none @2xl:w-auto @2xl:[&>*]:w-44 @2xl:[&>*]:flex-none order-last flex w-full min-w-0 flex-wrap items-center gap-2 [&>*]:min-w-32 [&>*]:flex-1">
            {filters}
          </div>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {columnsControl}
          {onReload === undefined ? null : (
            <IconButton
              size="sm"
              variant="outline"
              label={reloadLabel}
              onClick={onReload}
              icon={
                <RotateCw
                  aria-hidden="true"
                  className={cn('size-4', isReloading && 'animate-spin')}
                />
              }
            />
          )}
          {actions}
        </div>
      </div>
    </div>
  );
}
