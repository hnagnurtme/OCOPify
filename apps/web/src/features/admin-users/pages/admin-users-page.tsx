import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import { useAdminUsers } from '@/features/admin-users/api/use-admin-users';
import { buildUserColumns } from '@/features/admin-users/components/user-columns';
import { UserDetailPanel } from '@/features/admin-users/components/user-detail-panel';
import { UserFilters } from '@/features/admin-users/components/user-filters';
import { formatCount } from '@/features/admin-users/format';
import { useUserParams } from '@/features/admin-users/hooks/use-user-params';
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
  type FilterChip,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;
const TABLE_ID = 'admin-users';

/**
 * `/admin/users` (DR-0011): the list, a detail `SidePanel`, and three
 * reversible actions. Built on `OpsDataTable` (`highlightedRowId={selectedId}`
 * in `bg-selected`, sticky right actions, `ColumnVisibilityMenu`, and
 * `OpsPagination` with rows-per-page selector).
 */
export function AdminUsersPage() {
  const { t, i18n } = useTranslation('adminUsers');
  const navigate = useNavigate();
  const selfId = useAuthStore((state) => state.user?.id ?? null);
  const { filter, page, pageSize, selectedId, setFilter, linkTo, closePanel, clearFilters } =
    useUserParams();

  const list = useAdminUsers({ ...filter, page, limit: pageSize });
  const rows = list.data?.items ?? [];
  const meta = list.data?.meta;
  const isFiltered =
    filter.role !== undefined ||
    filter.isActive !== undefined ||
    filter.isEmailVerified !== undefined ||
    filter.vendorId !== undefined ||
    (filter.q ?? '') !== '';

  const resolvedState = resolveTableState({
    query: list,
    hasData: list.data !== undefined,
    rowCount: rows.length,
    hasFilters: isFiltered,
  });

  const columns = buildUserColumns({
    t,
    language: i18n.language,
    linkTo,
    onOpen: (user) => {
      void navigate(linkTo({ user: user.id }));
    },
  });

  const chips: FilterChip[] = [
    ...(filter.role === undefined
      ? []
      : [
          {
            key: 'role',
            label: t('chips.role', { value: t(`role.${filter.role}`) }),
            removeLabel: t('chips.remove', { name: t('filters.role') }),
            onRemove: () => {
              setFilter('role', undefined);
            },
          },
        ]),
    ...(filter.isActive === undefined
      ? []
      : [
          {
            key: 'active',
            label: t('chips.status', {
              value: t(filter.isActive ? 'status.active' : 'status.inactive'),
            }),
            removeLabel: t('chips.remove', { name: t('filters.status') }),
            onRemove: () => {
              setFilter('isActive', undefined);
            },
          },
        ]),
    ...(filter.isEmailVerified === undefined
      ? []
      : [
          {
            key: 'verified',
            label: t('chips.verified', {
              value: t(filter.isEmailVerified ? 'filters.verifiedYes' : 'filters.verifiedNo'),
            }),
            removeLabel: t('chips.remove', { name: t('filters.verified') }),
            onRemove: () => {
              setFilter('isEmailVerified', undefined);
            },
          },
        ]),
    ...(filter.vendorId === undefined
      ? []
      : [
          {
            key: 'vendorId',
            label: t('chips.vendor'),
            removeLabel: t('chips.remove', { name: t('chips.vendor') }),
            onRemove: () => {
              setFilter('vendorId', undefined);
            },
          },
        ]),
  ];

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('subtitle')} />}>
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
        highlightedRowId={selectedId}
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            searchValue={filter.q ?? ''}
            searchDebounceMs={SEARCH_DEBOUNCE_MS}
            searchLabel={t('search.label')}
            searchPlaceholder={t('search.placeholder')}
            clearSearchLabel={t('actions.clearSearch')}
            onSearchChange={(value) => {
              setFilter('q', value);
            }}
            filters={<UserFilters filter={filter} onChange={setFilter} />}
            chips={chips}
            clearAllLabel={t('actions.clearFilters')}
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
          <EmptyState isInline title={t('empty.title')} description={t('empty.description')} />
        }
        noResultsState={
          <EmptyState
            isInline
            title={t('noResults.title')}
            description={t('noResults.description')}
            action={
              <Button variant="outline" onClick={clearFilters}>
                {t('actions.clearFilters')}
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
              summary={t('table.pageSummary', { total: formatCount(i18n.language, meta.total) })}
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

      {selectedId === null ? null : (
        <UserDetailPanel
          key={selectedId}
          userId={selectedId}
          selfId={selfId}
          onClose={closePanel}
        />
      )}
    </PageShell>
  );
}
