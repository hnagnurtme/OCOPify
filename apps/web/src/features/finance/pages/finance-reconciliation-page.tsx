import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useGenerateReconciliation,
  useReconciliations,
  useSettleReconciliation,
  type Reconciliation,
} from '@/features/finance/api/use-reconciliation';
import { messageOf } from '@/features/finance/components/error-message';
import { formatAmount, formatCount, formatDateTime, formatMoney } from '@/features/finance/format';
import {
  OpsDataTable,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import {
  Alert,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  PageHeader,
  PageShell,
  TextCell,
  useToast,
} from '@/shared/ui';

/** The bound `SettleReconciliationSchema` enforces. */
const MIN_REFERENCE_LENGTH = 3;

/**
 * "Đối soát COD" — `/finance/reconciliation` (DR-0064).
 *
 * The carrier's cash statement: gather delivered COD parcels, then confirm the
 * transfer. Until a statement is settled its orders cannot enter a payout period.
 */
export function FinanceReconciliationPage() {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const reconciliations = useReconciliations();
  const generate = useGenerateReconciliation();
  const [target, setTarget] = useState<Reconciliation | null>(null);
  const rows = reconciliations.data ?? [];
  const amount = (value: number) => formatAmount(i18n.language, value);

  const createButton = (
    <Button
      size="sm"
      isLoading={generate.isPending}
      onClick={() => {
        generate.mutate(undefined, {
          onSuccess: (created) => {
            showToast({
              type: 'success',
              message: t('reconciliation.created', { code: created.reconciliationCode }),
            });
          },
          onError: (error) => {
            showToast({
              type: 'error',
              message: messageOf(error, t('reconciliation.createFailed')),
            });
          },
        });
      }}
    >
      {t('reconciliation.create')}
    </Button>
  );

  const columns: readonly OpsTableColumn<Reconciliation>[] = [
    {
      id: 'code',
      header: t('reconciliation.columns.code'),
      kind: 'code',
      hideable: false,
      cell: (row) => <TextCell value={row.reconciliationCode} secondary={row.carrierCode} />,
    },
    {
      id: 'parcels',
      header: t('reconciliation.columns.parcels'),
      kind: 'number',
      cell: (row) => formatCount(i18n.language, row.totalShipmentsCount),
    },
    {
      id: 'collected',
      header: t('reconciliation.columns.collected'),
      kind: 'number',
      priority: 2,
      cell: (row) => amount(row.totalCodCollectedMinor),
    },
    {
      id: 'fee',
      header: t('reconciliation.columns.fee'),
      kind: 'number',
      priority: 2,
      cell: (row) => amount(-row.totalShippingFeeDeductedMinor),
    },
    {
      id: 'net',
      header: t('reconciliation.columns.net'),
      kind: 'number',
      cell: (row) => <span className="font-semibold">{amount(row.netExpectedPayoutMinor)}</span>,
    },
    {
      id: 'status',
      header: t('reconciliation.columns.status'),
      kind: 'status',
      hideable: false,
      cell: (row) => (
        <OpsStatusBadge
          tone={row.status === 'SETTLED' ? 'success' : 'warning'}
          label={t(row.status === 'SETTLED' ? 'reconciliation.settled' : 'reconciliation.open')}
        />
      ),
    },
    {
      id: 'actions',
      header: t('reconciliation.columns.settlement'),
      kind: 'actions',
      sticky: 'right',
      hideable: false,
      cell: (row) =>
        row.status === 'SETTLED' ? (
          <TextCell
            value={row.bankTransferReference ?? t('reconciliation.settled')}
            secondary={row.settledAt ? formatDateTime(i18n.language, row.settledAt) : null}
          />
        ) : (
          <RowActions
            actions={[
              {
                key: 'settle',
                label: t('reconciliation.settle.open'),
                icon: ShieldCheck,
                showLabelInline: true,
                onClick: () => {
                  setTarget(row);
                },
              },
            ]}
          />
        ),
    },
  ];

  return (
    <PageShell width="full" header={<PageHeader subtitle={t('reconciliation.subtitle')} />}>
      <OpsDataTable
        tableId="finance-reconciliations"
        caption={t('reconciliation.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        {...resolveTableState({
          query: reconciliations,
          hasData: reconciliations.data !== undefined,
          rowCount: rows.length,
          hasFilters: false,
        })}
        onRetry={() => {
          void reconciliations.refetch();
        }}
        emptyState={
          <EmptyState
            isInline
            title={t('reconciliation.empty.title')}
            description={t('reconciliation.empty.description')}
          />
        }
        errorState={
          <ErrorState
            isInline
            title={t('reconciliation.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void reconciliations.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            actions={createButton}
            columnsControl={columnsControl}
            onReload={() => {
              void reconciliations.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={reconciliations.isFetching}
          />
        )}
      />

      {target === null ? null : (
        <SettleDialog
          reconciliation={target}
          onClose={() => {
            setTarget(null);
          }}
        />
      )}
    </PageShell>
  );
}

function SettleDialog({
  reconciliation,
  onClose,
}: {
  reconciliation: Reconciliation;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const settle = useSettleReconciliation();
  const [reference, setReference] = useState('');
  const trimmed = reference.trim();

  return (
    <Dialog
      title={t('reconciliation.settle.title', { code: reconciliation.reconciliationCode })}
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
            disabled={trimmed.length < MIN_REFERENCE_LENGTH}
            isLoading={settle.isPending}
            onClick={() => {
              settle.mutate(
                { reconciliation, bankTransferReference: trimmed },
                {
                  onSuccess: () => {
                    showToast({ type: 'success', message: t('reconciliation.settle.done') });
                    onClose();
                  },
                },
              );
            }}
          >
            {t('reconciliation.settle.confirm')}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-body text-muted-foreground">
          {t('reconciliation.settle.description', {
            amount: formatMoney(i18n.language, reconciliation.netExpectedPayoutMinor),
          })}
        </p>
        {settle.isError ? (
          <Alert>{messageOf(settle.error, t('reconciliation.settle.failed'))}</Alert>
        ) : null}
        <Input
          label={t('reconciliation.settle.reference')}
          value={reference}
          isRequired
          onChange={(event) => {
            setReference(event.target.value);
          }}
        />
      </div>
    </Dialog>
  );
}
