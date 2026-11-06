import { useEffect, useState } from 'react';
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
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  FilterChips,
  PageHeader,
  PageShell,
  Pagination,
  TableToolbar,
  type DataTableState,
  type FilterChip,
} from '@/shared/ui';

const PAGE_SIZE = 20;
const SEARCH_DEBOUNCE_MS = 300;

/**
 * `/admin/users` (DR-0011): the list, a detail `SidePanel`, and three
 * reversible actions. No create and no delete. Filters, page and the open
 * panel live in the URL; the search text is debounced into `?q=`, the one
 * place a fragment of an email can end up there (plan/04 §8.3).
 */
export function AdminUsersPage() {
  const { t, i18n } = useTranslation('adminUsers');
  const navigate = useNavigate();
  const selfId = useAuthStore((state) => state.user?.id ?? null);
  const { filter, page, selectedId, setFilter, linkTo, closePanel, clearFilters } = useUserParams();

  const [search, setSearch] = useState(filter.q ?? '');
  useEffect(() => {
    if (search === (filter.q ?? '')) return undefined;
    const timer = setTimeout(() => {
      setFilter('q', search);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
    // `setFilter` is a new closure each render; the timer depends on the text only.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce keyed on the typed text
  }, [search]);

  const list = useAdminUsers({ ...filter, page, limit: PAGE_SIZE });
  const rows = list.data?.items ?? [];
  const meta = list.data?.meta;
  const isFiltered =
    filter.role !== undefined ||
    filter.isActive !== undefined ||
    filter.isEmailVerified !== undefined ||
    filter.vendorId !== undefined ||
    (filter.q ?? '') !== '';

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
      <DataTable
        caption={t('table.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        state={tableState}
        pageSize={PAGE_SIZE}
        toolbar={
          <>
            <TableToolbar
              searchValue={search}
              searchLabel={t('search.label')}
              searchPlaceholder={t('search.placeholder')}
              clearSearchLabel={t('actions.clearSearch')}
              onSearchChange={setSearch}
              filters={<UserFilters filter={filter} onChange={setFilter} />}
              onReload={() => {
                void list.refetch();
              }}
              reloadLabel={t('actions.reload')}
              isReloading={list.isFetching}
            />
            <FilterChips
              chips={chips}
              clearAllLabel={t('actions.clearFilters')}
              onClearAll={() => {
                setSearch('');
                clearFilters();
              }}
            />
          </>
        }
        emptyState={
          <EmptyState isInline title={t('empty.title')} description={t('empty.description')} />
        }
        noResultsState={
          <EmptyState
            isInline
            title={t('noResults.title')}
            description={t('noResults.description')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearch('');
                  clearFilters();
                }}
              >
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
          meta === undefined || meta.totalPages <= 1 ? null : (
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              summary={t('table.pageSummary', { total: formatCount(i18n.language, meta.total) })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={(next) => {
                setFilter('page', String(next));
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
