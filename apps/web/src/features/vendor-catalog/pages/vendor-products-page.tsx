import { PackagePlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import { usePublicationBatch } from '@/features/vendor-catalog/api/use-publication-batch';
import {
  useSaveStockBatch,
  type StockDraft,
} from '@/features/vendor-catalog/api/use-stock-mutations';
import { useVendorCertifications } from '@/features/vendor-catalog/api/use-vendor-certifications';
import { useVendorProducts } from '@/features/vendor-catalog/api/use-vendor-products';
import { CertificationAlert } from '@/features/vendor-catalog/components/certification-alert';
import { buildProductColumns } from '@/features/vendor-catalog/components/product-table-columns';
import { RejectedProductsAlert } from '@/features/vendor-catalog/components/rejection-alert';
import {
  CERTIFICATION_STATES,
  VENDOR_PRODUCT_SORT_FIELDS,
  toProductStatus,
  type CertificationState,
  type VendorProductQuery,
  type VendorProductSortField,
} from '@/features/vendor-catalog/types';
import {
  ConfirmActionButton,
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  resolveTableState,
} from '@/shared/components';
import {
  Button,
  CheckboxField,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  Select,
  StickyFormBar,
  Tabs,
  parseSort,
  serializeSort,
  useToast,
  type FilterChip,
  type SortState,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

/**
 * Five tabs, not the four Figma draws.
 *
 * `all` exists so that "Bạn chưa có sản phẩm nào" is only ever shown when it is
 * true: with a status filter always applied, an empty result is indistinguish-
 * able from an empty shop, and `DataTable`'s `empty` state could never be
 * reached (DR-0014). It is also the landing tab, so a cooperative's first draft
 * is visible the moment it is created rather than hidden behind `Tạm ẩn`.
 */
const TABS = ['all', 'selling', 'pending', 'hidden', 'outOfStock'] as const;
type TabValue = (typeof TABS)[number];

/** Each tab is a server-side filter, never a client-side slice of one page. */
const TAB_FILTER: Record<TabValue, Partial<VendorProductQuery>> = {
  all: {},
  selling: { status: 'PUBLISHED' },
  pending: { status: 'PENDING_REVIEW' },
  hidden: { status: 'DRAFT' },
  outOfStock: { stockState: 'OUT' },
};

function isSortField(value: string): value is VendorProductSortField {
  return VENDOR_PRODUCT_SORT_FIELDS.some((candidate) => candidate === value);
}

/**
 * The shop's catalogue: three counters, an expiry band, one table that edits
 * stock in place, and two panels.
 *
 * Every piece of view state is in the URL (`plan/02-vendor-catalog.md` §3):
 * F5 in the middle of a stock edit must not jump back to the first tab, and a
 * chairperson has to be able to send "the ones waiting for review" to the
 * platform team as a link. The one thing deliberately *not* in the URL — and
 * not in localStorage either — is the stock draft: a stale quantity restored
 * three days later on a shared office computer is an oversell (§7).
 */
export function VendorProductsPage() {
  const { t, i18n } = useTranslation('vendorCatalog');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);
  const navigate = useNavigate();

  const tab: TabValue = TABS.find((candidate) => candidate === params.get('tab')) ?? 'all';
  const page = Math.max(1, Number(params.get('page') ?? '1'));
  const rawPageSize = Number(params.get('pageSize') ?? String(DEFAULT_PAGE_SIZE));
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0 ? rawPageSize : DEFAULT_PAGE_SIZE;
  const search = params.get('q') ?? '';
  const sort: SortState | null = parseSort(params.get('sort') ?? '');
  const certificationState: CertificationState | undefined = CERTIFICATION_STATES.find(
    (candidate) => candidate === params.get('cert'),
  );

  const sortBy: VendorProductSortField =
    sort !== null && isSortField(sort.field) ? sort.field : 'createdAt';
  const sortOrder = sort?.direction ?? 'desc';

  const query: VendorProductQuery = {
    page,
    limit: pageSize,
    sortBy,
    sortOrder,
    ...TAB_FILTER[tab],
    ...(search === '' ? {} : { search }),
    ...(certificationState === undefined ? {} : { certificationState }),
  };

  const products = useVendorProducts(query);
  const stats = products.data?.meta.stats;
  const certifications = useVendorCertifications();
  const saveStock = useSaveStockBatch();
  const publicationBatch = usePublicationBatch();

  const [drafts, setDrafts] = useState<ReadonlyMap<string, StockDraft>>(new Map());
  const [rowErrors, setRowErrors] = useState<ReadonlyMap<string, string>>(new Map());
  /*
   * Picked rows for a lot action. Not on the URL, unlike every filter: a link
   * that restores a selection would restore an intention, and the next person
   * to open it would be one click from hiding six products they never picked.
   */
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set());

  const rows = useMemo(() => products.data?.items ?? [], [products.data]);

  /** What each variant looked like before the shop touched it. */
  const originals = useMemo(() => {
    const map = new Map<string, StockDraft>();
    for (const row of rows) {
      if (row.defaultVariant === null) continue;
      map.set(row.defaultVariant.id, {
        stockQuantity: row.defaultVariant.stockQuantity,
        isActive: row.defaultVariant.isActive,
      });
    }
    return map;
  }, [rows]);

  function setFilter(key: string, value: string | undefined) {
    const next = new URLSearchParams(params);
    const isDefaultPageSize = key === 'pageSize' && value === String(DEFAULT_PAGE_SIZE);
    if (value === undefined || value === '' || isDefaultPageSize) next.delete(key);
    else next.set(key, value);
    // Page 4 of an unfiltered list is rarely page 4 of a filtered one, and the
    // empty table that results reads as "no products" rather than "no page".
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  function onDraftChange(variantId: string, next: StockDraft) {
    setDrafts((current) => {
      const updated = new Map(current);
      const original = originals.get(variantId);

      // Typing a value and typing it back is not a change. Without this the
      // counter on the save button says "1" for a row nobody edited.
      if (original?.stockQuantity === next.stockQuantity && original.isActive === next.isActive) {
        updated.delete(variantId);
      } else {
        updated.set(variantId, next);
      }
      return updated;
    });
  }

  function onSaveStock() {
    const batch = new Map(drafts);
    saveStock.mutate(batch, {
      onSuccess: (outcomes) => {
        const failed = outcomes.filter((outcome) => outcome.error !== null);
        const remaining = new Map<string, StockDraft>();
        const errors = new Map<string, string>();

        for (const outcome of failed) {
          const draft = batch.get(outcome.variantId);
          // The failed row keeps the number the shop typed, so the edit is not
          // lost along with the request (`plan` §5.3).
          if (draft !== undefined) remaining.set(outcome.variantId, draft);
          errors.set(outcome.variantId, outcome.error?.message ?? t('toast.stockFailed'));
        }

        setDrafts(remaining);
        setRowErrors(errors);

        if (failed.length === 0) {
          showToast({
            type: 'success',
            message: t('toast.stockSaved', { count: outcomes.length }),
          });
        } else {
          showToast({
            type: 'error',
            message: t('toast.stockPartial', {
              saved: outcomes.length - failed.length,
              failed: failed.length,
            }),
          });
        }
      },
      onError: () => {
        showToast({ type: 'error', message: t('toast.stockFailed') });
      },
    });
  }

  function resetDrafts() {
    setDrafts(new Map());
    setRowErrors(new Map());
  }

  function toggleSelected(productId: string, isSelected: boolean): void {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (isSelected) next.add(productId);
      else next.delete(productId);
      return next;
    });
  }

  const selectedRows = rows.filter((row) => selectedIds.has(row.id));
  const withdrawable = selectedRows.filter((row) => toProductStatus(row.status) === 'PUBLISHED');
  const submittable = selectedRows.filter((row) => toProductStatus(row.status) === 'DRAFT');

  /**
   * One gesture, n requests (DR-0012 Q14). Each product answers for itself, so
   * one row in the wrong state does not take the others down with it.
   */
  function runBatch(action: 'withdraw' | 'submit', ids: string[]): void {
    publicationBatch.mutate(
      { action, productIds: ids },
      {
        onSuccess: (outcomes) => {
          const failed = outcomes.filter((outcome) => outcome.error !== null);
          setSelectedIds(new Set());

          if (failed.length === 0) {
            showToast({
              type: 'success',
              message: t('batch.done', { count: outcomes.length }),
            });
          } else {
            showToast({
              type: 'error',
              message: t('batch.partial', {
                saved: outcomes.length - failed.length,
                failed: failed.length,
              }),
            });
          }
        },
        onError: () => {
          showToast({ type: 'error', message: t('batch.failed') });
        },
      },
    );
  }

  const columns = buildProductColumns({
    t,
    language: i18n.language,
    drafts,
    rowErrors,
    onDraftChange,
    selectedIds,
    onToggleSelected: toggleSelected,
    selectLabel: t('batch.select'),
  });

  const isFiltered = tab !== 'all' || search !== '' || certificationState !== undefined;
  const isAllVisibleSelected = rows.length > 0 && rows.every((row) => selectedIds.has(row.id));

  const chips: readonly FilterChip[] =
    certificationState === undefined
      ? []
      : [
          {
            key: 'cert',
            label: `${t('filters.certification')}: ${t(`filters.certificationState.${certificationState}`)}`,
            removeLabel: t('filters.remove', { name: t('filters.certification') }),
            onRemove: () => {
              setFilter('cert', undefined);
            },
          },
        ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
        />
      }
    >
      <CertificationAlert rows={certifications.data?.items ?? []} />
      <RejectedProductsAlert rows={rows} />

      <Tabs
        label={t('tabsLabel')}
        variant="pill"
        value={tab}
        options={TABS.map((candidate) => ({
          value: candidate,
          label: t(`tabs.${candidate}`),
          /* Only the two counts the server already computes over the whole
               shop. `Chờ duyệt` and `Tạm ẩn` would need a count per status,
               and a number taken from the twenty rows on screen is wrong on
               every page but the last (DR-0029). */
          ...(candidate === 'selling' && stats !== undefined
            ? { count: stats.sellingSkuCount }
            : {}),
          ...(candidate === 'outOfStock' && stats !== undefined
            ? { count: stats.outOfStockCount }
            : {}),
        }))}
        actions={
          <Button
            onClick={() => {
              void navigate('/vendor/products/new');
            }}
          >
            <PackagePlus className="size-4" aria-hidden="true" />
            {t('actions.create')}
          </Button>
        }
        onValueChange={(value) => {
          setFilter('tab', value === 'all' ? undefined : value);
        }}
      >
        <OpsDataTable
          tableId="vendor-products"
          caption={t('tableCaption')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          {...resolveTableState({
            query: products,
            hasData: products.data !== undefined,
            rowCount: rows.length,
            hasFilters: isFiltered,
          })}
          pageSize={pageSize}
          onRetry={() => {
            void products.refetch();
          }}
          sort={sort}
          sortLabel={t('table.sortBy')}
          onSortChange={(next) => {
            setFilter('sort', next === null ? undefined : serializeSort(next));
          }}
          headerCellOverride={
            rows.length > 0
              ? {
                  select: (
                    <CheckboxField
                      id="select-all-vendor-products"
                      label={<span className="sr-only">{t('batch.select')}</span>}
                      checked={isAllVisibleSelected}
                      onChange={(event) => {
                        setSelectedIds((current) => {
                          const next = new Set(current);
                          for (const row of rows) {
                            if (event.target.checked) next.add(row.id);
                            else next.delete(row.id);
                          }
                          return next;
                        });
                      }}
                    />
                  ),
                }
              : undefined
          }
          /* A row with unsaved edits is tinted *and* carries the word
               "Chưa lưu" in its stock cell: colour alone excludes roughly one
               reader in twelve (rule 11 §G2). */
          rowClassName={(row) =>
            row.defaultVariant !== null && drafts.has(row.defaultVariant.id)
              ? 'bg-warning-light'
              : undefined
          }
          toolbar={(columnsControl) => (
            <OpsTableToolbar
              searchValue={search}
              searchLabel={t('search.label')}
              searchPlaceholder={t('search.placeholder')}
              clearSearchLabel={t('search.clear')}
              onSearchChange={(value) => {
                setFilter('q', value);
              }}
              onReload={() => {
                void products.refetch();
              }}
              reloadLabel={t('actions.reload')}
              isReloading={products.isFetching}
              columnsControl={columnsControl}
              filters={
                <Select
                  size="sm"
                  aria-label={t('filters.certification')}
                  value={certificationState ?? ''}
                  placeholder={t('filters.certificationAll')}
                  options={CERTIFICATION_STATES.map((candidate) => ({
                    value: candidate,
                    label: t(`filters.certificationState.${candidate}`),
                  }))}
                  onChange={(event) => {
                    setFilter('cert', event.target.value);
                  }}
                />
              }
              chips={chips}
              clearAllLabel={t('filters.clearAll')}
              onClearAllFilters={() => {
                setParams(new URLSearchParams());
              }}
            />
          )}
          emptyState={
            <EmptyState
              isInline
              title={t('empty.title')}
              description={t('empty.description')}
              action={
                <Button
                  onClick={() => {
                    void navigate('/vendor/products/new');
                  }}
                >
                  <PackagePlus className="size-4" aria-hidden="true" />
                  {t('actions.create')}
                </Button>
              }
            />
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
                    setParams(new URLSearchParams());
                  }}
                >
                  {t('noResults.clear')}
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
                    void products.refetch();
                  }}
                >
                  {t('actions.retry')}
                </Button>
              }
            />
          }
          footer={
            products.data === undefined ? null : (
              <OpsPagination
                page={products.data.meta.page}
                totalPages={products.data.meta.totalPages}
                total={products.data.meta.total}
                pageSize={pageSize}
                summary={t('table.pageSummary', { total: products.data.meta.total })}
                previousLabel={t('table.previous')}
                nextLabel={t('table.next')}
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

      {/* The batch bar appears only when there is something to save, so it does
          not occupy the bottom of every page view. The count is announced
          politely: a shop editing a sixth row should hear the total change
          without the focus leaving the cell (`plan` §9). */}
      {/* The lot bar and the stock bar never show at once: a shop either edits
          numbers in place or picks rows for an action, and two sticky bars
          stacked at the bottom of a phone screen hide the table. */}
      {drafts.size === 0 && selectedIds.size > 0 ? (
        <StickyFormBar
          status={
            <span aria-live="polite">{t('batch.selected', { count: selectedIds.size })}</span>
          }
        >
          <Button
            variant="outline"
            onClick={() => {
              setSelectedIds(new Set());
            }}
            disabled={publicationBatch.isPending}
          >
            {t('batch.clear')}
          </Button>
          <Button
            variant="outline"
            isLoading={publicationBatch.isPending}
            disabled={submittable.length === 0}
            onClick={() => {
              runBatch(
                'submit',
                submittable.map((row) => row.id),
              );
            }}
          >
            {t('batch.submit', { count: submittable.length })}
          </Button>
          <ConfirmActionButton
            variant="destructive"
            size="md"
            label={t('batch.withdraw', { count: withdrawable.length })}
            isLoading={publicationBatch.isPending}
            disabled={withdrawable.length === 0}
            confirm={{
              title: t('batch.withdraw', { count: withdrawable.length }),
              message: t('batch.selected', { count: withdrawable.length }),
              tone: 'danger',
            }}
            onConfirm={() => {
              runBatch(
                'withdraw',
                withdrawable.map((row) => row.id),
              );
            }}
          />
        </StickyFormBar>
      ) : null}

      {drafts.size === 0 ? null : (
        <StickyFormBar
          status={<span aria-live="polite">{t('stock.pending', { count: drafts.size })}</span>}
        >
          <Button variant="outline" onClick={resetDrafts} disabled={saveStock.isPending}>
            {t('stock.revert')}
          </Button>
          <Button onClick={onSaveStock} isLoading={saveStock.isPending}>
            {t('stock.save', { count: drafts.size })}
          </Button>
        </StickyFormBar>
      )}
    </PageShell>
  );
}
