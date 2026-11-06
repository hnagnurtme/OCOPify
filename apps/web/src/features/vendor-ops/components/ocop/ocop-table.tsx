import { Award } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import {
  daysUntil,
  statusFor,
  STATUS_TONE,
} from '@/features/vendor-ops/components/ocop/ocop-status';
import { formatDate } from '@/features/vendor-ops/format';
import type { OcopCertification } from '@/features/vendor-ops/types';
import { Badge, Button, Card, DataTable, type DataTableColumn } from '@/shared/ui';

export interface OcopTableProps {
  /** Current certificates only; a pending renewal is not a row of its own. */
  rows: readonly OcopCertification[];
  now: Date;
  selectedId: string | undefined;
  onRenew: (id: string) => void;
}

/**
 * Figma `497:42598`: the certificate table. A lapsed row is tinted, because
 * its products are already off sale and that is the one row that cannot wait.
 */
export function OcopTable({ rows, now, selectedId, onRenew }: OcopTableProps) {
  const { t, i18n } = useTranslation('vendorOps');

  const columns: DataTableColumn<OcopCertification>[] = [
    {
      id: 'certificate',
      header: t('ocop.table.certificate'),
      hideable: false,
      cell: (row) => (
        <span className="flex items-center gap-3">
          <span className="bg-primary-light text-primary flex size-10 shrink-0 items-center justify-center rounded-full">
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
          <span className={daysLeft <= 0 ? 'text-destructive' : 'text-warning'}>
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
      kind: 'badge',
      width: 'sm',
      cell: (row) => {
        const key = statusFor(daysUntil(row.expiresAt, now));
        return <Badge tone={STATUS_TONE[key]}>{t(`ocop.state.${key}`)}</Badge>;
      },
    },
    {
      id: 'actions',
      header: t('ocop.table.actions'),
      kind: 'actions',
      width: 'sm',
      hideable: false,
      cell: (row) => (
        <Button
          variant={row.id === selectedId ? 'primary' : 'outline'}
          size="sm"
          aria-label={t('ocop.table.renewAria', { name: row.productName })}
          onClick={() => {
            onRenew(row.id);
          }}
        >
          {t('ocop.table.renew')}
        </Button>
      ),
    },
  ];

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-foreground text-heading">{t('ocop.table.title')}</h2>
        <p className="text-muted-foreground text-caption">{t('ocop.table.subtitle')}</p>
      </div>
      <DataTable
        caption={t('ocop.table.title')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        emptyLabel={t('ocop.table.empty')}
        rowClassName={(row) =>
          daysUntil(row.expiresAt, now) <= 0 ? 'bg-destructive-light' : undefined
        }
      />
    </Card>
  );
}
