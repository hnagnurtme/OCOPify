import type { UseQueryResult } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { formatAmount } from '@/features/disputes/format';
import {
  DISPUTE_STATUSES,
  type DisputeCase,
  type DisputeCaseList,
  type DisputeStatus,
} from '@/features/disputes/types';
import type { ApiError } from '@/lib/http/client';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorState,
  Pagination,
  Select,
  TEXT_LINK,
  TableToolbar,
  type BadgeTone,
  type DataTableColumn,
  type DataTableState,
} from '@/shared/ui';

export const CASE_PAGE_SIZE = 20;

/** Waiting is red, goods on the way back amber, refunded green, rejected grey. */
export const DISPUTE_STATUS_TONE: Record<DisputeStatus, BadgeTone> = {
  PENDING: 'danger',
  APPROVED_WITH_RETURN: 'warning',
  RETRIEVING: 'warning',
  APPROVED_NO_RETURN: 'success',
  REJECTED: 'neutral',
};

export interface CaseTableProps {
  query: UseQueryResult<DisputeCaseList, ApiError>;
  search: string;
  status: DisputeStatus;
  selectedId: string | null;
  onSearchChange: (value: string) => void;
  onStatusChange: (value: DisputeStatus) => void;
  onPageChange: (page: number) => void;
  linkToCase: (id: string) => string;
}

function buildColumns(
  t: TFunction<'disputes'>,
  language: string,
  selectedId: string | null,
  linkToCase: (id: string) => string,
): DataTableColumn<DisputeCase>[] {
  return [
    {
      id: 'subOrder',
      header: t('cases.columns.subOrder'),
      kind: 'code',
      hideable: false,
      cell: (row) => (
        <Link
          to={linkToCase(row.id)}
          aria-current={row.id === selectedId ? 'true' : undefined}
          className={TEXT_LINK}
        >
          {row.subOrder.code}
        </Link>
      ),
    },
    {
      id: 'customer',
      header: t('cases.columns.customer'),
      cell: (row) => row.customer.fullName,
    },
    {
      id: 'vendor',
      header: t('cases.columns.vendor'),
      cell: (row) => row.vendor.name,
    },
    {
      id: 'amount',
      header: t('cases.columns.amount'),
      kind: 'number',
      cell: (row) => (
        <span className="text-destructive font-medium">
          {formatAmount(language, row.claimedAmountMinor)}
        </span>
      ),
    },
    {
      id: 'reason',
      header: t('cases.columns.reason'),
      priority: 2,
      cell: (row) => t(`cases.reason.${row.reasonCode}`),
    },
    {
      id: 'status',
      header: t('cases.columns.status'),
      kind: 'status',
      cell: (row) => (
        <Badge tone={DISPUTE_STATUS_TONE[row.status]}>{t(`cases.status.${row.status}`)}</Badge>
      ),
    },
  ];
}

function isDisputeStatus(value: string): value is DisputeStatus {
  return (DISPUTE_STATUSES as readonly string[]).includes(value);
}

/**
 * "Danh sách Ticket Khiếu nại" (Figma `397:19330`). The filter next to the
 * search picks a status; the queue (`PENDING`) is the default. Choosing a row
 * is a link (`?case=`), so it works without a pointer and can be shared.
 */
export function CaseTable({
  query,
  search,
  status,
  selectedId,
  onSearchChange,
  onStatusChange,
  onPageChange,
  linkToCase,
}: CaseTableProps) {
  const { t, i18n } = useTranslation('disputes');
  const rows = query.data?.items ?? [];
  const meta = query.data?.meta;

  const state: DataTableState = query.isError
    ? 'error'
    : query.isPending
      ? 'loading'
      : query.isFetching
        ? 'reloading'
        : rows.length === 0
          ? search === ''
            ? 'empty'
            : 'no-results'
          : 'ready';

  return (
    <Card isFlush>
      <div className="border-border border-b p-4">
        <h2 className="text-heading text-foreground font-semibold">{t('cases.title')}</h2>
      </div>
      <DataTable
        caption={t('cases.title')}
        columns={buildColumns(t, i18n.language, selectedId, linkToCase)}
        rows={rows}
        rowKey={(row) => row.id}
        state={state}
        pageSize={CASE_PAGE_SIZE}
        rowClassName={(row) => (row.id === selectedId ? 'bg-primary-light' : undefined)}
        toolbar={
          <TableToolbar
            searchValue={search}
            searchLabel={t('cases.search.label')}
            searchPlaceholder={t('cases.search.placeholder')}
            clearSearchLabel={t('cases.search.clear')}
            onSearchChange={onSearchChange}
            filters={
              <Select
                size="sm"
                aria-label={t('cases.filter.label')}
                className="sm:w-52"
                value={status}
                options={DISPUTE_STATUSES.map((value) => ({
                  value,
                  label: t(`cases.status.${value}`),
                }))}
                onChange={(event) => {
                  if (isDisputeStatus(event.target.value)) onStatusChange(event.target.value);
                }}
              />
            }
            onReload={() => {
              void query.refetch();
            }}
            reloadLabel={t('cases.reload')}
            isReloading={query.isFetching}
          />
        }
        emptyState={
          status === 'PENDING' ? (
            <EmptyState
              isInline
              title={t('cases.empty.title')}
              description={t('cases.empty.description')}
            />
          ) : (
            <EmptyState isInline title={t('cases.empty.otherStatus')} />
          )
        }
        noResultsState={<EmptyState isInline title={t('cases.empty.noResults')} />}
        errorState={
          <ErrorState
            isInline
            title={t('cases.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void query.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
        footer={
          meta === undefined || meta.totalPages <= 1 ? null : (
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              summary={t('cases.pageSummary', { total: meta.total })}
              previousLabel={t('common.previous')}
              nextLabel={t('common.next')}
              onPageChange={onPageChange}
            />
          )
        }
      />
    </Card>
  );
}
