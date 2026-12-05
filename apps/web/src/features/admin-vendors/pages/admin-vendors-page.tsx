import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { useAdminVendors } from '@/features/admin-vendors/api/use-admin-vendors';
import { FeaturedModal } from '@/features/admin-vendors/components/featured-modal';
import { OperationModal } from '@/features/admin-vendors/components/operation-modal';
import { buildVendorColumns } from '@/features/admin-vendors/components/vendor-columns';
import { VendorCounts } from '@/features/admin-vendors/components/vendor-counts';
import { VendorFilters } from '@/features/admin-vendors/components/vendor-filters';
import { formatCount } from '@/features/admin-vendors/format';
import { useVendorParams } from '@/features/admin-vendors/hooks/use-vendor-params';
import type { AdminVendor } from '@/features/admin-vendors/types';
import { cn } from '@/lib/utils';
import {
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  resolveTableState,
} from '@/shared/components';
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  TEXT_LINK,
  type FilterChip,
} from '@/shared/ui';

/** Equal to the DTO's default `limit`, so a URL with `limit` stripped shows the same rows. */
const DEFAULT_PAGE_SIZE = 20;
const TABLE_ID = 'admin-vendors';

type VendorDialog =
  { kind: 'operation'; vendor: AdminVendor } | { kind: 'featured'; vendor: AdminVendor };

/**
 * `/admin/vendors` (plan/03, DR-0013): a list, a detail side panel and three
 * actions. Built on `OpsDataTable` + `RowActions` with sticky right actions
 * and CASL permission gating.
 */
export function AdminVendorsPage() {
  const { t, i18n } = useTranslation('adminVendors');
  const language = i18n.language;
  const { filter, isFiltered, page, pageSize, setFilter, clearFilters } = useVendorParams();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<VendorDialog | null>(null);

  const list = useAdminVendors({ ...filter, page, limit: pageSize });
  const rows = list.data?.items ?? [];
  const meta = list.data?.meta;

  const columns = buildVendorColumns({
    t,
    language,
    detailLink: (id) => `/admin/vendors/${id}`,
    onChangeOperation: (vendor) => {
      setDialog({ kind: 'operation', vendor });
    },
    onChangeFeatured: (vendor) => {
      setDialog({ kind: 'featured', vendor });
    },
  });

  const resolvedState = resolveTableState({
    query: list,
    hasData: list.data !== undefined,
    rowCount: rows.length,
    hasFilters: isFiltered,
  });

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

  return (
    <PageShell width="full" header={<PageHeader title={t('title')} subtitle={t('description')} />}>
      <VendorCounts
        activeStatus={filter.status}
        onSelect={(status) => {
          setFilter('status', status);
        }}
      />

      <OpsDataTable
        tableId={TABLE_ID}
        caption={t('table.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        state={resolvedState.state}
        isRefetchError={resolvedState.isRefetchError}
        onRetry={() => {
          void list.refetch();
        }}
        pageSize={pageSize}
        isRowDimmed={(row) => !row.isActive || row.operationalStatus === 'OFFLINE'}
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            searchValue={filter.q ?? ''}
            searchLabel={t('filters.search')}
            searchPlaceholder={t('filters.searchPlaceholder')}
            clearSearchLabel={t('filters.clearSearch')}
            onSearchChange={(value) => {
              setFilter('q', value.slice(0, 100));
            }}
            filters={<VendorFilters filter={filter} onChange={setFilter} />}
            chips={chips}
            clearAllLabel={t('filters.clearAll')}
            onClearAllFilters={clearFilters}
            columnsControl={columnsControl}
            onReload={() => {
              void list.refetch();
            }}
            reloadLabel={t('actions.reload')}
            isReloading={list.isFetching}
          />
        )}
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
          meta === undefined ? null : (
            <OpsPagination
              page={meta.page}
              pageSize={pageSize}
              total={meta.total}
              totalPages={meta.totalPages}
              summary={t('table.pageSummary', { total: formatCount(language, meta.total) })}
              hideWhenSinglePage
              onPageChange={(next) => {
                setFilter('page', String(next));
              }}
              onPageSizeChange={(nextSize) => {
                setFilter('limit', nextSize === DEFAULT_PAGE_SIZE ? undefined : String(nextSize));
              }}
            />
          )
        }
      />

      {dialog?.kind === 'operation' ? (
        <OperationModal
          vendor={dialog.vendor}
          onClose={() => {
            setDialog(null);
          }}
          onFixProfile={(vendorId) => {
            void navigate(`/admin/vendors/${vendorId}`);
          }}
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
