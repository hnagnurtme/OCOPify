import { AlertTriangle, CheckCircle2, MinusCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useCreateShippingAdjustment,
  useShippingAdjustmentAction,
  useShippingAdjustments,
} from '@/features/finance/api/use-finance-ops';
import { messageOf } from '@/features/finance/components/error-message';
import { NoteDialog } from '@/features/finance/components/note-dialog';
import { formatAmount, formatCount, formatDateTime } from '@/features/finance/format';
import type { FilterParams } from '@/features/finance/hooks/use-filter-params';
import {
  SHIPPING_ADJUSTMENT_STATUSES,
  type ParcelMeasure,
  type ShippingAdjustment,
  type ShippingAdjustmentStatus,
} from '@/features/finance/model';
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
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  NumberField,
  Select,
  TextCell,
  useToast,
  type BadgeTone,
} from '@/shared/ui';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const STATUS_TONE: Record<ShippingAdjustmentStatus, BadgeTone> = {
  PENDING: 'warning',
  DEDUCTED: 'success',
  DISPUTED: 'info',
  WAIVED: 'neutral',
};

function toStatus(value: string | null): ShippingAdjustmentStatus | undefined {
  return SHIPPING_ADJUSTMENT_STATUSES.find((status) => status === value);
}

function measureText(language: string, measure: ParcelMeasure): string {
  const weight = `${formatCount(language, measure.weightGrams)} g`;
  if (measure.lengthMm === null || measure.widthMm === null || measure.heightMm === null) {
    return weight;
  }
  const cm = (mm: number) => formatCount(language, Math.round(mm / 10));
  return `${weight} · ${cm(measure.lengthMm)}×${cm(measure.widthMm)}×${cm(measure.heightMm)} cm`;
}

/** Digits only, at most nine of them; anything else is not a quantity. */
export function toWholeNumber(text: string): number | null {
  const trimmed = text.trim().replace(/[.\s]/g, '');
  return /^\d{1,9}$/.test(trimmed) ? Number(trimmed) : null;
}

type PendingAction = { row: ShippingAdjustment; action: 'deduct' | 'dispute' | 'waive' } | null;

/**
 * "Đối soát chênh lệch vận chuyển" (Figma `504:51006`, step 4d), shown under
 * "Đối soát & Chi trả" (plan/10 §5.1): declared versus billed weight and fee
 * per parcel, then "Khấu trừ" (a `SHIPPING_DEBT_WEIGHT` debit on the shop),
 * "Khiếu nại" with the carrier, or "Miễn trừ".
 */
