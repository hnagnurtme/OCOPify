import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useRecordRtoDebt, useRtoCharges } from '@/features/finance/api/use-finance-ops';
import { messageOf } from '@/features/finance/components/error-message';
import { formatAmount, formatDateTime } from '@/features/finance/format';
import { tableStateOf } from '@/features/finance/hooks/use-filter-params';
import type { RtoCharge } from '@/features/finance/model';
import {
  Alert,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  Pagination,
  StatusChip,
  TextCell,
  useToast,
  type DataTableColumn,
} from '@/shared/ui';

const PAGE_SIZE = 10;

/**
 * "Hạch toán Đơn Chuyển Hoàn" (Figma `287:14702`), step 4d: returned parcels,
 * the fee each leg cost, and "Ghi nhận công nợ" — a `SHIPPING_DEBT_RETURN`
 * entry on the shop's ledger. A parcel the dispute desk found the carrier at
 * fault for, or charged to the customer, shows no button.
 * TODO(plan10-finance-rto-liability) in the API decides who bears it.
 */
export function RtoChargesCard() {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const charges = useRtoCharges({ page, limit: PAGE_SIZE });
  const record = useRecordRtoDebt();
  const [target, setTarget] = useState<RtoCharge | null>(null);
  const rows = charges.data?.items ?? [];
  const amount = (value: number) => formatAmount(i18n.language, value);

  const columns: readonly DataTableColumn<RtoCharge>[] = [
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
        <StatusChip
          tone={row.isVendorLiable ? 'warning' : 'neutral'}
          label={t(`refunds.rto.assessment.${row.assessmentStatus ?? 'NONE'}`)}
        />
      ),
    },
    {
      id: 'debt',
      header: t('refunds.rto.columns.debt'),
      kind: 'actions',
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
          <Button
            size="xs"
            onClick={() => {
              record.reset();
              setTarget(row);
            }}
          >
            {t('refunds.rto.record')}
          </Button>
        );
      },
    },
  ];

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading text-foreground">{t('refunds.rto.title')}</h2>
        <p className="text-muted-foreground text-label">{t('refunds.rto.subtitle')}</p>
      </div>
      <DataTable
        caption={t('refunds.rto.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.shipmentId}
        state={tableStateOf(charges, rows.length, false)}
        pageSize={PAGE_SIZE}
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
        footer={
          charges.data === undefined || charges.data.meta.totalPages <= 1 ? null : (
            <Pagination
              page={charges.data.meta.page}
              totalPages={charges.data.meta.totalPages}
              summary={t('table.pageSummary', { total: charges.data.meta.total })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={setPage}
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
    </Card>
  );
}
