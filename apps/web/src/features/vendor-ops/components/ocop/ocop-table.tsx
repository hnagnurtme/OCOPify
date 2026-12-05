import { Award, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  daysUntil,
  statusFor,
  STATUS_TONE,
} from '@/features/vendor-ops/components/ocop/ocop-status';
import { formatDate } from '@/features/vendor-ops/format';
import type { OcopCertification } from '@/features/vendor-ops/types';
import {
  OpsDataTable,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  type OpsTableColumn,
} from '@/shared/components';

export interface OcopTableProps {
  /** Current certificates only; a pending renewal is not a row of its own. */
  rows: readonly OcopCertification[];
  now: Date;
  selectedId: string | undefined;
  isReloading?: boolean | undefined;
  onReload?: (() => void) | undefined;
  onRenew: (id: string) => void;
}

/**
 * Figma `497:42598`: the certificate table. A lapsed row is tinted, because
 * its products are already off sale and that is the one row that cannot wait.
 */
export function OcopTable({
  rows,
  now,
  selectedId,
  isReloading = false,
  onReload,
  onRenew,
}: OcopTableProps) {
  const { t, i18n } = useTranslation(['vendorOps', 'common']);

  const columns: OpsTableColumn<OcopCertification>[] = [
    {
      id: 'certificate',
      header: t('ocop.table.certificate'),
      hideable: false,
      cell: (row) => (
        <span className="flex items-center gap-3">
          <span className="bg-primary-light text-primary rounded-pill flex size-10 shrink-0 items-center justify-center">
            <Award className="size-5" aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-foreground text-label truncate font-semibold">
              {row.productName}
            </span>
            <span className="text-muted-foreground text-caption truncate">
              {t('ocop.table.numberAndStars', {
                number: row.certificateNumber,
                stars: row.starRating,
              })}
            </span>
          </span>
        </span>
      ),
    },
    {
      id: 'validity',
      header: t('ocop.table.validity'),
      width: 'md',
      cell: (row) => {
        const daysLeft = daysUntil(row.expiresAt, now);
        const date = formatDate(i18n.language, row.expiresAt) ?? '';
        return (
          <span
            className={
              daysLeft <= 0
                ? 'text-destructive font-medium'
                : daysLeft <= 90
                  ? 'text-warning font-medium'
                  : 'text-foreground'
            }
          >
            {daysLeft <= 0
              ? t('ocop.table.expiredOn', { date })
              : t('ocop.table.daysLeft', { date, count: daysLeft })}
          </span>
        );
      },
    },
    {
      id: 'linked',
      header: t('ocop.table.linked'),
      width: 'sm',
      cell: (row) => (
        <span className={daysUntil(row.expiresAt, now) <= 0 ? 'text-destructive' : undefined}>
          {daysUntil(row.expiresAt, now) <= 0
            ? t('ocop.table.linkedHidden', { count: row.variantCount })
            : t('ocop.table.linkedCount', { count: row.variantCount })}
        </span>
      ),
    },
    {
      id: 'state',
      header: t('ocop.table.state'),
      kind: 'status',
      width: 'sm',
      cell: (row) => {
        const key = statusFor(daysUntil(row.expiresAt, now));
        return (
          <OpsStatusBadge
            variant={key === 'expired' ? 'solid' : 'status'}
            tone={STATUS_TONE[key]}
            label={t(`ocop.state.${key}`)}
          />
        );
      },
    },
    {
      id: 'actions',
      header: t('ocop.table.actions'),
      kind: 'actions',
      width: 'sm',
      sticky: 'right',
      hideable: false,
      cell: (row) => (
        <RowActions
          actions={[
            {
              key: 'renew',
              label: t('ocop.table.renew'),
              icon: RefreshCw,
              tone: row.id === selectedId ? 'primary' : 'default',
              showLabelInline: true,
              onClick: () => {
                onRenew(row.id);
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <OpsDataTable
      tableId="vendor-ocop-certs"
      caption={`${t('ocop.table.title')} — ${t('ocop.table.certificate')}`}
      cardHeader={{
        title: t('ocop.table.title'),
        subtitle: t('ocop.table.subtitle'),
      }}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      highlightedRowId={selectedId}
      state={isReloading ? 'reloading' : rows.length === 0 ? 'empty' : 'ready'}
      emptyLabel={t('ocop.table.empty')}
      rowClassName={(row) =>
        daysUntil(row.expiresAt, now) <= 0 ? 'bg-destructive-light' : undefined
      }
      toolbar={(columnsControl) => (
        <OpsTableToolbar
          columnsControl={columnsControl}
          {...(onReload === undefined ? {} : { onReload })}
          reloadLabel={t('table.reload', { ns: 'common' })}
          isReloading={isReloading}
        />
      )}
    />
  );
}