export function ShippingAdjustmentsPanel({ filters }: { filters: FilterParams }) {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const { params, setParams, setFilter, page, pageSize } = filters;
  const status = toStatus(params.get('status'));
  const search = params.get('q') ?? '';
  const isFiltered = status !== undefined || search !== '';
  const adjustments = useShippingAdjustments({
    page,
    limit: pageSize,
    ...(status === undefined ? {} : { status }),
    ...(search === '' ? {} : { q: search }),
  });
  const act = useShippingAdjustmentAction();
  const [pending, setPending] = useState<PendingAction>(null);
  const [isCreating, setIsCreating] = useState(false);
  const rows = adjustments.data?.items ?? [];
  const amount = (value: number) => formatAmount(i18n.language, value);

  const open = (row: ShippingAdjustment, action: 'deduct' | 'dispute' | 'waive') => {
    act.reset();
    setPending({ row, action });
  };

  const done = (action: 'deduct' | 'dispute' | 'waive') => {
    showToast({ type: 'success', message: t(`shipping.actions.${action}Done`) });
    setPending(null);
  };

  const clearFilters = () => {
    const next = new URLSearchParams();
    next.set('tab', 'shipping');
    setParams(next);
  };

  const columns: readonly OpsTableColumn<ShippingAdjustment>[] = [
    {
      id: 'tracking',
      header: t('shipping.columns.tracking'),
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
      header: t('shipping.columns.vendor'),
      width: 'fill',
      cell: (row) => <TextCell value={row.vendor.name} secondary={row.carrierCode} />,
    },
    {
      id: 'declared',
      header: t('shipping.columns.declared'),
      priority: 2,
      cell: (row) => (
        <TextCell
          value={measureText(i18n.language, row.declared)}
          secondary={amount(row.declared.feeMinor)}
        />
      ),
    },
    {
      id: 'actual',
      header: t('shipping.columns.actual'),
      cell: (row) => (
        <TextCell
          value={measureText(i18n.language, row.actual)}
          secondary={amount(row.actual.feeMinor)}
        />
      ),
    },
    {
      id: 'difference',
      header: t('shipping.columns.difference'),
      kind: 'number',
      cell: (row) => (
        <span
          className={row.adjustmentMinor > 0 ? 'text-destructive tabular-nums' : 'tabular-nums'}
        >
          {row.adjustmentMinor > 0 ? '+' : ''}
          {amount(row.adjustmentMinor)}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('shipping.columns.status'),
      kind: 'status',
      cell: (row) => (
        <div className="flex flex-col items-start gap-1">
          <OpsStatusBadge
            tone={STATUS_TONE[row.status]}
            label={t(`shipping.status.${row.status}`)}
          />
          {row.resolvedAt === null ? null : (
            <span className="text-muted-foreground text-caption">
              {formatDateTime(i18n.language, row.resolvedAt)}
            </span>
          )}
        </div>
      ),
    },
    {
      id: 'actions',
      header: t('shipping.columns.actions'),
      kind: 'actions',
      width: 'xs',
      sticky: 'right',
      hideable: false,
      cell: (row) => {
        const isActionable = row.status === 'PENDING' || row.status === 'DISPUTED';
        return (
          <RowActions
            maxInline={3}
            actions={[
              {
                key: 'deduct',
                label: t('shipping.actions.deduct'),
                icon: MinusCircle,
                tone: 'danger',
                hidden: !isActionable || row.adjustmentMinor <= 0,
                onClick: () => {
                  open(row, 'deduct');
                },
              },
              {
                key: 'dispute',
                label: t('shipping.actions.dispute'),
                icon: AlertTriangle,
                hidden: row.status !== 'PENDING',
                onClick: () => {
                  open(row, 'dispute');
                },
              },
              {
                key: 'waive',
                label: t('shipping.actions.waive'),
                icon: CheckCircle2,
                hidden: !isActionable,
                onClick: () => {
                  open(row, 'waive');
                },
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <>
      <OpsDataTable
        tableId="finance-shipping-adj"
        caption={t('shipping.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        {...resolveTableState({
          query: adjustments,
          hasData: adjustments.data !== undefined,
          rowCount: rows.length,
          hasFilters: isFiltered,
        })}
        pageSize={pageSize}
        onRetry={() => {
          void adjustments.refetch();
        }}
        emptyState={
          <EmptyState
            isInline
            title={t('shipping.empty.title')}
            description={t('shipping.empty.description')}
          />
        }
        noResultsState={
          <EmptyState
            isInline
            title={t('table.noResults')}
            action={
              <Button variant="outline" onClick={clearFilters}>
                {t('table.clearFilters')}
              </Button>
            }
          />
        }
        errorState={
          <ErrorState
            isInline
            title={t('shipping.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void adjustments.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            searchValue={search}
            searchLabel={t('shipping.search.label')}
            searchPlaceholder={t('shipping.search.placeholder')}
            clearSearchLabel={t('table.clearSearch')}
            onSearchChange={(value) => {
              setFilter('q', value);
            }}
            filters={
              <Select
                size="sm"
                aria-label={t('shipping.filter.label')}
                className="sm:w-48"
                value={status ?? ''}
                options={[
                  { value: '', label: t('shipping.filter.all') },
                  ...SHIPPING_ADJUSTMENT_STATUSES.map((value) => ({
                    value,
                    label: t(`shipping.status.${value}`),
                  })),
                ]}
                onChange={(event) => {
                  setFilter('status', event.target.value);
                }}
              />
            }
            actions={
              <Button
                size="sm"
                onClick={() => {
                  setIsCreating(true);
                }}
              >
                {t('shipping.create.open')}
              </Button>
            }
            columnsControl={columnsControl}
            onReload={() => {
              void adjustments.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={adjustments.isFetching}
          />
        )}
        footer={
          adjustments.data === undefined ? null : (
            <OpsPagination
              page={adjustments.data.meta.page}
              totalPages={adjustments.data.meta.totalPages}
              total={adjustments.data.meta.total}
              pageSize={pageSize}
              summary={t('table.pageSummary', { total: adjustments.data.meta.total })}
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

      {pending?.action === 'deduct' ? (
        <ConfirmDialog
          title={t('shipping.actions.deductTitle')}
          message={t('shipping.actions.deductMessage', {
            amount: amount(pending.row.adjustmentMinor),
            vendor: pending.row.vendor.name,
          })}
          confirmLabel={t('shipping.actions.deduct')}
          cancelLabel={t('common.cancel')}
          closeLabel={t('common.close')}
          isPending={act.isPending}
          onCancel={() => {
            setPending(null);
          }}
          onConfirm={() => {
            act.mutate(
              { id: pending.row.id, action: 'deduct' },
              {
                onSuccess: () => {
                  done('deduct');
                },
                onError: () => {
                  setPending(null);
                },
              },
            );
          }}
        />
      ) : null}

      {pending !== null && pending.action !== 'deduct' ? (
        <NoteDialog
          title={t(`shipping.actions.${pending.action}Title`, { code: pending.row.trackingCode })}
          description={
            act.isError ? (
              <span className="text-destructive">
                {messageOf(act.error, t('shipping.actions.failed'))}
              </span>
            ) : undefined
          }
          label={t('shipping.actions.noteLabel')}
          confirmLabel={t(`shipping.actions.${pending.action}`)}
          isPending={act.isPending}
          onClose={() => {
            setPending(null);
          }}
          onConfirm={(note) => {
            const action = pending.action;
            act.mutate(
              { id: pending.row.id, action, note },
              {
                onSuccess: () => {
                  done(action);
                },
              },
            );
          }}
        />
      ) : null}

      {act.isError && pending === null ? (
        <Alert tone="danger">{messageOf(act.error, t('shipping.actions.failed'))}</Alert>
      ) : null}

      {isCreating ? (
        <CreateAdjustmentDialog
          onClose={() => {
            setIsCreating(false);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * "Ghi nhận chênh lệch": the carrier's measured weight and billed fee for one
 * parcel. Declared values are read from the shipment by the server; parcels are
 * currently referenced by shipment UUID until a tracking-code lookup endpoint
 * is exposed.
 */
function CreateAdjustmentDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('finance');
  const { showToast } = useToast();
  const create = useCreateShippingAdjustment();
  const [shipmentId, setShipmentId] = useState('');
  const [weightText, setWeightText] = useState('');
  const [feeText, setFeeText] = useState('');
  const weight = toWholeNumber(weightText);
  const fee = toWholeNumber(feeText);
  const isInvalid = !UUID.test(shipmentId.trim()) || weight === null || fee === null;

  return (
    <Dialog
      title={t('shipping.create.title')}
      closeLabel={t('common.close')}
      closeOnOverlayClick={false}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            disabled={isInvalid}
            isLoading={create.isPending}
            onClick={() => {
              if (weight === null || fee === null) return;
              create.mutate(
                { shipmentId: shipmentId.trim(), actualWeightGrams: weight, actualFeeMinor: fee },
                {
                  onSuccess: () => {
                    showToast({ type: 'success', message: t('shipping.create.done') });
                    onClose();
                  },
                },
              );
            }}
          >
            {t('shipping.create.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Input
          label={t('shipping.create.shipment')}
          hint={t('shipping.create.shipmentHint')}
          value={shipmentId}
          isRequired
          onChange={(event) => {
            setShipmentId(event.target.value);
          }}
        />
        <NumberField
          label={t('shipping.create.weight')}
          unit="g"
          inputMode="numeric"
          value={weightText}
          isRequired
          onChange={(event) => {
            setWeightText(event.target.value);
          }}
        />
        <NumberField
          label={t('shipping.create.fee')}
          unit="₫"
          inputMode="numeric"
          value={feeText}
          isRequired
          onChange={(event) => {
            setFeeText(event.target.value);
          }}
        />
        {create.isError ? (
          <Alert tone="danger">{messageOf(create.error, t('shipping.create.failed'))}</Alert>
        ) : null}
      </div>
    </Dialog>
  );
}
