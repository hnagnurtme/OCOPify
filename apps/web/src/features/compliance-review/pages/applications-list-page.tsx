import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import { APPLICATION_STATUSES, type ApplicationStatus } from '@repo/shared-types';

import { ApplicationStatusBadge } from '@/entities/vendor-application';
import { useApplications } from '@/features/compliance-review/api/use-applications';
import { isOverdue, slaState } from '@/features/compliance-review/sla';
import type { VendorApplication } from '@/features/vendor-onboarding';
import {
  DataTable,
  PageHeader,
  Pagination,
  Select,
  TableToolbar,
  type DataTableColumn,
} from '@/shared/ui';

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

  const { data, isPending, isFetching, isError, refetch } = useApplications({
    page,
    limit: PAGE_SIZE,
    status,
    search,
  });

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    // Any filter change returns to page 1: page 4 of an unfiltered queue is
    // rarely page 4 of a filtered one, and an empty table reads as no results.
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const columns: readonly DataTableColumn<VendorApplication>[] = [
    {
      id: 'legalName',
      header: t('columns.legalName'),
      width: 'fill',
      cell: (row) => (
        <Link className="text-primary hover:underline" to={`/admin/vendor-applications/${row.id}`}>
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
  ];

  return (
    <div className="p-6">
      <PageHeader title={t('title')} subtitle={t('subtitle')} />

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
