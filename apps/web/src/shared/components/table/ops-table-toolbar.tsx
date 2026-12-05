import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterChips, TableToolbar, type FilterChip } from '@/shared/ui';

const DEFAULT_DEBOUNCE_MS = 300;

export interface OpsTableToolbarProps {
  searchValue?: string | undefined;
  onSearchChange?: ((value: string) => void) | undefined;
  /** Debounce delay in ms before propagating typed search text (`0` disables debouncing). */
  searchDebounceMs?: number | undefined;
  searchLabel?: string | undefined;
  searchPlaceholder?: string | undefined;
  clearSearchLabel?: string | undefined;
  filters?: ReactNode | undefined;
  chips?: readonly FilterChip[] | undefined;
  clearAllLabel?: string | undefined;
  onClearAllFilters?: (() => void) | undefined;
  columnsControl?: ReactNode | undefined;
  onReload?: (() => void) | undefined;
  reloadLabel?: string | undefined;
  isReloading?: boolean | undefined;
  actions?: ReactNode | undefined;
}

/**
 * Unified toolbar + active-filter chip strip that sits inside `OpsDataTable`'s
 * card frame. Supports optional search debouncing while keeping external URL
 * resets (such as clicking "Xoá bộ lọc") immediately synchronized.
 */
export function OpsTableToolbar({
  searchValue,
  onSearchChange,
  searchDebounceMs = 0,
  searchLabel,
  searchPlaceholder,
  clearSearchLabel,
  filters,
  chips,
  clearAllLabel,
  onClearAllFilters,
  columnsControl,
  onReload,
  reloadLabel,
  isReloading = false,
  actions,
}: OpsTableToolbarProps) {
  const { t } = useTranslation('common');
  const [draftSearch, setDraftSearch] = useState(searchValue ?? '');

  useEffect(() => {
    setDraftSearch(searchValue ?? '');
  }, [searchValue]);

  useEffect(() => {
    if (onSearchChange === undefined || searchDebounceMs <= 0) return undefined;
    if (draftSearch === (searchValue ?? '')) return undefined;

    const timer = setTimeout(() => {
      onSearchChange(draftSearch);
    }, searchDebounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [draftSearch, onSearchChange, searchDebounceMs, searchValue]);

  const handleSearchInput =
    onSearchChange === undefined
      ? undefined
      : (nextValue: string) => {
          setDraftSearch(nextValue);
          if (searchDebounceMs <= 0 || nextValue === '') {
            onSearchChange(nextValue);
          }
        };

  const hasToolbarControls =
    handleSearchInput !== undefined ||
    filters !== undefined ||
    columnsControl !== undefined ||
    onReload !== undefined ||
    actions !== undefined;

  return (
    <>
      {hasToolbarControls ? (
        <TableToolbar
          searchValue={searchDebounceMs > 0 ? draftSearch : (searchValue ?? '')}
          onSearchChange={handleSearchInput}
          searchLabel={searchLabel ?? t('table.search')}
          searchPlaceholder={searchPlaceholder ?? t('table.searchPlaceholder')}
          clearSearchLabel={clearSearchLabel ?? t('table.clearSearch')}
          filters={filters}
          columnsControl={columnsControl}
          onReload={onReload}
          reloadLabel={reloadLabel ?? t('table.reload')}
          isReloading={isReloading}
          actions={actions}
        />
      ) : null}
      {chips !== undefined && chips.length > 0 && onClearAllFilters !== undefined ? (
        <FilterChips
          chips={chips}
          clearAllLabel={clearAllLabel ?? t('table.clearFilters')}
          onClearAll={() => {
            setDraftSearch('');
            onClearAllFilters();
          }}
        />
      ) : null}
    </>
  );
}

export { DEFAULT_DEBOUNCE_MS };
