import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import type { ProductStatus } from '@repo/shared-types';

import {
  usePublishProduct,
  useRejectProduct,
  useUnpublishProduct,
} from '@/features/admin-products/api/use-admin-product-mutations';
import { useAdminProducts } from '@/features/admin-products/api/use-admin-products';
import { ProductRejectionDialog } from '@/features/admin-products/components/product-rejection-dialog';
import { ProductReviewPanel } from '@/features/admin-products/components/product-review-panel';
import type { ProductRowAction } from '@/features/admin-products/components/product-row-actions';
import { buildAdminProductColumns } from '@/features/admin-products/components/product-table-columns';
import {
  isAdminProductSortField,
  type AdminProductQuery,
  type AdminProductSortField,
  type AdminProductSummary,
  type RejectProductBody,
} from '@/features/admin-products/types';
import type { ApiError } from '@/lib/http/client';
import {
  Alert,
  Button,
  ColumnVisibilityMenu,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Stack,
  TableToolbar,
  Tabs,
  parseSort,
  serializeSort,
  useColumnVisibility,
  useToast,
  type DataTableState,
  type SortState,
} from '@/shared/ui';

const PAGE_SIZE = 20;

/**
 * Five tabs, and the queue comes first.
 *
 * `pending` is the landing tab because the review queue is why this screen
 * exists (DR-0016). That means a status filter is always applied on arrival, so
 * `empty` is only reachable from `all` — the mirror image of `/vendor/products`,
 * where a shop opens the page to look at its own catalogue and `all` leads
 * (DR-0014, DR-0018).
 */
const TABS = ['pending', 'draft', 'published', 'archived', 'all'] as const;
type TabValue = (typeof TABS)[number];

/** Each tab is a server-side filter, never a client-side slice of one page. */
const TAB_STATUS: Record<TabValue, ProductStatus | undefined> = {
  pending: 'PENDING_REVIEW',
  draft: 'DRAFT',
  published: 'PUBLISHED',
  archived: 'ARCHIVED',
  all: undefined,
};

interface PendingAction {
  row: AdminProductSummary;
  kind: ProductRowAction;
}

/**
 * The platform's product review queue: every shop's catalogue in one table,
 * with the two actions `06_Information_Architecture_Screens.md` CỤM 3 màn 3
 * asks for, and a read-only panel holding everything the seven publication
 * checks look at.
 *
 * Tab, page, search, sort and the open panel all live in the URL (rule 04 §C3):
 * a reviewer sends a colleague "the ones waiting", and back/forward has to work
 * while walking a queue. The only things in component state are the
 * confirmation dialog and the last refusal — neither is a view a link should
 * reproduce.
 */
