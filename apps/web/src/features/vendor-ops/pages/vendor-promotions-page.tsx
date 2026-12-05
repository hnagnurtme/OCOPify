import { TicketPlus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { ShopStatusChip } from '@/entities/vendor';
import {
  useDeleteVoucher,
  useSetVoucherActivation,
  useVendorVouchers,
} from '@/features/vendor-ops/api/use-vouchers';
import { VoucherFormPanel } from '@/features/vendor-ops/components/voucher-form-panel';
import { VoucherRulesNote } from '@/features/vendor-ops/components/voucher-rules-note';
import { buildVoucherColumns } from '@/features/vendor-ops/components/voucher-table-columns';
import { VOUCHER_STATUSES, type VendorVoucherQuery } from '@/features/vendor-ops/types';
import {
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  resolveTableState,
} from '@/shared/components';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  Tabs,
  useToast,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

/** `all` first, then the four statuses a shop actually filters by. */
const TABS = ['all', 'RUNNING', 'SCHEDULED', 'PAUSED', 'EXPIRED'] as const;
type TabValue = (typeof TABS)[number];

function isVoucherStatus(value: string): value is (typeof VOUCHER_STATUSES)[number] {
  return VOUCHER_STATUSES.some((candidate) => candidate === value);
}

/**
 * "Thiết lập ưu đãi".
 *
 * Every piece of view state is on the URL — the tab, the page, the open panel
 * — for the reason `plan/02-vendor-catalog.md` §3 gives: a reload in the
 * middle of editing must not jump back to the first tab, and a chairperson has
 * to be able to send "the ones running now" to a colleague as a link.
 *
 * The status badge is not computed here. It arrives derived from the server so
 * that web and a future mobile client cannot disagree about when a voucher
 * stops being `Đang chạy` (plan/06 §4.1).
 */
export function VendorPromotionsPage() {
  const { t, i18n } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const hasActiveVendor = useAuthStore(selectHasActiveVendor);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const tab: TabValue = TABS.find((candidate) => candidate === params.get('tab')) ?? 'all';
  const page = Math.max(1, Number(params.get('page') ?? '1'));
  const rawPageSize = Number(params.get('pageSize') ?? String(DEFAULT_PAGE_SIZE));
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0 ? rawPageSize : DEFAULT_PAGE_SIZE;
  const openVoucherId = params.get('voucher') ?? undefined;

  const query: VendorVoucherQuery = {
    page,
    limit: pageSize,
    sortBy: 'createdAt',
    sortOrder: 'desc',
    ...(tab !== 'all' && isVoucherStatus(tab) ? { status: tab } : {}),
  };

  const vouchers = useVendorVouchers(query);
  const setActivation = useSetVoucherActivation();
  const deleteVoucher = useDeleteVoucher();

  const rows = vouchers.data?.items ?? [];
  const editing = rows.find((row) => row.id === openVoucherId);
  const isCreating = openVoucherId === 'new';

  function setParam(key: string, value: string | undefined): void {
    const next = new URLSearchParams(params);
    const isDefaultPageSize = key === 'pageSize' && value === String(DEFAULT_PAGE_SIZE);
    if (value === undefined || isDefaultPageSize) next.delete(key);
    else next.set(key, value);
    // Page 4 of one filter is rarely page 4 of another, and the empty table
    // that results reads as "no vouchers" rather than "no page".
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  /** Opening a panel replaces the history entry; pushing would turn the back
      button into "reopen the panel I just closed". */
  function setPanel(value: string | undefined): void {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete('voucher');
    else next.set('voucher', value);
    setParams(next, { replace: true });
  }

  function onToggleActivation(id: string, isActive: boolean): void {
    setActivation.mutate(
      { id, isActive },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: isActive ? t('promotions.toast.activated') : t('promotions.toast.paused'),
          });
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  function onConfirmDelete(): void {
    if (pendingDeleteId === null) return;

    deleteVoucher.mutate(pendingDeleteId, {
      onSuccess: () => {
        showToast({ type: 'success', message: t('promotions.toast.deleted') });
        setPendingDeleteId(null);
      },
      onError: (error) => {
        showToast({ type: 'error', message: error.message });
        setPendingDeleteId(null);
      },
    });
  }

  const columns = buildVoucherColumns({
    t,
    language: i18n.language,
    onEdit: (id) => {
      setPanel(id);
    },
    onToggleActivation,
    onDelete: (id) => {
      setPendingDeleteId(id);
    },
  });

  const meta = vouchers.data?.meta;

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('promotions.title')}
          subtitle={t('promotions.subtitle')}
          titleAdornment={<ShopStatusChip isActive={hasActiveVendor} />}
          actions={
            <Button
              onClick={() => {
                setPanel('new');
              }}
            >
              <TicketPlus className="size-4" aria-hidden="true" />
              {t('promotions.actions.create')}
            </Button>
          }
        />
      }
    >
      <VoucherRulesNote />

      <Tabs
        label={t('promotions.tabsLabel')}
        value={tab}
        options={TABS.map((candidate) => ({
          value: candidate,
          label: t(`promotions.tabs.${candidate}`),
        }))}
        onValueChange={(value) => {
          setParam('tab', value === 'all' ? undefined : value);
        }}
      >
        <OpsDataTable
          tableId="vendor-vouchers"
          caption={t('promotions.tableCaption')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          highlightedRowId={openVoucherId === 'new' ? undefined : openVoucherId}
          {...resolveTableState({
            query: vouchers,
            hasData: vouchers.data !== undefined,
            rowCount: rows.length,
            hasFilters: tab !== 'all',
          })}
          pageSize={pageSize}
          onRetry={() => {
            void vouchers.refetch();
          }}
          toolbar={(columnsControl) => (
            <OpsTableToolbar
              columnsControl={columnsControl}
              onReload={() => {
                void vouchers.refetch();
              }}
              reloadLabel={t('table.reload', { ns: 'common' })}
              isReloading={vouchers.isFetching}
            />
          )}
          emptyState={
            <EmptyState
              isInline
              title={t('promotions.empty.title')}
              description={t('promotions.empty.description')}
            />
          }
          noResultsState={
            <EmptyState
              isInline
              title={t('promotions.empty.noResults')}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setParam('tab', undefined);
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
                    void vouchers.refetch();
                  }}
                >
                  {t('common.retry')}
                </Button>
              }
            />
          }
          footer={
            meta === undefined || meta.totalPages <= 1 ? null : (
              <OpsPagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                pageSize={pageSize}
                summary={t('common.pageSummary', { total: meta.total })}
                previousLabel={t('common.previous')}
                nextLabel={t('common.next')}
                onPageChange={(next) => {
                  setParam('page', String(next));
                }}
                onPageSizeChange={(size) => {
                  setParam('pageSize', String(size));
                }}
              />
            )
          }
        />
      </Tabs>

      {isCreating || editing !== undefined ? (
        <VoucherFormPanel
          voucher={editing}
          onClose={() => {
            setPanel(undefined);
          }}
          onSaved={(message) => {
            showToast({ type: 'success', message });
            setPanel(undefined);
          }}
        />
      ) : null}

      {pendingDeleteId === null ? null : (
        <ConfirmDialog
          title={t('promotions.confirmDelete.title')}
          message={t('promotions.confirmDelete.description')}
          confirmLabel={t('promotions.confirmDelete.confirm')}
          cancelLabel={t('promotions.confirmDelete.cancel')}
          closeLabel={t('common.close')}
          tone="danger"
          isPending={deleteVoucher.isPending}
          onConfirm={onConfirmDelete}
          onCancel={() => {
            setPendingDeleteId(null);
          }}
        />
      )}
    </PageShell>
  );
}
