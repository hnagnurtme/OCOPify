import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useAdminVendors } from '@/features/admin-vendors/api/use-admin-vendors';
import { FeaturedModal } from '@/features/admin-vendors/components/featured-modal';
import { OperationModal } from '@/features/admin-vendors/components/operation-modal';
import { buildVendorColumns } from '@/features/admin-vendors/components/vendor-columns';
import { VendorCounts } from '@/features/admin-vendors/components/vendor-counts';
import { VendorDetailPanel } from '@/features/admin-vendors/components/vendor-detail-panel';
import { VendorFilters } from '@/features/admin-vendors/components/vendor-filters';
import { formatCount } from '@/features/admin-vendors/format';
import { useVendorParams } from '@/features/admin-vendors/hooks/use-vendor-params';
import type { AdminVendor } from '@/features/admin-vendors/types';
import { cn } from '@/lib/utils';
import {
  Button,
  ColumnVisibilityMenu,
  DataTable,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  PageShell,
  Pagination,
  TableToolbar,
  TEXT_LINK,
  useColumnVisibility,
  type DataTableState,
  type FilterChip,
} from '@/shared/ui';

/** Equal to the DTO's default `limit`, so a URL with `limit` stripped shows the same rows. */
const PAGE_SIZE = 20;
const TABLE_ID = 'admin-vendors';

type VendorDialog =
  { kind: 'operation'; vendor: AdminVendor } | { kind: 'featured'; vendor: AdminVendor };

/**
 * `/admin/vendors` (plan/03, DR-0013): a list, a detail side panel and three
 * actions. There is no Figma frame for it; it is built from `shared/ui`.
 *
 * The view lives in the URL: `q`, `status`, `active`, `featured`, `page` and
 * `vendor` (the open panel). The table is never sortable (the endpoint takes no
 * `sortBy`), has no create button (shops are born from an accepted application)
 * and no delete (Q-V5). Suspension is not here: `/admin/operations` owns it.
 */