export function AdminProductsPage() {
  const { t, i18n } = useTranslation('adminProducts');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();

  const tab: TabValue = TABS.find((candidate) => candidate === params.get('tab')) ?? 'pending';
  const page = Math.max(1, Number(params.get('page') ?? '1'));
  const search = params.get('q') ?? '';
  const sort: SortState | null = parseSort(params.get('sort') ?? '');
  const openProductId = params.get('product') ?? undefined;

  const sortBy: AdminProductSortField =
    sort !== null && isAdminProductSortField(sort.field) ? sort.field : 'createdAt';
  const sortOrder = sort?.direction ?? 'desc';

  const status = TAB_STATUS[tab];

  const query: AdminProductQuery = {
    page,
    limit: PAGE_SIZE,
    sortBy,
    sortOrder,
    ...(status === undefined ? {} : { status }),
    ...(search === '' ? {} : { search }),
  };

  const products = useAdminProducts(query);
  const publish = usePublishProduct();
  const unpublish = useUnpublishProduct();
  const reject = useRejectProduct();

  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  /**
   * The reason the last publication was refused, kept word for word.
   *
   * `ProductPublicationService` checks seven conditions and names the one that
   * failed — the shop is not `READY_FOR_SALE`, there is no verified public
   * image, the current OCOP certificate has expired, the default variant has no
   * price. Collapsing those into one sentence would throw away the whole value
   * of the checks, and a toast would take the sentence off screen before it is
   * read (DR-0018, decision 9).
   */
  const [refusal, setRefusal] = useState<{ name: string; detail: string } | null>(null);
  const refusalRef = useRef<HTMLDivElement>(null);

  const rows = products.data?.items ?? [];

  function setFilter(key: string, value: string | undefined) {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    // Page 4 of one tab is rarely page 4 of another, and the empty table that
    // results reads as "no products" rather than "no page".
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  /**
   * Opening and closing the panel replaces the history entry instead of pushing
   * one. Pushing would turn the browser's back button into "reopen the panel I
   * just closed".
   */
  function setPanel(value: string | undefined) {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete('product');
    else next.set('product', value);
    setParams(next, { replace: true });
  }

  function onRequestAction(row: AdminProductSummary, kind: ProductRowAction) {
    setRefusal(null);
    setPendingAction({ row, kind });
  }

  /** Both outcomes of a move, shared by the three of them. */
  function settle(name: string, successMessage: string) {
    return {
      onSuccess: () => {
        setPendingAction(null);
        showToast({ type: 'success', message: successMessage });
      },
      onError: (error: ApiError) => {
        setPendingAction(null);
        // `ApiError.message` is the problem document's `detail`.
        setRefusal({ name, detail: error.message });
        // Announced by `role="alert"`, and scrolled to as well: on a phone
        // the band can be above the fold the reviewer is looking at.
        requestAnimationFrame(() => {
          refusalRef.current?.scrollIntoView({ block: 'center' });
          refusalRef.current?.focus();
        });
      },
    };
  }

  /** `publish` and `unpublish` take no body: the dialog only confirms. */
  function onConfirm() {
    if (pendingAction === null) return;
    const { row, kind } = pendingAction;
    const { id, name } = row;
    if (kind === 'publish') {
      publish.mutate({ id }, settle(name, t('toast.published')));
    } else {
      unpublish.mutate({ id }, settle(name, t('toast.unpublished')));
    }
  }

  /**
   * `reject` sends what the dialog collected to `POST …/rejection`: the
   * product goes back to `DRAFT` and the cooperative reads the reasons on its
   * own product page (Q37).
   */
  function onConfirmReject(body: RejectProductBody) {
    if (pendingAction === null) return;
    const { id, name } = pendingAction.row;
    reject.mutate({ id, body }, settle(name, t('toast.rejected')));
  }

  const linkTo = (patch: Record<string, string | undefined>): string => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    return `?${next.toString()}`;
  };

  const isActionPending = publish.isPending || unpublish.isPending || reject.isPending;

  const columns = buildAdminProductColumns({
    t,
    language: i18n.language,
    linkTo,
    onRequestAction,
    pendingId: isActionPending && pendingAction !== null ? pendingAction.row.id : undefined,
    // The queue reads "Ngày đăng" (submission); every other tab "Ngày tạo".
    dateColumn: tab === 'pending' ? 'submitted' : 'created',
  });
  const columnVisibility = useColumnVisibility('admin-products', columns);

  const isFiltered = tab !== 'all' || search !== '';

  const state: DataTableState = products.isError
    ? 'error'
    : products.isPending
      ? 'loading'
      : products.isFetching
        ? 'reloading'
        : rows.length === 0
          ? isFiltered
            ? 'no-results'
            : 'empty'
          : 'ready';

  return (
    <div className="p-4 sm:p-6">
      <Stack gap="loose">
        <PageHeader title={t('title')} subtitle={t('subtitle')} />

        {refusal === null ? null : (
          <div ref={refusalRef} tabIndex={-1}>
            <Alert tone="danger">
              <p className="font-semibold">{t('refusal.title', { name: refusal.name })}</p>
              <p>{refusal.detail}</p>
            </Alert>
          </div>
        )}

        <Tabs
          label={t('tabsLabel')}
          value={tab}
          options={TABS.map((candidate) => ({
            value: candidate,
            label: t(`tabs.${candidate}`),
          }))}
          onValueChange={(value) => {
            setFilter('tab', value);
          }}
        >
          <DataTable
            caption={t('tableCaption')}
            columns={columnVisibility.visibleColumns}
            rows={rows}
            rowKey={(row) => row.id}
            state={state}
            pageSize={PAGE_SIZE}
            sort={sort}
            sortLabel={t('table.sortBy')}
            onSortChange={(next) => {
              setFilter('sort', next === null ? undefined : serializeSort(next));
            }}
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
                      /*
                       * `tab=all`, not an empty URL: an empty URL *is* the
                       * pending queue, so "clear the filter" would leave a
                       * filter in place and the same empty table on screen
                       * (DR-0018, decision 4).
                       */
                      const next = new URLSearchParams();
                      next.set('tab', 'all');
                      setParams(next);
                    }}
                  >
                    {t('noResults.seeAll')}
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
            toolbar={
              <TableToolbar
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
                columnsControl={
                  <ColumnVisibilityMenu
                    label={t('table.columns')}
                    resetLabel={t('table.columnsReset')}
                    hideableColumns={columnVisibility.hideableColumns}
                    hiddenIds={columnVisibility.hiddenIds}
                    toggle={columnVisibility.toggle}
                    reset={columnVisibility.reset}
                  />
                }
              />
            }
            footer={
              products.data === undefined ? null : (
                <Pagination
                  page={products.data.meta.page}
                  totalPages={products.data.meta.totalPages}
                  summary={t('table.pageSummary', { total: products.data.meta.total })}
                  previousLabel={t('table.previous')}
                  nextLabel={t('table.next')}
                  onPageChange={(next) => {
                    setFilter('page', String(next));
                  }}
                />
              )
            }
          />
        </Tabs>
      </Stack>

      {pendingAction?.kind === 'reject' ? (
        <ProductRejectionDialog
          product={pendingAction.row}
          isPending={isActionPending}
          onCancel={() => {
            setPendingAction(null);
          }}
          onConfirm={onConfirmReject}
        />
      ) : null}

      {pendingAction === null || pendingAction.kind === 'reject' ? null : (
        <ConfirmDialog
          title={
            pendingAction.kind === 'publish'
              ? t('confirm.publishTitle')
              : t('confirm.unpublishTitle')
          }
          message={
            pendingAction.kind === 'publish'
              ? t('confirm.publishMessage', { name: pendingAction.row.name })
              : t('confirm.unpublishMessage', { name: pendingAction.row.name })
          }
          confirmLabel={
            pendingAction.kind === 'publish' ? t('actions.publish') : t('actions.unpublish')
          }
          cancelLabel={t('actions.cancel')}
          closeLabel={t('actions.close')}
          tone={pendingAction.kind === 'publish' ? 'default' : 'danger'}
          isPending={isActionPending}
          onCancel={() => {
            setPendingAction(null);
          }}
          onConfirm={onConfirm}
        />
      )}

      {openProductId === undefined ? null : (
        <ProductReviewPanel
          productId={openProductId}
          onClose={() => {
            setPanel(undefined);
          }}
        />
      )}
    </div>
  );
}
