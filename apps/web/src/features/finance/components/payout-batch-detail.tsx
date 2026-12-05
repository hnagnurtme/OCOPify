import { ArrowLeft, CheckCircle2, FileText, PauseCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import {
  useCancelPayoutBatch,
  useExportPayout,
  useLockPayoutBatch,
  usePayoutApproval,
  usePayoutBatch,
} from '@/features/finance/api/use-payouts';
import { messageOf } from '@/features/finance/components/error-message';
import { NoteDialog } from '@/features/finance/components/note-dialog';
import { BATCH_TONE } from '@/features/finance/components/payout-batches-panel';
import {
  PayoutApprovalDialog,
  PayoutStatementDialog,
  formatPeriodDay,
} from '@/features/finance/components/payout-dialogs';
import { saveFinanceFile } from '@/features/finance/download';
import { formatAmount, formatCount, formatDateTime, formatMoney } from '@/features/finance/format';
import type { PayoutItem, PayoutItemStatus } from '@/features/finance/model';
import {
  OpsDataTable,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  type OpsTableColumn,
} from '@/shared/components';
import {
  Alert,
  Button,
  Card,
  CheckboxField,
  ConfirmDialog,
  ErrorState,
  IconText,
  Skeleton,
  StatTile,
  TEXT_LINK,
  TextCell,
  useToast,
  type BadgeTone,
} from '@/shared/ui';

const ITEM_TONE: Record<PayoutItemStatus, BadgeTone> = {
  PENDING: 'warning',
  APPROVED: 'info',
  PAID: 'success',
  FAILED: 'danger',
  ON_HOLD: 'neutral',
};

function isOpen(item: PayoutItem): boolean {
  return item.status === 'PENDING' || item.status === 'ON_HOLD';
}

/**
 * "Chi tiết kỳ Payout và sao kê" (Figma `504:51690`) with the approval
 * dialogs of `287:14345`/`287:14346`. Lines can be ticked for a bulk approval;
 * each row also approves, holds or opens its statement alone.
 */
export function PayoutBatchDetailView({ batchId, backTo }: { batchId: string; backTo: string }) {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const detail = usePayoutBatch(batchId);
  const lock = useLockPayoutBatch();
  const cancel = useCancelPayoutBatch();
  const hold = usePayoutApproval();
  const exporter = useExportPayout();

  const [selected, setSelected] = useState<string[]>([]);
  const [approving, setApproving] = useState<PayoutItem[] | null>(null);
  const [holding, setHolding] = useState<PayoutItem | null>(null);
  const [statementOf, setStatementOf] = useState<PayoutItem | null>(null);
  const [isLocking, setIsLocking] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const back = (
    <Link to={backTo} className={TEXT_LINK}>
      <IconText icon={<ArrowLeft aria-hidden="true" className="size-4" />}>
        {t('payouts.detail.back')}
      </IconText>
    </Link>
  );

  if (detail.isError) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <ErrorState
          isInline
          title={t('payouts.detail.loadFailed')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                void detail.refetch();
              }}
            >
              {t('common.retry')}
            </Button>
          }
        />
      </div>
    );
  }

  if (detail.data === undefined) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  const { batch, items } = detail.data;
  const isLocked = batch.status === 'PENDING_APPROVAL' || batch.status === 'APPROVED';
  const canCancel = batch.status === 'DRAFT' || batch.status === 'PENDING_APPROVAL';
  const openItems = items.filter(isOpen);
  const selectedItems = openItems.filter((item) => selected.includes(item.id));
  const bulkTargets = selectedItems.length > 0 ? selectedItems : openItems;
  const isAllOpenSelected = openItems.length > 0 && selectedItems.length === openItems.length;
  const amount = (value: number) => formatAmount(i18n.language, value);
  const period = `${formatPeriodDay(i18n.language, batch.periodStart)} – ${formatPeriodDay(
    i18n.language,
    batch.periodEnd,
  )}`;

  const toggle = (id: string) => {
    setSelected((current) =>
      current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id],
    );
  };

  const columns: readonly OpsTableColumn<PayoutItem>[] = [
    {
      id: 'select',
      header: t('payouts.items.columns.select'),
      width: 'xs',
      hideable: false,
      cell: (row) =>
        isLocked && isOpen(row) ? (
          <CheckboxField
            id={`payout-select-${row.id}`}
            label={
              <span className="sr-only">
                {t('payouts.items.selectRow', { vendor: row.vendor.name })}
              </span>
            }
            checked={selected.includes(row.id)}
            onChange={() => {
              toggle(row.id);
            }}
          />
        ) : null,
    },
    {
      id: 'vendor',
      header: t('payouts.items.columns.vendor'),
      width: 'fill',
      hideable: false,
      cell: (row) => (
        <TextCell
          value={row.vendor.name}
          secondary={
            row.beneficiary.isComplete
              ? t('payouts.approval.account', {
                  bank: row.beneficiary.bankName ?? row.beneficiary.bankCode ?? '',
                  account: row.beneficiary.accountNumberMasked ?? '',
                })
              : t('payouts.items.noAccount')
          }
        />
      ),
    },
    {
      id: 'orders',
      header: t('payouts.items.columns.orders'),
      kind: 'number',
      priority: 3,
      cell: (row) => (
        <span className="tabular-nums">{formatCount(i18n.language, row.orderCount)}</span>
      ),
    },
    {
      id: 'gross',
      header: t('payouts.items.columns.gross'),
      kind: 'number',
      priority: 2,
      cell: (row) => <span className="tabular-nums">{amount(row.grossAmountMinor)}</span>,
    },
    {
      id: 'commission',
      header: t('payouts.items.columns.commission'),
      kind: 'number',
      priority: 2,
      cell: (row) => <span className="tabular-nums">{amount(row.commissionAmountMinor)}</span>,
    },
    {
      id: 'net',
      header: t('payouts.items.columns.net'),
      kind: 'number',
      cell: (row) => (
        <span className="text-foreground font-semibold tabular-nums">
          {amount(row.netAmountMinor)}
        </span>
      ),
    },
    {
      id: 'status',
      header: t('payouts.items.columns.status'),
      kind: 'status',
      cell: (row) => (
        <div className="flex flex-col items-start gap-1">
          <OpsStatusBadge
            tone={ITEM_TONE[row.status]}
            label={t(`payouts.items.status.${row.status}`)}
          />
          {row.paymentOrderCode === null ? null : (
            <span className="text-muted-foreground text-caption">{row.paymentOrderCode}</span>
          )}
          {row.status === 'ON_HOLD' && row.note !== null ? (
            <span className="text-muted-foreground text-caption">{row.note}</span>
          ) : null}
        </div>
      ),
    },
    {
      id: 'actions',
      header: t('payouts.items.columns.actions'),
      kind: 'actions',
      width: 'xs',
      sticky: 'right',
      hideable: false,
      cell: (row) => (
        <RowActions
          maxInline={3}
          actions={[
            {
              key: 'approve',
              label: t('payouts.items.approve'),
              icon: CheckCircle2,
              hidden: !(isLocked && isOpen(row)),
              onClick: () => {
                setApproving([row]);
              },
            },
            {
              key: 'hold',
              label: t('payouts.items.hold'),
              icon: PauseCircle,
              hidden: !(isLocked && row.status === 'PENDING'),
              onClick: () => {
                hold.reset();
                setHolding(row);
              },
            },
            {
              key: 'statement',
              label: t('payouts.items.statement'),
              icon: FileText,
              onClick: () => {
                setStatementOf(row);
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      {back}

      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-heading text-foreground">{batch.batchCode}</h2>
              <OpsStatusBadge
                tone={BATCH_TONE[batch.status]}
                label={t(`payouts.status.${batch.status}`)}
              />
            </div>
            <p className="text-muted-foreground text-label">
              {t('payouts.detail.period', { period })}
              {batch.lockedAt === null
                ? ''
                : ` · ${t('payouts.detail.lockedAt', {
                    when: formatDateTime(i18n.language, batch.lockedAt),
                  })}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              isLoading={exporter.isPending}
              onClick={() => {
                exporter.mutate({ batchId: batch.id }, { onSuccess: saveFinanceFile });
              }}
            >
              {t('payouts.detail.export')}
            </Button>
            {canCancel ? (
              <Button
                variant="outline"
                onClick={() => {
                  cancel.reset();
                  setIsCancelling(true);
                }}
              >
                {t('payouts.detail.cancel')}
              </Button>
            ) : null}
            {batch.status === 'DRAFT' ? (
              <Button
                onClick={() => {
                  lock.reset();
                  setIsLocking(true);
                }}
              >
                {t('payouts.detail.lock')}
              </Button>
            ) : null}
            {isLocked && openItems.length > 0 ? (
              <Button
                onClick={() => {
                  setApproving(bulkTargets);
                }}
              >
                {selectedItems.length > 0
                  ? t('payouts.detail.approveSelected', { count: selectedItems.length })
                  : t('payouts.detail.approveAll')}
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile
            label={t('payouts.detail.total')}
            value={formatMoney(i18n.language, batch.totalNetMinor)}
          />
          <StatTile
            label={t('payouts.detail.paid')}
            value={formatMoney(i18n.language, batch.paidNetMinor)}
          />
          <StatTile
            label={t('payouts.detail.partners')}
            value={formatCount(i18n.language, batch.itemCount)}
          />
          <StatTile
            label={t('payouts.detail.open')}
            value={formatCount(i18n.language, batch.pendingItemCount)}
          />
        </div>

        {batch.status === 'DRAFT' ? (
          <Alert tone="info">{t('payouts.detail.draftHint')}</Alert>
        ) : null}
        {batch.status === 'CANCELLED' && batch.note !== null ? (
          <Alert tone="warning">{t('payouts.detail.cancelledNote', { note: batch.note })}</Alert>
        ) : null}
        {exporter.isError ? (
          <Alert tone="danger">{messageOf(exporter.error, t('payouts.exportFailed'))}</Alert>
        ) : null}
        {lock.isError ? (
          <Alert tone="danger">{messageOf(lock.error, t('payouts.detail.lockFailed'))}</Alert>
        ) : null}
      </Card>

      <OpsDataTable
        tableId="finance-payout-items"
        caption={t('payouts.items.caption')}
        columns={columns}
        rows={items}
        rowKey={(row) => row.id}
        state={detail.isFetching ? 'reloading' : items.length === 0 ? 'empty' : 'ready'}
        pageSize={Math.max(items.length, 1)}
        headerCellOverride={
          isLocked && openItems.length > 0
            ? {
                select: (
                  <CheckboxField
                    id="payout-select-all"
                    label={<span className="sr-only">{t('payouts.items.columns.select')}</span>}
                    checked={isAllOpenSelected}
                    onChange={(event) => {
                      setSelected(event.target.checked ? openItems.map((item) => item.id) : []);
                    }}
                  />
                ),
              }
            : undefined
        }
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            columnsControl={columnsControl}
            onReload={() => {
              void detail.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={detail.isFetching}
          />
        )}
      />

      {approving === null ? null : (
        <PayoutApprovalDialog
          batch={batch}
          items={approving}
          onClose={() => {
            setApproving(null);
            setSelected([]);
          }}
        />
      )}

      {holding === null ? null : (
        <NoteDialog
          title={t('payouts.holdDialog.title', { vendor: holding.vendor.name })}
          description={
            hold.isError ? (
              <span className="text-destructive">
                {messageOf(hold.error, t('payouts.holdDialog.failed'))}
              </span>
            ) : (
              t('payouts.holdDialog.description')
            )
          }
          label={t('payouts.holdDialog.label')}
          confirmLabel={t('payouts.items.hold')}
          isPending={hold.isPending}
          onClose={() => {
            setHolding(null);
          }}
          onConfirm={(note) => {
            hold.mutate(
              { batchId: batch.id, itemIds: [holding.id], decision: 'HOLD', note },
              {
                onSuccess: () => {
                  showToast({ type: 'success', message: t('payouts.holdDialog.done') });
                  setHolding(null);
                },
              },
            );
          }}
        />
      )}

      {statementOf === null ? null : (
        <PayoutStatementDialog
          batchId={batch.id}
          item={statementOf}
          onClose={() => {
            setStatementOf(null);
          }}
        />
      )}

      {isLocking ? (
        <ConfirmDialog
          title={t('payouts.lockDialog.title')}
          message={t('payouts.lockDialog.message', {
            count: batch.itemCount,
            amount: formatMoney(i18n.language, batch.totalNetMinor),
          })}
          confirmLabel={t('payouts.detail.lock')}
          cancelLabel={t('common.cancel')}
          closeLabel={t('common.close')}
          isPending={lock.isPending}
          onCancel={() => {
            setIsLocking(false);
          }}
          onConfirm={() => {
            lock.mutate(batch.id, {
              onSettled: () => {
                setIsLocking(false);
              },
            });
          }}
        />
      ) : null}

      {isCancelling ? (
        <NoteDialog
          title={t('payouts.cancelDialog.title', { code: batch.batchCode })}
          description={
            cancel.isError ? (
              <span className="text-destructive">
                {messageOf(cancel.error, t('payouts.cancelDialog.failed'))}
              </span>
            ) : (
              t('payouts.cancelDialog.description')
            )
          }
          label={t('payouts.cancelDialog.label')}
          confirmLabel={t('payouts.detail.cancel')}
          tone="destructive"
          isPending={cancel.isPending}
          onClose={() => {
            setIsCancelling(false);
          }}
          onConfirm={(note) => {
            cancel.mutate(
              { id: batch.id, note },
              {
                onSuccess: () => {
                  showToast({ type: 'success', message: t('payouts.cancelDialog.done') });
                  setIsCancelling(false);
                },
              },
            );
          }}
        />
      ) : null}
    </div>
  );
}
