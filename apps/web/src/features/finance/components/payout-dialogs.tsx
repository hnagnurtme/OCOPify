import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useCreatePayoutBatch,
  useExportPayout,
  usePayoutApproval,
  usePayoutStatement,
} from '@/features/finance/api/use-payouts';
import { messageOf } from '@/features/finance/components/error-message';
import { saveFinanceFile } from '@/features/finance/download';
import { formatAmount, formatCount, formatMoney } from '@/features/finance/format';
import type { PayoutBatch, PayoutItem, PayoutStatementLine } from '@/features/finance/model';
import {
  Alert,
  Button,
  DataList,
  DataTable,
  DateTimeCell,
  Dialog,
  ErrorState,
  Input,
  Textarea,
  TextCell,
  useToast,
  type DataTableColumn,
} from '@/shared/ui';

/** `YYYY-MM-DD` → `DD/MM/YYYY`, the way the period reads on a Vietnamese page. */
export function formatPeriodDay(language: string, day: string): string {
  const value = new Date(`${day}T00:00:00+07:00`);
  if (Number.isNaN(value.getTime())) return day;
  return value.toLocaleDateString(language, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}

/** The previous calendar month in Vietnam, the usual payout period. */
export function previousMonthPeriod(now: Date): { start: string; end: string } {
  const local = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const firstOfThis = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1);
  const lastOfPrevious = new Date(firstOfThis - 24 * 60 * 60 * 1000);
  const firstOfPrevious = new Date(
    Date.UTC(lastOfPrevious.getUTCFullYear(), lastOfPrevious.getUTCMonth(), 1),
  );
  return {
    start: firstOfPrevious.toISOString().slice(0, 10),
    end: lastOfPrevious.toISOString().slice(0, 10),
  };
}

/** "Lập kỳ chi trả": a period of delivery days; the server draws what is eligible. */
export function CreatePayoutBatchDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (batchId: string) => void;
}) {
  const { t } = useTranslation('finance');
  const create = useCreatePayoutBatch();
  const defaults = previousMonthPeriod(new Date());
  const [start, setStart] = useState(defaults.start);
  const [end, setEnd] = useState(defaults.end);
  const [note, setNote] = useState('');
  const isInvalid = start === '' || end === '' || end < start;

  return (
    <Dialog
      title={t('payouts.create.title')}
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
              create.mutate(
                {
                  periodStart: start,
                  periodEnd: end,
                  ...(note.trim() === '' ? {} : { note: note.trim() }),
                },
                {
                  onSuccess: (detail) => {
                    onCreated(detail.batch.id);
                  },
                },
              );
            }}
          >
            {t('payouts.create.submit')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-muted-foreground text-body">{t('payouts.create.description')}</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            type="date"
            label={t('payouts.create.start')}
            value={start}
            isRequired
            onChange={(event) => {
              setStart(event.target.value);
            }}
          />
          <Input
            type="date"
            label={t('payouts.create.end')}
            value={end}
            isRequired
            {...(end !== '' && end < start ? { error: t('payouts.create.endBeforeStart') } : {})}
            onChange={(event) => {
              setEnd(event.target.value);
            }}
          />
        </div>
        <Textarea
          label={t('payouts.create.note')}
          rows={2}
          maxLength={500}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
        {create.isError ? (
          <Alert tone="danger">{messageOf(create.error, t('payouts.create.failed'))}</Alert>
        ) : null}
      </div>
    </Dialog>
  );
}

/**
 * "Xác nhận Giải ngân" (Figma `287:14346`, one line) and "Xác nhận Giải ngân
 * Hàng loạt" (`287:14345`, many). "Xác nhận & Chuyển tiền" pays: the server
 * releases each sub-order's escrow and books the payout with a payment order
 * code. Figma's "Ngân hàng chỉ định" (the platform's bank) and the emailed
 * payment order are not in the system (DR-0045 Lệch).
 */
