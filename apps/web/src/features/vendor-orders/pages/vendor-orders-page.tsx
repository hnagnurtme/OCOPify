import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import {
  useConfirmVendorOrder,
  useHandOverVendorOrder,
  usePackVendorOrder,
  useVendorOrderStats,
  useVendorOrders,
} from '@/features/vendor-orders/api/use-vendor-orders';
import { buildOrderColumns } from '@/features/vendor-orders/components/order-table-columns';
import { formatCount } from '@/features/vendor-orders/format';
import {
  VENDOR_ORDER_TABS,
  nextActionFor,
  type VendorOrderQuery,
  type VendorOrderSummary,
  type VendorOrderTab,
} from '@/features/vendor-orders/types';
import {
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  resolveTableState,
} from '@/shared/components';
import {
  Alert,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  Select,
  Tabs,
  useToast,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

const SORT_ORDERS = ['desc', 'asc'] as const;

/**
 * "Quản lý đơn hàng" (Figma `214:6465`): the status tabs, the filter strip, the
 * table and the pager.
 *
 * Figma's `Filters-Bar` is a bare row rather than a card — so the toolbar goes into
 * `DataTable`'s `toolbar` slot, which is where `TableToolbar` says it belongs
 * and what `/admin/products` already does. It used to sit in a `<Card>` of its
 * own, which put two stacked white boxes above the table and made filtering
 * read as page furniture floating over the list.
 *
 * Every piece of view state is in the URL, the same decision the catalogue
 * screen made: F5 in the middle of a shift must not jump back to the first
 * tab, and a chairperson has to be able to send "the ones waiting to be
 * confirmed" to a colleague as a link. `?status=` rather than `?tab=` because
 * the value is literally the status the API filters on — one fewer mapping to
 * keep in step.
 *
 * The step buttons live in the rows rather than behind a selection: a shop
 * confirms one order at a time as it reads it, and a lot action on a queue
 * where every row is in a different state would be refused for most of them.
 * That is why Figma's `Xác nhận tất cả (2)` button has no counterpart here —
 * there is no batch endpoint behind it either (DR-0037).
 */
export function VendorOrdersPage() {
  const { t, i18n } = useTranslation('vendorOrders');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);

  const tab: VendorOrderTab =
    VENDOR_ORDER_TABS.find((candidate) => candidate === params.get('status')) ?? 'all';
  const page = Math.max(1, Number(params.get('page') ?? '1'));
  const rawPageSize = Number(params.get('pageSize') ?? String(DEFAULT_PAGE_SIZE));
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0 ? rawPageSize : DEFAULT_PAGE_SIZE;
  const search = params.get('q') ?? '';
  const sortOrder = SORT_ORDERS.find((candidate) => candidate === params.get('sort')) ?? 'desc';

  const query: VendorOrderQuery = {
    page,
    limit: pageSize,
    sortOrder,
    ...(tab === 'all' ? {} : { status: tab }),
    ...(search === '' ? {} : { search }),
  };

  const orders = useVendorOrders(query);
  const stats = useVendorOrderStats();

  const confirmOrder = useConfirmVendorOrder();
  const packOrder = usePackVendorOrder();
  const handOver = useHandOverVendorOrder();

  const pendingCode =
    confirmOrder.variables ?? packOrder.variables ?? handOver.variables?.subOrderCode ?? null;
  const isStepping = confirmOrder.isPending || packOrder.isPending || handOver.isPending;

  function setFilter(key: string, value: string | undefined): void {
    const next = new URLSearchParams(params);
    const isDefaultPageSize = key === 'pageSize' && value === String(DEFAULT_PAGE_SIZE);
    if (value === undefined || value === '' || isDefaultPageSize) next.delete(key);
    else next.set(key, value);
    // Page 4 of an unfiltered queue is rarely page 4 of a filtered one, and the
    // empty table that results reads as "no orders" rather than "no page".
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  function onAdvance(row: VendorOrderSummary): void {
    const action = nextActionFor(row.status);
    if (action === null || isStepping) return;

    const onSuccess = () => {
      showToast({ type: 'success', message: t(`toast.${action}`, { code: row.subOrderCode }) });
    };
    const onError = () => {
      showToast({ type: 'error', message: t('toast.failed') });
    };

    if (action === 'confirmation') {
      confirmOrder.mutate(row.subOrderCode, { onSuccess, onError });
      return;
    }
    if (action === 'packing') {
      packOrder.mutate(row.subOrderCode, { onSuccess, onError });
      return;
    }
    handOver.mutate({ subOrderCode: row.subOrderCode }, { onSuccess, onError });
  }

  const columns = buildOrderColumns({
    t,
    language: i18n.language,
    pendingCode: isStepping ? pendingCode : null,
    onAdvance,
  });

  const rows = orders.data?.items ?? [];
  const isFiltered = tab !== 'all' || search !== '';

  const counts = stats.data?.byStatus;
  const overdue = stats.data?.overdueConfirmationCount ?? 0;

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('list.title')}
          subtitle={t('list.subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
        />
      }
    >
      {/* Figma's `Alert-SLA`: the one number on this screen that is a
          deadline rather than a count, so it sits above the tabs. */}
      {overdue === 0 ? null : (
        <Alert tone="danger">{t('list.overdueAlert', { count: overdue })}</Alert>
      )}

      {/*
        `pill`, not Figma's underlined `Tabs-Row`, and the one place this screen
        knowingly departs from `214:6465`. `Tabs`'s underline strip is a
        non-wrapping flex row of fixed-height buttons with no horizontal scroll:
        eight Vietnamese status labels carrying counts shrink past their own
        text at 390px and clip inside a 36px button. `pill` wraps instead. The
        strip needs `overflow-x-auto` before this can follow Figma — a change to
        `shared/ui/tabs.tsx`, which this lane may not touch (DR-0037).
      */}
      <Tabs
        label={t('list.tabsLabel')}
        variant="pill"
        value={tab}
        options={VENDOR_ORDER_TABS.map((candidate) => ({
          value: candidate,
          label: candidate === 'all' ? t('tabs.all') : t(`status.${candidate}`),
          /* Counted over the whole shop by the server. A number taken from the
             twenty rows on screen is wrong on every page but the last. */
          ...(candidate === 'all'
            ? stats.data === undefined
              ? {}
              : { count: stats.data.total }
            : counts === undefined
              ? {}
              : { count: counts[candidate] }),
        }))}
        onValueChange={(value) => {
          setFilter('status', value === 'all' ? undefined : value);
        }}
      >
        <OpsDataTable
          tableId="vendor-orders"
          caption={t('list.tableCaption')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          {...resolveTableState({
            query: orders,
            hasData: orders.data !== undefined,
            rowCount: rows.length,
            hasFilters: isFiltered,
          })}
          pageSize={pageSize}
          onRetry={() => {
            void orders.refetch();
          }}
          emptyState={<EmptyState isInline title={t('list.empty')} />}
          noResultsState={
            <EmptyState
              isInline
              title={t('list.noResults')}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setParams(new URLSearchParams());
                  }}
                >
                  {t('table.clearFilters', { ns: 'common' })}
                </Button>
              }
            />
          }
          errorState={
            <ErrorState
              isInline
              title={t('common.loadFailed')}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    void orders.refetch();
                  }}
                >
                  {t('common.retry')}
                </Button>
              }
            />
          }
          /* Figma `Filters-Bar`: one strip, inside the table's card and above
             the header row, not a second card stacked over it. */
          toolbar={(columnsControl) => (
            <OpsTableToolbar
              searchValue={search}
              searchLabel={t('list.search.label')}
              searchPlaceholder={t('list.search.placeholder')}
              clearSearchLabel={t('list.search.clear')}
              onSearchChange={(value) => {
                setFilter('q', value);
              }}
              onReload={() => {
                void orders.refetch();
                void stats.refetch();
              }}
              reloadLabel={t('list.reload')}
              isReloading={orders.isFetching}
              columnsControl={columnsControl}
              filters={
                <Select
                  size="sm"
                  aria-label={t('list.sort.label')}
                  value={sortOrder}
                  options={SORT_ORDERS.map((value) => ({
                    value,
                    label: t(`list.sort.${value}`),
                  }))}
                  onChange={(event) => {
                    setFilter('sort', event.target.value === 'desc' ? undefined : 'asc');
                  }}
                />
              }
            />
          )}
          footer={
            orders.data === undefined || orders.data.meta.totalPages <= 1 ? null : (
              <OpsPagination
                page={orders.data.meta.page}
                totalPages={orders.data.meta.totalPages}
                total={orders.data.meta.total}
                pageSize={pageSize}
                summary={t('list.pageSummary', {
                  total: formatCount(i18n.language, orders.data.meta.total),
                })}
                previousLabel={t('common.previous')}
                nextLabel={t('common.next')}
                onPageChange={(next) => {
                  setFilter('page', String(next));
                }}
                onPageSizeChange={(size) => {
                  setFilter('pageSize', String(size));
                }}
              />
            )
          }
        />
      </Tabs>
    </PageShell>
  );
}
