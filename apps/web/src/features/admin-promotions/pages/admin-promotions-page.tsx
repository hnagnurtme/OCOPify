import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import {
  useDeletePlatformVoucher,
  useSetPlatformVoucherActivation,
} from '@/features/admin-promotions/api/use-platform-voucher-mutations';
import {
  usePlatformVoucherStats,
  usePlatformVouchers,
} from '@/features/admin-promotions/api/use-platform-vouchers';
import { PeriodSelect } from '@/features/admin-promotions/components/period-select';
import {
  VoucherDialogs,
  type VoucherDialog,
} from '@/features/admin-promotions/components/voucher-dialogs';
import { VoucherStats } from '@/features/admin-promotions/components/voucher-stats';
import { VoucherTable } from '@/features/admin-promotions/components/voucher-table';
import { currentVnMonth, isMonth, previousMonth } from '@/features/admin-promotions/period';
import {
  isPlatformVoucherState,
  type PlatformVoucher,
  type PlatformVoucherQuery,
} from '@/features/admin-promotions/types';
import { parseTablePageSize } from '@/shared/hooks';
import { Button, PageHeader, PageShell, useToast } from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

/**
 * "Quản lý ưu đãi" — `/admin/promotions` (plan/09 §3.4, DR-0042 §4).
 *
 * The month, the state filter and the page are on the URL (rule 04 §C3): a
 * reload keeps them and a link to "paused vouchers, October" can be sent. Which
 * dialog is open is component state; a dialog is not a place to link to.
 */
export function AdminPromotionsPage() {
  const { t } = useTranslation('adminPromotions');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [dialog, setDialog] = useState<VoucherDialog | null>(null);

  const currentMonth = currentVnMonth();
  const monthParam = params.get('month');
  const month = isMonth(monthParam) ? monthParam : currentMonth;
  const stateParam = params.get('state') ?? '';
  const state = isPlatformVoucherState(stateParam) ? stateParam : undefined;
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const pageSize = parseTablePageSize(params.get('limit'), DEFAULT_PAGE_SIZE);

  const query: PlatformVoucherQuery = { page, limit: pageSize, state };
  const vouchers = usePlatformVouchers(query);
  const stats = usePlatformVoucherStats(month);
  const previousStats = usePlatformVoucherStats(previousMonth(month));
  const setActivation = useSetPlatformVoucherActivation();
  const deleteVoucher = useDeletePlatformVoucher();

  function setParam(key: string, value: string | undefined): void {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  function onSaved(message: string): void {
    showToast({ type: 'success', message });
    setDialog(null);
  }

  function changeActivation(voucher: PlatformVoucher, isActive: boolean): void {
    setActivation.mutate(
      { id: voucher.id, isActive },
      {
        onSuccess: () => {
          onSaved(
            isActive
              ? t('toast.resumed', { code: voucher.code })
              : t('toast.paused', { code: voucher.code }),
          );
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
          setDialog(null);
        },
      },
    );
  }

  function confirmDelete(voucher: PlatformVoucher): void {
    deleteVoucher.mutate(voucher.id, {
      onSuccess: () => {
        onSaved(t('toast.deleted', { code: voucher.code }));
      },
      onError: (error) => {
        showToast({ type: 'error', message: error.message });
        setDialog(null);
      },
    });
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          subtitle={t('subtitle')}
          actions={
            <>
              <PeriodSelect
                value={month}
                currentMonth={currentMonth}
                onChange={(next) => {
                  setParam('month', next === currentMonth ? undefined : next);
                }}
              />
              <Button
                onClick={() => {
                  setDialog({ kind: 'create' });
                }}
              >
                <Plus className="size-4" aria-hidden="true" />
                {t('actions.create')}
              </Button>
            </>
          }
        />
      }
    >
      <VoucherStats
        month={month}
        isCurrentMonth={month === currentMonth}
        stats={stats.data}
        previous={previousStats.data}
        isLoading={stats.isPending}
        isError={stats.isError}
        onRetry={() => {
          void stats.refetch();
        }}
        onEditBudget={() => {
          setDialog({
            kind: 'budget',
            month,
            allocatedMinor: stats.data?.budget.allocatedMinor ?? null,
          });
        }}
      />

      <VoucherTable
        query={vouchers}
        state={state}
        pageSize={pageSize}
        runningCount={stats.data?.runningCount}
        resumingId={setActivation.isPending ? setActivation.variables.id : null}
        onStateChange={(next) => {
          setParam('state', next);
        }}
        onPageChange={(next) => {
          setParam('page', String(next));
        }}
        onPageSizeChange={(nextSize) => {
          setParam('limit', nextSize === DEFAULT_PAGE_SIZE ? undefined : String(nextSize));
        }}
        onEdit={(voucher) => {
          setDialog({ kind: 'edit', voucher });
        }}
        onPause={(voucher) => {
          setDialog({ kind: 'pause', voucher });
        }}
        onResume={(voucher) => {
          changeActivation(voucher, true);
        }}
        onExtend={(voucher) => {
          setDialog({ kind: 'extend', voucher });
        }}
        onDelete={(voucher) => {
          setDialog({ kind: 'delete', voucher });
        }}
      />

      <VoucherDialogs
        dialog={dialog}
        isPausing={setActivation.isPending}
        isDeleting={deleteVoucher.isPending}
        onClose={() => {
          setDialog(null);
        }}
        onSaved={onSaved}
        onConfirmPause={(voucher) => {
          changeActivation(voucher, false);
        }}
        onConfirmDelete={confirmDelete}
      />
    </PageShell>
  );
}
