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
  DataTable,
  DateTimeField,
  FilterChips,
  PageHeader,
  Pagination,
  Select,
  TableToolbar,
  buttonVariants,
  type DataTableColumn,
  type FilterChip,
} from '@/shared/ui';

/*
 * Which verb the row's one action gets. A reviewer scanning the queue reads the
 * column to decide where to go next, so the label has to say what happens:
 * "Thẩm định" is work to do, "Xem lại" is work that came back, "Xem kết quả" is
 * work that is finished (plan §5.4).
 */
function actionKeyFor(status: VendorApplication['status']): 'review' | 'revisit' | 'result' {
  if (status === 'SUBMITTED') return 'review';
  if (status === 'RESUBMITTED' || status === 'NEED_INFO') return 'revisit';
  return 'result';
}

const PAGE_SIZE = 20;

/**
 * The reviewer's queue.
 *
 * Filters and paging live in the URL (rule 04 §C3): a reviewer sends a
 * colleague "the overdue ones", and back/forward has to work while walking a
 * queue. None of it is in component state.
 */
export function ApplicationsListPage() {
  const { t, i18n } = useTranslation('compliance');
  const [params, setParams] = useSearchParams();

  const page = Number(params.get('page') ?? '1');
  const statusParam = params.get('status');
  const status = APPLICATION_STATUSES.find((candidate) => candidate === statusParam);
  const search = params.get('q') ?? '';
  const submittedFrom = params.get('from') ?? '';
  const submittedTo = params.get('to') ?? '';
  const overdueOnly = params.get('overdue') === 'true';

  const { data, isPending, isFetching, isError, refetch } = useApplications({
    page,
    limit: PAGE_SIZE,
    status,
    search,
    submittedFrom: submittedFrom === '' ? undefined : submittedFrom,
    submittedTo: submittedTo === '' ? undefined : submittedTo,
    overdueOnly: overdueOnly ? true : undefined,
  });

  const stats = useQueueStats();

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    // Any filter change returns to page 1: page 4 of an unfiltered queue is
    // rarely page 4 of a filtered one, and an empty table reads as no results.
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

  const columns: readonly DataTableColumn<VendorApplication>[] = [
    {
      /* "Mã HS" of Figma `225:12208`: hồ sơ have no sequential number, so the
         UUID prefix stands in (DR-0044 Lệch). */
      id: 'code',
      header: t('columns.code'),
      priority: 3,
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">{applicationCode(row.id)}</span>
      ),
    },
    {
      id: 'legalName',
      header: t('columns.legalName'),
      width: 'fill',
      cell: (row) => (
        <Link className="text-primary hover:underline" to={`/compliance/applications/${row.id}`}>
          {row.legalName}
        </Link>
      ),
      hideable: false,
    },
    {
      id: 'entityType',
      header: t('columns.entityType'),
      priority: 2,
      cell: (row) => t(`entityTypes.${row.entityType}`),
    },
    {
      id: 'submittedAt',
      header: t('columns.submittedAt'),
      kind: 'datetime',
      priority: 2,
      cell: (row) =>
        row.submittedAt === null || row.submittedAt === undefined
          ? '—'
          : new Date(row.submittedAt).toLocaleDateString(i18n.language),
    },
    {
      id: 'reviewDueAt',
      header: t('columns.sla'),
      /*
       * Time remaining, not a timestamp. "còn 6 giờ" is a decision; "2026-10-18
       * 17:00" is arithmetic the reviewer has to do for every row.
       */
      cell: (row) => {
        const sla = slaState(row.reviewDueAt);
        if (sla.kind === 'none') return '—';
        return t(`sla.${sla.kind}`, { hours: sla.hours });
      },
    },
    {
      id: 'status',
      header: t('columns.status'),
      cell: (row) => <ApplicationStatusBadge status={row.status} />,
    },
    {
      id: 'action',
      header: t('columns.action'),
      hideable: false,
      cell: (row) => (
        <Link
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
          to={`/compliance/applications/${row.id}`}
        >
          {t(`actionLabels.${actionKeyFor(row.status)}`)}
        </Link>
      ),
    },
  ];

  return (
    <div className="p-6">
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

      <div className="mb-4">
        <QueueStatsBar
          stats={stats.data}
          isPending={stats.isPending}
          isOverdueFilterOn={overdueOnly}
          onShowOverdue={() => {
            setParam('overdue', 'true');
          }}
        />
      </div>

      {/* Above the table, not inside it: a narrowed list has to be
          distinguishable from an empty one before the reviewer reads the rows. */}
      <FilterChips
        chips={chips}
        clearAllLabel={t('filters.clearAll')}
        onClearAll={() => {
          setParams(new URLSearchParams());
        }}
      />

      <DataTable
        caption={t('title')}
        columns={columns}
        rows={data?.items ?? []}
        rowKey={(row) => row.id}
        /* The six states are the point of this table: `reloading` keeps the
           toolbar and the rows in place so changing a filter does not blank
           the page. `undefined` lets it derive `ready`/`empty` from the rows. */
        {...(isError
          ? { state: 'error' as const }
          : isPending
            ? { state: 'loading' as const }
            : isFetching
              ? { state: 'reloading' as const }
              : {})}
        pageSize={PAGE_SIZE}
        emptyLabel={t('empty')}
        /* Overdue rows are tinted, not just worded: the colour is the alarm and
           the badge is the detail (rule 11 §G2 keeps both). */
        rowClassName={(row) =>
          isOverdue(row.reviewDueAt, row.status) ? 'bg-destructive-light' : undefined
        }
        toolbar={
          <TableToolbar
            searchValue={search}
            searchLabel={t('searchLabel')}
            searchPlaceholder={t('searchPlaceholder')}
            clearSearchLabel={t('clearSearch')}
            onSearchChange={(value) => {
              setParam('q', value);
            }}
            onReload={() => {
              void refetch();
            }}
            reloadLabel={t('reload')}
            isReloading={isFetching}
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
                {/* A range, not a single day: "what came in last week" is the
                  question, and two bounds are the shortest way to ask it. */}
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
        }
        footer={
          data === undefined ? null : (
            <Pagination
              page={data.meta.page}
              totalPages={data.meta.totalPages}
              summary={t('pageSummary', { total: data.meta.total })}
              previousLabel={t('previous')}
              nextLabel={t('next')}
              onPageChange={(next) => {
                setParam('page', String(next));
              }}
            />
          )
        }
      />
    </div>
  );
}

export type { ApplicationStatus };
