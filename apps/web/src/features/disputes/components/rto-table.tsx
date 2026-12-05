import type { UseQueryResult } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { Eye } from 'lucide-react';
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
  OpsDataTable,
  OpsPagination,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import {
  Button,
  CodeCell,
  EmptyCell,
  EmptyState,
  ErrorState,
  Select,
  TEXT_LINK,
  TextCell,
  type BadgeTone,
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
): OpsTableColumn<RtoAssessment>[] {
  return [
    {
      id: 'tracking',
      header: t('returns.columns.tracking'),
      kind: 'identity',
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
      kind: 'code',
      cell: (row) => <CodeCell value={row.shipment.carrierCode} />,
    },
    {
      id: 'vendor',
      header: t('returns.columns.vendor'),
      cell: (row) => <TextCell value={row.vendor.name} />,
    },
    {
      id: 'reason',
      header: t('returns.columns.reason'),
      priority: 2,
      cell: (row) =>
        row.declaredReason === null ? (
          <EmptyCell />
        ) : (
          <TextCell
            value={t('returns.reasonWithCalls', {
              reason: row.declaredReason,
              count: row.deliveryAttempts,
            })}
          />
        ),
    },
    {
      id: 'status',
      header: t('returns.columns.status'),
      kind: 'status',
      cell: (row) => (
        <OpsStatusBadge
          tone={RTO_STATUS_TONE[row.status]}
          label={t(`returns.status.${row.status}`)}
        />
      ),
    },
    {
      id: 'actions',
      header: '',
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <RowActions
          actions={[
            {
              key: 'open',
              label: `${t('returns.columns.tracking')} ${row.shipment.trackingCode}`,
              icon: Eye,
              to: linkTo(row.id),
            },
          ]}
        />
      ),
    },
  ];
}

/**
 * "Danh sách Bưu kiện Chuyển hoàn" (Figma `399:20055`), unified onto a single
 * `OpsDataTable` card (`cardHeader` instead of nested `<Card>`, `highlightedRowId`
 * in `bg-selected`, sticky right `RowActions`).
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

  const resolvedState = resolveTableState({
    query,
    hasData: query.data !== undefined,
    rowCount: rows.length,
    hasFilters: search !== '' || status !== 'PENDING',
  });

  return (
    <OpsDataTable
      tableId="disputes-returns"
      caption={t('returns.title')}
      cardHeader={{ title: t('returns.title') }}
      columns={buildColumns(t, selectedId, linkTo)}
      rows={rows}
      rowKey={(row) => row.id}
      state={resolvedState.state}
      isRefetchError={resolvedState.isRefetchError}
      onRetry={() => {
        void query.refetch();
      }}
      pageSize={RTO_PAGE_SIZE}
      highlightedRowId={selectedId}
      toolbar={(columnsControl) => (
        <OpsTableToolbar
          searchValue={search}
          searchLabel={t('returns.search.label')}
          searchPlaceholder={t('returns.search.placeholder')}
          clearSearchLabel={t('cases.search.clear')}
          onSearchChange={onSearchChange}
          columnsControl={columnsControl}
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
      )}
      emptyState={
        <EmptyState
          isInline
          title={t('returns.empty.title')}
          description={t('returns.empty.description')}
        />
      }
      noResultsState={
        <EmptyState
          isInline
          title={t('returns.empty.noResults')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                onSearchChange('');
                onStatusChange('PENDING');
              }}
            >
              {t('cases.search.clear')}
            </Button>
          }
        />
      }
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
        meta === undefined ? null : (
          <OpsPagination
            page={meta.page}
            pageSize={RTO_PAGE_SIZE}
            total={meta.total}
            totalPages={meta.totalPages}
            summary={t('returns.pageSummary', { total: meta.total })}
            hideWhenSinglePage
            onPageChange={onPageChange}
          />
        )
      }
    />
  );
}
