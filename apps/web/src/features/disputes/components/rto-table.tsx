import type { UseQueryResult } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import {
  RTO_STATUSES,
  type RtoAssessment,
  type RtoList,
  type RtoStatus,
} from '@/features/disputes/types';
import type { ApiError } from '@/lib/http/client';
import {
  Badge,
  Button,
  Card,
  DataTable,
  EMPTY_CELL,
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

export const RTO_PAGE_SIZE = 20;

const RTO_STATUS_TONE: Record<RtoStatus, BadgeTone> = {
  PENDING: 'warning',
  CUSTOMER_FAULT: 'neutral',
  CARRIER_FAULT: 'info',
  CLOSED: 'neutral',
};

function isRtoStatus(value: string): value is RtoStatus {
  return (RTO_STATUSES as readonly string[]).includes(value);
}

export interface RtoTableProps {
  query: UseQueryResult<RtoList, ApiError>;
  search: string;
  status: RtoStatus;
  selectedId: string | null;
  onSearchChange: (value: string) => void;
  onStatusChange: (value: RtoStatus) => void;
  onPageChange: (page: number) => void;
  linkTo: (id: string) => string;
}

function buildColumns(
  t: TFunction<'disputes'>,
  selectedId: string | null,
  linkTo: (id: string) => string,
): DataTableColumn<RtoAssessment>[] {
  return [
    {
      id: 'tracking',
      header: t('returns.columns.tracking'),
      kind: 'code',
      hideable: false,
      cell: (row) => (
        <Link
          to={linkTo(row.id)}
          aria-current={row.id === selectedId ? 'true' : undefined}
          className={TEXT_LINK}
        >
          {row.shipment.trackingCode}
        </Link>
      ),
    },
    {
      id: 'carrier',
      header: t('returns.columns.carrier'),
      cell: (row) => row.shipment.carrierCode,
    },
    {
      id: 'vendor',
      header: t('returns.columns.vendor'),
      cell: (row) => row.vendor.name,
    },
    {
      id: 'reason',
      header: t('returns.columns.reason'),
      priority: 2,
      cell: (row) =>
        row.declaredReason === null
          ? EMPTY_CELL
          : t('returns.reasonWithCalls', {
              reason: row.declaredReason,
              count: row.deliveryAttempts,
            }),
    },
    {
      id: 'status',
      header: t('returns.columns.status'),
      kind: 'status',
      cell: (row) => (
        <Badge tone={RTO_STATUS_TONE[row.status]}>{t(`returns.status.${row.status}`)}</Badge>
      ),
    },
  ];
}

/**
 * "Danh sách Bưu kiện Chuyển hoàn" (Figma `399:20055`). Search by tracking
 * code ("Mã vận đơn..."); the status filter defaults to "Chờ Thẩm định".
 */
export function RtoTable({
  query,
  search,
  status,
  selectedId,
  onSearchChange,
  onStatusChange,
  onPageChange,
  linkTo,
}: RtoTableProps) {
  const { t } = useTranslation('disputes');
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
        <h2 className="text-heading text-foreground font-semibold">{t('returns.title')}</h2>
      </div>
      <DataTable
        caption={t('returns.title')}
        columns={buildColumns(t, selectedId, linkTo)}
        rows={rows}
        rowKey={(row) => row.id}
        state={state}
        pageSize={RTO_PAGE_SIZE}
        rowClassName={(row) => (row.id === selectedId ? 'bg-primary-light' : undefined)}
        toolbar={
          <TableToolbar
            searchValue={search}
            searchLabel={t('returns.search.label')}
            searchPlaceholder={t('returns.search.placeholder')}
            clearSearchLabel={t('cases.search.clear')}
            onSearchChange={onSearchChange}
            filters={
              <Select
                size="sm"
                aria-label={t('returns.filter.label')}
                className="sm:w-52"
                value={status}
                options={RTO_STATUSES.map((value) => ({
                  value,
                  label: t(`returns.status.${value}`),
                }))}
                onChange={(event) => {
                  if (isRtoStatus(event.target.value)) onStatusChange(event.target.value);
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
          <EmptyState
            isInline
            title={t('returns.empty.title')}
            description={t('returns.empty.description')}
          />
        }
        noResultsState={<EmptyState isInline title={t('returns.empty.noResults')} />}
        errorState={
          <ErrorState
            isInline
            title={t('returns.loadFailed')}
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
              summary={t('returns.pageSummary', { total: meta.total })}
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