export function AdminVendorsPage() {
  const { t, i18n } = useTranslation('adminVendors');
  const language = i18n.language;
  const {
    params,
    filter,
    isFiltered,
    page,
    selectedId,
    setFilter,
    setParams,
    linkTo,
    clearFilters,
    closePanel,
  } = useVendorParams();
  const [dialog, setDialog] = useState<VendorDialog | null>(null);

  const list = useAdminVendors({ ...filter, page, limit: PAGE_SIZE });
  const rows = list.data?.items ?? [];
  const meta = list.data?.meta;

  const columns = buildVendorColumns({
    t,
    language,
    panelLink: (id) => linkTo({ vendor: id }),
    onChangeOperation: (vendor) => {
      setDialog({ kind: 'operation', vendor });
    },
    onChangeFeatured: (vendor) => {
      setDialog({ kind: 'featured', vendor });
    },
  });
  const visibility = useColumnVisibility(TABLE_ID, columns);

  const tableState: DataTableState = list.isError
    ? 'error'
    : list.isPending
      ? 'loading'
      : list.isFetching
        ? 'reloading'
        : rows.length === 0
          ? isFiltered
            ? 'no-results'
            : 'empty'
          : 'ready';

  const chips: FilterChip[] = [
    ...(filter.q === undefined ? [] : [chip('q', t('chips.q', { value: filter.q }))]),
    ...(filter.status === undefined
      ? []
      : [chip('status', t('chips.status', { value: t(`status.${filter.status}`) }))]),
    ...(filter.active === undefined
      ? []
      : [chip('active', t('chips.active', { value: yesNo(filter.active) }))]),
    ...(filter.featured === undefined
      ? []
      : [chip('featured', t('chips.featured', { value: yesNo(filter.featured) }))]),
  ];

  function yesNo(value: boolean): string {
    return value ? t('filters.yes') : t('filters.no');
  }

  function chip(key: 'q' | 'status' | 'active' | 'featured', label: string): FilterChip {
    return {
      key,
      label,
      removeLabel: t('filters.remove', { filter: label }),
      onRemove: () => {
        setFilter(key, undefined);
      },
    };
  }

  function openPanel(vendorId: string) {
    const next = new URLSearchParams(params);
    next.set('vendor', vendorId);
    setParams(next);
  }

  return (
    <PageShell width="full" header={<PageHeader title={t('title')} subtitle={t('description')} />}>
      <VendorCounts
        activeStatus={filter.status}
        onSelect={(status) => {
          setFilter('status', status);
        }}
      />

      <DataTable
        caption={t('table.caption')}
        columns={visibility.visibleColumns}
        rows={rows}
        rowKey={(row) => row.id}
        state={tableState}
        pageSize={PAGE_SIZE}
        isRowDimmed={(row) => !row.isActive || row.operationalStatus === 'OFFLINE'}
        toolbar={
          <>
            <TableToolbar
              searchValue={filter.q ?? ''}
              searchLabel={t('filters.search')}
              searchPlaceholder={t('filters.searchPlaceholder')}
              clearSearchLabel={t('filters.clearSearch')}
              onSearchChange={(value) => {
                setFilter('q', value.slice(0, 100));
              }}
              filters={<VendorFilters filter={filter} onChange={setFilter} />}
              columnsControl={
                <ColumnVisibilityMenu
                  hideableColumns={visibility.hideableColumns}
                  hiddenIds={visibility.hiddenIds}
                  toggle={visibility.toggle}
                  reset={visibility.reset}
                  label={t('table.columns')}
                  resetLabel={t('table.columnsReset')}
                />
              }
              onReload={() => {
                void list.refetch();
              }}
              reloadLabel={t('actions.reload')}
              isReloading={list.isFetching}
            />
            <FilterChips
              chips={chips}
              clearAllLabel={t('filters.clearAll')}
              onClearAll={clearFilters}
            />
          </>
        }
        emptyState={
          // Nothing exists yet: the way on is the application queue, not a create button.
          <EmptyState
            isInline
            title={t('empty.title')}
            description={t('empty.description')}
            action={
              <Link to="/admin/vendor-applications" className={cn(TEXT_LINK, 'text-label')}>
                {t('empty.link')}
              </Link>
            }
          />
        }
        noResultsState={
          // Something exists but the filters are too narrow: the way on is to widen them.
          <EmptyState
            isInline
            title={t('noResults.title')}
            description={t('noResults.description')}
            action={
              <Button variant="outline" onClick={clearFilters}>
                {t('filters.clearAll')}
              </Button>
            }
          />
        }
        errorState={
          <ErrorState
            isInline
            title={t('error.title')}
            description={t('error.description')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void list.refetch();
                }}
              >
                {t('actions.retry')}
              </Button>
            }
          />
        }
        footer={
          meta === undefined || meta.totalPages <= 1 ? null : (
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              summary={t('table.pageSummary', { total: formatCount(language, meta.total) })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={(next) => {
                setFilter('page', String(next));
              }}
            />
          )
        }
      />

      {selectedId === undefined ? null : (
        <VendorDetailPanel
          vendorId={selectedId}
          // While a dialog is open on top, Escape must close only the dialog: both
          // listen on the document, and losing the panel would lose its unsaved draft.
          onClose={dialog === null ? closePanel : noop}
          onChangeOperation={(vendor) => {
            setDialog({ kind: 'operation', vendor });
          }}
          onChangeFeatured={(vendor) => {
            setDialog({ kind: 'featured', vendor });
          }}
        />
      )}

      {dialog?.kind === 'operation' ? (
        <OperationModal
          vendor={dialog.vendor}
          onClose={() => {
            setDialog(null);
          }}
          onFixProfile={openPanel}
        />
      ) : null}
      {dialog?.kind === 'featured' ? (
        <FeaturedModal
          vendor={dialog.vendor}
          onClose={() => {
            setDialog(null);
          }}
        />
      ) : null}
    </PageShell>
  );
}

function noop(): void {
  return undefined;
}
