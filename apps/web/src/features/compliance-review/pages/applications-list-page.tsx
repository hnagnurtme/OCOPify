import { FileCheck, FileSearch } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import { APPLICATION_STATUSES, type ApplicationStatus } from '@repo/shared-types';

import { ApplicationStatusBadge } from '@/entities/vendor-application';
import { useApplications } from '@/features/compliance-review/api/use-applications';
import { useQueueStats } from '@/features/compliance-review/api/use-queue-stats';
import { QueueStatsBar } from '@/features/compliance-review/components/queue-stats-bar';
import { applicationCode } from '@/features/compliance-review/format';
import { isOverdue, slaState } from '@/features/compliance-review/sla';
import type { VendorApplication } from '@/features/vendor-onboarding';
import {
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import { parseTablePageSize } from '@/shared/hooks';
import {
  CodeCell,
  DateTimeCell,
  DateTimeField,
  EmptyCell,
  IdentityCell,
  PageHeader,
  PageShell,
  Select,
  TextCell,
  buttonVariants,
  type FilterChip,
} from '@/shared/ui';

function actionKeyFor(status: VendorApplication['status']): 'review' | 'revisit' | 'result' {
  if (status === 'SUBMITTED') return 'review';
  if (status === 'RESUBMITTED' || status === 'NEED_INFO') return 'revisit';
  return 'result';
}

const DEFAULT_PAGE_SIZE = 20;

/**
 * The reviewer's queue (`/compliance/applications`), built on `OpsDataTable` +
 * `OpsTableToolbar` + `RowActions` with sticky right actions and guaranteed
 * error/no-results states.
 */
export function ApplicationsListPage() {
  const { t, i18n } = useTranslation('compliance');
  const [params, setParams] = useSearchParams();

  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const pageSize = parseTablePageSize(params.get('limit'), DEFAULT_PAGE_SIZE);
  const statusParam = params.get('status');
  const status = APPLICATION_STATUSES.find((candidate) => candidate === statusParam);
  const search = params.get('q') ?? '';
  const submittedFrom = params.get('from') ?? '';
  const submittedTo = params.get('to') ?? '';
  const overdueOnly = params.get('overdue') === 'true';

  const applications = useApplications({
    page,
    limit: pageSize,
    status,
    search,
    submittedFrom: submittedFrom === '' ? undefined : submittedFrom,
    submittedTo: submittedTo === '' ? undefined : submittedTo,
    overdueOnly: overdueOnly ? true : undefined,
  });

  const stats = useQueueStats();

  const setParam = (key: string, value: string | undefined): void => {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const chips: readonly FilterChip[] = [
    ...(status === undefined
      ? []
      : [
          {
            key: 'status',
            label: `${t('columns.status')}: ${t(`status.${status}`)}`,
            removeLabel: t('filters.remove', { name: t('columns.status') }),
            onRemove: () => {
              setParam('status', undefined);
            },
          },
        ]),
    ...(submittedFrom === ''
      ? []
      : [
          {
            key: 'from',
            label: `${t('filters.from')}: ${submittedFrom}`,
            removeLabel: t('filters.remove', { name: t('filters.from') }),
            onRemove: () => {
              setParam('from', undefined);
            },
          },
        ]),
    ...(submittedTo === ''
      ? []
      : [
          {
            key: 'to',
            label: `${t('filters.to')}: ${submittedTo}`,
            removeLabel: t('filters.remove', { name: t('filters.to') }),
            onRemove: () => {
              setParam('to', undefined);
            },
          },
        ]),
    ...(overdueOnly
      ? [
          {
            key: 'overdue',
            label: t('filters.overdueOnly'),
            removeLabel: t('filters.remove', { name: t('filters.overdueOnly') }),
            onRemove: () => {
              setParam('overdue', undefined);
            },
          },
        ]
      : []),
  ];

  const rows = applications.data?.items ?? [];
  const hasFilters = chips.length > 0 || search !== '';
  const resolvedState = resolveTableState({
    query: applications,
    hasData: applications.data !== undefined,
    rowCount: rows.length,
    hasFilters,
  });

  const columns: readonly OpsTableColumn<VendorApplication>[] = [
    {
      id: 'code',
      header: t('columns.code'),
      kind: 'code',
      priority: 3,
      cell: (row) => <CodeCell value={applicationCode(row.id)} />,
    },
    {
      id: 'legalName',
      header: t('columns.legalName'),
      kind: 'identity',
      width: 'fill',
      hideable: false,
      cell: (row) => (
        <IdentityCell to={`/compliance/applications/${row.id}`} primary={row.legalName} />
      ),
    },
    {
      id: 'entityType',
      header: t('columns.entityType'),
      priority: 2,
      cell: (row) => <TextCell value={t(`entityTypes.${row.entityType}`)} />,
    },
    {
      id: 'submittedAt',
      header: t('columns.submittedAt'),
      kind: 'datetime',
      priority: 2,
      cell: (row) =>
        row.submittedAt === null || row.submittedAt === undefined ? (
          <EmptyCell />
        ) : (
          <DateTimeCell value={new Date(row.submittedAt).toLocaleDateString(i18n.language)} />
        ),
    },
    {
      id: 'reviewDueAt',
      header: t('columns.sla'),
      cell: (row) => {
        const sla = slaState(row.reviewDueAt);
        if (sla.kind === 'none') return <EmptyCell />;
        return <span className="tabular-nums">{t(`sla.${sla.kind}`, { hours: sla.hours })}</span>;
      },
    },
    {
      id: 'status',
      header: t('columns.status'),
      kind: 'status',
      cell: (row) => <ApplicationStatusBadge status={row.status} />,
    },
    {
      id: 'action',
      header: t('columns.action'),
      kind: 'actions',
      hideable: false,
      cell: (row) => {
        const actionKey = actionKeyFor(row.status);
        return (
          <RowActions
            actions={[
              {
                key: actionKey,
                label: t(`actionLabels.${actionKey}`),
                icon: actionKey === 'result' ? FileSearch : FileCheck,
                tone: actionKey === 'review' ? 'primary' : 'default',
                showLabelInline: true,
                to: `/compliance/applications/${row.id}`,
              },
            ]}
          />
        );
      },
    },
  ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('title')}
          subtitle={t('subtitle')}
          actions={
            <Link
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
              to="/compliance/applications/sla"
            >
              {t('slaBacklog.openLink')}
            </Link>
          }
        />
      }
    >
      <QueueStatsBar
        stats={stats.data}
        isPending={stats.isPending}
        isOverdueFilterOn={overdueOnly}
        onShowOverdue={() => {
          setParam('overdue', 'true');
        }}
      />

      <OpsDataTable
        tableId="compliance-applications"
        caption={t('title')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        state={resolvedState.state}
        isRefetchError={resolvedState.isRefetchError}
        onRetry={() => {
          void applications.refetch();
        }}
        pageSize={pageSize}
        emptyLabel={t('empty')}
        noResultsState={{
          onClearFilters: () => {
            setParams(new URLSearchParams());
          },
        }}
        rowClassName={(row) =>
          isOverdue(row.reviewDueAt, row.status) ? 'bg-destructive-light' : undefined
        }
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            searchValue={search}
            searchLabel={t('searchLabel')}
            searchPlaceholder={t('searchPlaceholder')}
            clearSearchLabel={t('clearSearch')}
            onSearchChange={(value) => {
              setParam('q', value);
            }}
            chips={chips}
            clearAllLabel={t('filters.clearAll')}
            onClearAllFilters={() => {
              setParams(new URLSearchParams());
            }}
            columnsControl={columnsControl}
            onReload={() => {
              void applications.refetch();
              void stats.refetch();
            }}
            reloadLabel={t('reload')}
            isReloading={applications.isFetching}
            filters={
              <>
                <Select
                  size="sm"
                  aria-label={t('columns.status')}
                  value={status ?? ''}
                  placeholder={t('allStatuses')}
                  options={APPLICATION_STATUSES.map((candidate) => ({
                    value: candidate,
                    label: t(`status.${candidate}`),
                  }))}
                  onChange={(event) => {
                    setParam('status', event.target.value);
                  }}
                />
                <DateTimeField
                  size="sm"
                  mode="date"
                  aria-label={t('filters.from')}
                  value={submittedFrom}
                  max={submittedTo === '' ? undefined : submittedTo}
                  onChange={(event) => {
                    setParam('from', event.target.value);
                  }}
                />
                <DateTimeField
                  size="sm"
                  mode="date"
                  aria-label={t('filters.to')}
                  value={submittedTo}
                  min={submittedFrom === '' ? undefined : submittedFrom}
                  onChange={(event) => {
                    setParam('to', event.target.value);
                  }}
                />
              </>
            }
          />
        )}
        footer={
          applications.data === undefined ? null : (
            <OpsPagination
              page={applications.data.meta.page}
              pageSize={pageSize}
              total={applications.data.meta.total}
              totalPages={applications.data.meta.totalPages}
              summary={t('pageSummary', { total: applications.data.meta.total })}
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

export type { ApplicationStatus };
