import { FileCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import {
  RENEWAL_KINDS,
  RENEWAL_STATUSES,
  useRenewals,
  type RenewalListItem,
} from '@/features/compliance-review/api/use-renewals';
import { RemainingDaysBadge } from '@/features/compliance-review/components/remaining-days-badge';
import {
  OpsDataTable,
  OpsPagination,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import { parseTablePageSize } from '@/shared/hooks';
import {
  Badge,
  CodeCell,
  IdentityCell,
  PageHeader,
  PageShell,
  Select,
  TextCell,
  buttonVariants,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

/**
 * Renewal queue — `/compliance/certifications/renewals` (plan/10 4b, Q49,
 * DR-0044 §7), built on `OpsDataTable` + `RowActions` with sticky right
 * actions and guaranteed error/no-results states.
 */
export function RenewalsListPage() {
  const { t, i18n } = useTranslation('compliance');
  const [params, setParams] = useSearchParams();

  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const pageSize = parseTablePageSize(params.get('limit'), DEFAULT_PAGE_SIZE);
  const status = RENEWAL_STATUSES.find((candidate) => candidate === params.get('status'));
  const kind = RENEWAL_KINDS.find((candidate) => candidate === params.get('kind'));
  const renewals = useRenewals({
    page,
    limit: pageSize,
    status,
    kind,
  });

  const setParam = (key: string, value: string | undefined): void => {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const rows = renewals.data?.items ?? [];
  const hasFilters = status !== undefined || kind !== undefined;
  const resolvedState = resolveTableState({
    query: renewals,
    hasData: renewals.data !== undefined,
    rowCount: rows.length,
    hasFilters,
  });

  const columns: readonly OpsTableColumn<RenewalListItem>[] = [
    {
      id: 'product',
      header: t('renewals.columns.product'),
      kind: 'identity',
      width: 'fill',
      hideable: false,
      cell: (row) => (
        <IdentityCell
          to={`/compliance/certifications/renewals/${row.id}`}
          primary={row.product.name}
        />
      ),
    },
    {
      id: 'kind',
      header: t('renewals.columns.kind'),
      kind: 'badge',
      cell: (row) => (
        <OpsStatusBadge
          variant="outline"
          tone={row.kind === 'NEW' ? 'info' : 'neutral'}
          label={t(`renewals.kinds.${row.kind}`)}
        />
      ),
    },
    {
      id: 'vendor',
      header: t('renewals.columns.vendor'),
      priority: 2,
      cell: (row) => <TextCell value={row.vendor.name} />,
    },
    {
      id: 'certificateNumber',
      header: t('renewals.columns.certificateNumber'),
      kind: 'code',
      priority: 3,
      cell: (row) => <CodeCell value={row.certificateNumber} />,
    },
    {
      id: 'stars',
      header: t('renewals.columns.stars'),
      kind: 'badge',
      priority: 2,
      cell: (row) => (
        <Badge tone="warning">{t('certifications.stars', { count: row.starRating })}</Badge>
      ),
    },
    {
      id: 'previousExpiresAt',
      header: t('renewals.columns.previousExpiresAt'),
      cell: (row) =>
        row.previous === null || row.daysUntilPreviousExpiry === null ? (
          <span
            className="text-muted-foreground"
            title={row.kind === 'NEW' ? t('renewals.noPrevious') : undefined}
          >
            {row.kind === 'NEW' ? t('renewals.noPreviousShort') : '—'}
          </span>
        ) : (
          <div className="flex flex-col items-start gap-1">
            <span className="tabular-nums">
              {new Date(row.previous.expiresAt).toLocaleDateString(i18n.language)}
            </span>
            <RemainingDaysBadge days={row.daysUntilPreviousExpiry} />
          </div>
        ),
    },
    {
      id: 'status',
      header: t('renewals.columns.status'),
      kind: 'status',
      cell: (row) => (
        <OpsStatusBadge
          tone={row.status === 'PENDING' ? 'success' : 'warning'}
          label={
            row.kind === 'NEW' && row.status === 'PENDING'
              ? t('renewals.newStatusPending')
              : t(`renewals.statuses.${row.status}`)
          }
        />
      ),
    },
    {
      id: 'action',
      header: t('renewals.columns.action'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <RowActions
          actions={[
            {
              key: 'review',
              label: t('renewals.review'),
              icon: FileCheck,
              tone: 'primary',
              showLabelInline: true,
              to: `/compliance/certifications/renewals/${row.id}`,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('renewals.title')}
          subtitle={t('renewals.subtitle')}
          actions={
            <Link
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              to="/compliance/certifications"
            >
              {t('certifications.title')}
            </Link>
          }
        />
      }
    >
      <OpsDataTable
        tableId="compliance-renewals"
        caption={t('renewals.title')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        state={resolvedState.state}
        isRefetchError={resolvedState.isRefetchError}
        onRetry={() => {
          void renewals.refetch();
        }}
        pageSize={pageSize}
        emptyLabel={t('renewals.empty')}
        noResultsState={{
          onClearFilters: () => {
            setParams(new URLSearchParams());
          },
        }}
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            columnsControl={columnsControl}
            onReload={() => {
              void renewals.refetch();
            }}
            reloadLabel={t('reload')}
            isReloading={renewals.isFetching}
            filters={
              <>
                <Select
                  size="sm"
                  aria-label={t('renewals.columns.kind')}
                  value={kind ?? ''}
                  placeholder={t('renewals.allKinds')}
                  options={RENEWAL_KINDS.map((candidate) => ({
                    value: candidate,
                    label: t(`renewals.kinds.${candidate}`),
                  }))}
                  onChange={(event) => {
                    setParam('kind', event.target.value);
                  }}
                />
                <Select
                  size="sm"
                  aria-label={t('renewals.columns.status')}
                  value={status ?? ''}
                  placeholder={t('renewals.allStatuses')}
                  options={RENEWAL_STATUSES.map((candidate) => ({
                    value: candidate,
                    label: t(`renewals.statuses.${candidate}`),
                  }))}
                  onChange={(event) => {
                    setParam('status', event.target.value);
                  }}
                />
              </>
            }
          />
        )}
        footer={
          renewals.data === undefined ? null : (
            <OpsPagination
              page={renewals.data.meta.page}
              pageSize={pageSize}
              total={renewals.data.meta.total}
              totalPages={renewals.data.meta.totalPages}
              summary={t('pageSummary', { total: renewals.data.meta.total })}
              onPageChange={(next) => {
                setParam('page', String(next));
              }}
              onPageSizeChange={(nextSize) => {
                setParam('limit', nextSize === DEFAULT_PAGE_SIZE ? undefined : String(nextSize));
              }}
            />
          )
        }
      />
    </PageShell>
  );
}