export function PayoutApprovalDialog({
  batch,
  items,
  onClose,
}: {
  batch: PayoutBatch;
  items: readonly PayoutItem[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const approve = usePayoutApproval();
  const total = items.reduce((sum, item) => sum + item.netAmountMinor, 0);
  const single = items.length === 1 ? items[0] : undefined;
  const missing = items.filter((item) => !item.beneficiary.isComplete).length;
  const period = `${formatPeriodDay(i18n.language, batch.periodStart)} – ${formatPeriodDay(
    i18n.language,
    batch.periodEnd,
  )}`;

  const entries = [
    {
      id: 'count',
      label: t('payouts.approval.partners'),
      value: t('payouts.approval.partnerCount', {
        count: items.length,
        formatted: formatCount(i18n.language, items.length),
      }),
    },
    {
      id: 'total',
      label: t('payouts.approval.total'),
      value: (
        <span className="text-primary text-heading tabular-nums">
          {formatMoney(i18n.language, total)}
        </span>
      ),
    },
  ];
  if (single !== undefined) {
    entries.push({
      id: 'beneficiary',
      label: t('payouts.approval.beneficiary'),
      value: single.beneficiary.isComplete
        ? t('payouts.approval.account', {
            bank: single.beneficiary.bankName ?? single.beneficiary.bankCode ?? '',
            account: single.beneficiary.accountNumberMasked ?? '',
          })
        : t('payouts.items.noAccount'),
    });
  }

  return (
    <Dialog
      title={t(single === undefined ? 'payouts.approval.bulkTitle' : 'payouts.approval.title')}
      closeLabel={t('common.close')}
      closeOnOverlayClick={false}
      width="sm"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('payouts.approval.cancel')}
          </Button>
          <Button
            disabled={missing > 0 || items.length === 0}
            isLoading={approve.isPending}
            onClick={() => {
              approve.mutate(
                { batchId: batch.id, itemIds: items.map((item) => item.id), decision: 'APPROVE' },
                {
                  onSuccess: () => {
                    showToast({
                      type: 'success',
                      message: t('payouts.approval.done', {
                        count: items.length,
                        amount: formatMoney(i18n.language, total),
                      }),
                    });
                    onClose();
                  },
                },
              );
            }}
          >
            {t('payouts.approval.confirm')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-muted-foreground text-body">
          {t('payouts.approval.description', { period })}
        </p>
        <DataList entries={entries} />
        {missing > 0 ? (
          <Alert tone="danger">{t('payouts.approval.missingAccount', { count: missing })}</Alert>
        ) : (
          <Alert tone="info">{t('payouts.approval.notice')}</Alert>
        )}
        {approve.isError ? (
          <Alert tone="danger">{messageOf(approve.error, t('payouts.approval.failed'))}</Alert>
        ) : null}
      </div>
    </Dialog>
  );
}

/** "Sao kê" of one line by sub-order (Figma `504:51690`), with its Excel export. */
export function PayoutStatementDialog({
  batchId,
  item,
  onClose,
}: {
  batchId: string;
  item: PayoutItem;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('finance');
  const statement = usePayoutStatement(batchId, item.id);
  const exporter = useExportPayout();
  const lines = statement.data?.lines ?? [];
  const amount = (value: number) => formatAmount(i18n.language, value);

  const columns: readonly DataTableColumn<PayoutStatementLine>[] = [
    {
      id: 'code',
      header: t('payouts.statement.columns.code'),
      kind: 'code',
      hideable: false,
      cell: (row) => (
        <TextCell
          value={row.subOrderCode}
          secondary={t('escrow.orderCode', { code: row.orderCode })}
        />
      ),
    },
    {
      id: 'deliveredAt',
      header: t('payouts.statement.columns.deliveredAt'),
      kind: 'datetime',
      priority: 2,
      cell: (row) => (
        <DateTimeCell
          value={
            row.deliveredAt === null
              ? null
              : formatPeriodDay(i18n.language, row.deliveredAt.slice(0, 10))
          }
        />
      ),
    },
    {
      id: 'value',
      header: t('payouts.statement.columns.value'),
      kind: 'number',
      cell: (row) => <span className="tabular-nums">{amount(row.subOrderValueMinor)}</span>,
    },
    {
      id: 'commission',
      header: t('payouts.statement.columns.commission'),
      kind: 'number',
      cell: (row) => (
        <TextCell
          value={amount(row.commissionAmountMinor)}
          secondary={t('payouts.statement.rate', {
            rate: (row.commissionRateBps / 100).toLocaleString(i18n.language),
          })}
        />
      ),
    },
    {
      id: 'net',
      header: t('payouts.statement.columns.net'),
      kind: 'number',
      cell: (row) => (
        <span className="text-foreground font-semibold tabular-nums">
          {amount(row.netAmountMinor)}
        </span>
      ),
    },
  ];

  return (
    <Dialog
      title={t('payouts.statement.title', { vendor: item.vendor.name })}
      closeLabel={t('common.close')}
      width="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('common.close')}
          </Button>
          <Button
            variant="outline"
            isLoading={exporter.isPending}
            onClick={() => {
              exporter.mutate({ batchId, itemId: item.id }, { onSuccess: saveFinanceFile });
            }}
          >
            {t('payouts.statement.export')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <DataList
          entries={[
            {
              id: 'gross',
              label: t('payouts.items.columns.gross'),
              value: amount(item.grossAmountMinor),
            },
            {
              id: 'commission',
              label: t('payouts.items.columns.commission'),
              value: amount(item.commissionAmountMinor),
            },
            {
              id: 'deduction',
              label: t('payouts.items.columns.deduction'),
              value: amount(item.deductionAmountMinor),
            },
            {
              id: 'net',
              label: t('payouts.items.columns.net'),
              value: amount(item.netAmountMinor),
            },
          ]}
        />
        {statement.isError ? (
          <ErrorState isInline title={t('payouts.statement.loadFailed')} />
        ) : (
          <DataTable
            caption={t('payouts.statement.caption')}
            columns={columns}
            rows={lines}
            rowKey={(row) => row.subOrderId}
            state={statement.isPending ? 'loading' : lines.length === 0 ? 'empty' : 'ready'}
            pageSize={10}
          />
        )}
        {exporter.isError ? (
          <Alert tone="danger">{messageOf(exporter.error, t('payouts.exportFailed'))}</Alert>
        ) : null}
      </div>
    </Dialog>
  );
}
