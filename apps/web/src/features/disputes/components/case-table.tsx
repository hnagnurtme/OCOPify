import type { UseQueryResult } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { Eye } from 'lucide-react';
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
  EmptyState,
  ErrorState,
  Select,
  TEXT_LINK,
  TextCell,
  type BadgeTone,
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
): OpsTableColumn<DisputeCase>[] {
  return [
    {
      id: 'subOrder',
      header: t('cases.columns.subOrder'),
      kind: 'identity',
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
      cell: (row) => <TextCell value={row.customer.fullName} />,
    },
    {
      id: 'vendor',
      header: t('cases.columns.vendor'),
      cell: (row) => <TextCell value={row.vendor.name} />,
    },
    {
      id: 'amount',
      header: t('cases.columns.amount'),
      kind: 'number',
      cell: (row) => (
        <span className="text-destructive font-medium tabular-nums">
          {formatAmount(language, row.claimedAmountMinor)}
        </span>
      ),
    },
    {
      id: 'reason',
      header: t('cases.columns.reason'),
      priority: 2,
      cell: (row) => <TextCell value={t(`cases.reason.${row.reasonCode}`)} />,
    },
    {
      id: 'status',
      header: t('cases.columns.status'),
      kind: 'status',
      cell: (row) => (
        <OpsStatusBadge
          variant={row.status === 'PENDING' ? 'solid' : 'status'}
          tone={DISPUTE_STATUS_TONE[row.status]}
          label={t(`cases.status.${row.status}`)}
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
              label: `${t('cases.columns.subOrder')} ${row.subOrder.code}`,
              icon: Eye,
              to: linkToCase(row.id),
            },
          ]}
        />
      ),
    },
  ];
}

function isDisputeStatus(value: string): value is DisputeStatus {
  return (DISPUTE_STATUSES as readonly string[]).includes(value);
}

/**
 * "Danh sách Ticket Khiếu nại" (Figma `397:19330`), unified onto a single
 * `OpsDataTable` card (`cardHeader` instead of nested `<Card>`, `highlightedRowId`
 * in `bg-selected`, sticky right `RowActions`).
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

  const resolvedState = resolveTableState({
    query,
    hasData: query.data !== undefined,
    rowCount: rows.length,
    hasFilters: search !== '',
  });

  return (
    <OpsDataTable
      tableId="disputes-cases"
      caption={t('cases.title')}
      cardHeader={{ title: t('cases.title') }}
      columns={buildColumns(t, i18n.language, selectedId, linkToCase)}
      rows={rows}
      rowKey={(row) => row.id}
      state={resolvedState.state}
      isRefetchError={resolvedState.isRefetchError}
      onRetry={() => {
        void query.refetch();
      }}
      pageSize={CASE_PAGE_SIZE}
      highlightedRowId={selectedId}
      toolbar={(columnsControl) => (
        <OpsTableToolbar
          searchValue={search}
          searchLabel={t('cases.search.label')}
          searchPlaceholder={t('cases.search.placeholder')}
          clearSearchLabel={t('cases.search.clear')}
          onSearchChange={onSearchChange}
          columnsControl={columnsControl}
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
      )}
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
      noResultsState={
        <EmptyState
          isInline
          title={t('cases.empty.noResults')}
          action={
            <Button
              variant="outline"
              onClick={() => {
                onSearchChange('');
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
        meta === undefined ? null : (
          <OpsPagination
            page={meta.page}
            pageSize={CASE_PAGE_SIZE}
            total={meta.total}
            totalPages={meta.totalPages}
            summary={t('cases.pageSummary', { total: meta.total })}
            hideWhenSinglePage
            onPageChange={onPageChange}
          />
        )
      }
    />
  );
}
