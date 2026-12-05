import { Receipt } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import { useRecordRtoDebt, useRtoCharges } from '@/features/finance/api/use-finance-ops';
import { messageOf } from '@/features/finance/components/error-message';
import { formatAmount, formatDateTime } from '@/features/finance/format';
import type { RtoCharge } from '@/features/finance/model';
import {
  OpsDataTable,
  OpsPagination,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import {
  Alert,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  TextCell,
  useToast,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 10;

/**
 * "Hạch toán Đơn Chuyển Hoàn" (Figma `287:14702`), step 4d: returned parcels,
 * the fee each leg cost, and "Ghi nhận công nợ" — a `SHIPPING_DEBT_RETURN`
 * entry on the shop's ledger. A parcel the dispute desk found the carrier at
 * fault for, or charged to the customer, shows no button; the API assessment
 * decides who bears liability.
 */
export function RtoChargesCard() {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('rtoPage') ?? '1') || 1);
  const rawPageSize = Number(params.get('rtoPageSize') ?? String(DEFAULT_PAGE_SIZE));
  const pageSize =
    Number.isInteger(rawPageSize) && rawPageSize > 0 ? rawPageSize : DEFAULT_PAGE_SIZE;

  const setRtoParam = (key: 'rtoPage' | 'rtoPageSize', value: string | undefined) => {
    const next = new URLSearchParams(params);
    const isDefault =
      (key === 'rtoPage' && value === '1') ||
      (key === 'rtoPageSize' && value === String(DEFAULT_PAGE_SIZE));
    if (value === undefined || value === '' || isDefault) next.delete(key);
    else next.set(key, value);
    if (key === 'rtoPageSize') next.delete('rtoPage');
    setParams(next);
  };

  const charges = useRtoCharges({ page, limit: pageSize });
  const record = useRecordRtoDebt();
  const [target, setTarget] = useState<RtoCharge | null>(null);
  const rows = charges.data?.items ?? [];
  const amount = (value: number) => formatAmount(i18n.language, value);

  const columns: readonly OpsTableColumn<RtoCharge>[] = [
    {
      id: 'tracking',
      header: t('refunds.rto.columns.tracking'),
      kind: 'code',
      hideable: false,
      cell: (row) => (
        <TextCell
          value={row.trackingCode}
          secondary={t('refunds.orderCode', { code: row.subOrderCode })}
        />
      ),
    },
    {
      id: 'vendor',
      header: t('refunds.rto.columns.vendor'),
      width: 'fill',
      cell: (row) => <TextCell value={row.vendor.name} secondary={row.carrierCode} />,
    },
    {
      id: 'outbound',
      header: t('refunds.rto.columns.outbound'),
      kind: 'number',
      priority: 2,
      cell: (row) => <span className="tabular-nums">{amount(row.outboundFeeMinor)}</span>,
    },
    {
      id: 'charge',
      header: t('refunds.rto.columns.charge'),
      kind: 'number',
      cell: (row) => <span className="tabular-nums">{amount(row.chargeMinor)}</span>,
    },
    {
      id: 'assessment',
      header: t('refunds.rto.columns.assessment'),
      kind: 'status',
      priority: 2,
      cell: (row) => (
        <OpsStatusBadge
          tone={row.isVendorLiable ? 'warning' : 'neutral'}
          label={t(`refunds.rto.assessment.${row.assessmentStatus ?? 'NONE'}`)}
        />
      ),
    },
    {
      id: 'debt',
      header: t('refunds.rto.columns.debt'),
      kind: 'actions',
      width: 'md',
      sticky: 'right',
      hideable: false,
      cell: (row) => {
        if (row.debtRecordedAt !== null) {
          return (
            <TextCell
              value={t('refunds.rto.recorded')}
              secondary={formatDateTime(i18n.language, row.debtRecordedAt)}
            />
          );
        }
        if (!row.isVendorLiable) return <TextCell value={t('refunds.rto.notLiable')} />;
        return (
          <RowActions
            actions={[
              {
                key: 'record-debt',
                label: t('refunds.rto.record'),
                icon: Receipt,
                showLabelInline: true,
                onClick: () => {
                  record.reset();
                  setTarget(row);
                },
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <OpsDataTable
        tableId="finance-rto-charges"
        caption={t('refunds.rto.caption')}
        cardHeader={{
          title: t('refunds.rto.title'),
          subtitle: t('refunds.rto.subtitle'),
        }}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.shipmentId}
        {...resolveTableState({
          query: charges,
          hasData: charges.data !== undefined,
          rowCount: rows.length,
          hasFilters: false,
        })}
        pageSize={pageSize}
        onRetry={() => {
          void charges.refetch();
        }}
        emptyState={
          <EmptyState
            isInline
            title={t('refunds.rto.emptyTitle')}
            description={t('refunds.rto.emptyDescription')}
          />
        }
        errorState={
          <ErrorState
            isInline
            title={t('refunds.rto.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void charges.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            columnsControl={columnsControl}
            onReload={() => {
              void charges.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={charges.isFetching}
          />
        )}
        footer={
          charges.data === undefined || charges.data.meta.totalPages <= 1 ? null : (
            <OpsPagination
              page={charges.data.meta.page}
              totalPages={charges.data.meta.totalPages}
              total={charges.data.meta.total}
              pageSize={pageSize}
              summary={t('table.pageSummary', { total: charges.data.meta.total })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={(next) => {
                setRtoParam('rtoPage', String(next));
              }}
              onPageSizeChange={(size) => {
                setRtoParam('rtoPageSize', String(size));
              }}
            />
          )
        }
      />
      {record.isError ? (
        <Alert tone="danger">{messageOf(record.error, t('refunds.rto.failed'))}</Alert>
      ) : null}

      {target === null ? null : (
        <ConfirmDialog
          title={t('refunds.rto.confirmTitle')}
          message={t('refunds.rto.confirmMessage', {
            amount: amount(target.chargeMinor),
            vendor: target.vendor.name,
            code: target.trackingCode,
          })}
          confirmLabel={t('refunds.rto.record')}
          cancelLabel={t('common.cancel')}
          closeLabel={t('common.close')}
          isPending={record.isPending}
          onCancel={() => {
            setTarget(null);
          }}
          onConfirm={() => {
            record.mutate(target.shipmentId, {
              onSuccess: () => {
                showToast({ type: 'success', message: t('refunds.rto.done') });
                setTarget(null);
              },
              onError: () => {
                setTarget(null);
              },
            });
          }}
        />
      )}
    </div>
  );
}
