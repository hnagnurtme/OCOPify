import { Eye, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  useRunTaxValidation,
  useTaxIssues,
  useTaxReport,
  useTaxSummary,
} from '@/features/finance/api/use-tax';
import { messageOf } from '@/features/finance/components/error-message';
import {
  ResolveTaxIssueDialog,
  TaxExportDialog,
  TaxVendorDialog,
} from '@/features/finance/components/tax-dialogs';
import { formatAmount, formatCount, formatDateTime, formatMoney } from '@/features/finance/format';
import { useFilterParams } from '@/features/finance/hooks/use-filter-params';
import {
  TAX_ISSUE_FIELDS,
  TAX_ISSUE_STATUSES,
  isQuarter,
  quarterOf,
  recentQuarters,
  type TaxIssue,
  type TaxIssueField,
  type TaxIssueStatus,
  type TaxReportRow,
} from '@/features/finance/model';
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
  Alert,
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  PageShell,
  Select,
  Stack,
  StatTile,
  Tabs,
  TextCell,
  useToast,
} from '@/shared/ui';

const QUARTER_CHOICES = 6;

function toIssueStatus(value: string | null): TaxIssueStatus | undefined {
  return TAX_ISSUE_STATUSES.find((status) => status === value);
}

function toIssueField(value: string | null): TaxIssueField | undefined {
  return TAX_ISSUE_FIELDS.find((field) => field === value);
}

/**
 * "Kê khai thuế" — `/finance/tax` (Figma `287:11690`, step 4e) and
 * "Kiểm tra dữ liệu báo cáo thuế" (`504:51341`) as its second tab. The
 * quarter, tab, filters and page live in the URL (rule 04 §C3).
 */
export function FinanceTaxPage() {
  const { t, i18n } = useTranslation('finance');
  const filters = useFilterParams();
  const quarters = useMemo(() => recentQuarters(new Date(), QUARTER_CHOICES), []);
  const quarterParam = filters.params.get('quarter');
  const quarter = isQuarter(quarterParam) ? quarterParam : quarterOf(new Date());
  const tab = filters.params.get('tab') === 'issues' ? 'issues' : 'report';
  const summary = useTaxSummary(quarter);
  const [isExporting, setIsExporting] = useState(false);
  const money = (value: number) => formatMoney(i18n.language, value);

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          subtitle={t('tax.subtitle')}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Select
                size="sm"
                aria-label={t('tax.quarterLabel')}
                value={quarter}
                options={quarters.map((value) => ({
                  value,
                  label: t('tax.quarterOption', { quarter: value }),
                }))}
                onChange={(event) => {
                  filters.setFilter('quarter', event.target.value);
                }}
              />
              <Button
                size="sm"
                onClick={() => {
                  setIsExporting(true);
                }}
              >
                {t('tax.export.open')}
              </Button>
            </div>
          }
        />
      }
    >
      <Stack gap="loose">
        {summary.isError ? (
          <Alert tone="danger">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{t('tax.summary.loadFailed')}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void summary.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            </div>
          </Alert>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              label={t('tax.summary.vendors')}
              value={formatCount(i18n.language, summary.data?.totals.vendorCount ?? 0)}
              isLoading={summary.isPending}
            />
            <StatTile
              label={t('tax.summary.revenue')}
              value={money(summary.data?.totals.revenueMinor ?? 0)}
              isLoading={summary.isPending}
            />
            <StatTile
              label={t('tax.summary.withheld')}
              value={money(
                (summary.data?.totals.vatWithheldMinor ?? 0) +
                  (summary.data?.totals.pitWithheldMinor ?? 0),
              )}
              hint={
                summary.data === undefined
                  ? undefined
                  : t('tax.summary.withheldHint', {
                      vat: money(summary.data.totals.vatWithheldMinor),
                      pit: money(summary.data.totals.pitWithheldMinor),
                    })
              }
              isLoading={summary.isPending}
            />
            <StatTile
              label={t('tax.summary.withErrors')}
              value={formatCount(i18n.language, summary.data?.totals.vendorsWithErrors ?? 0)}
              isLoading={summary.isPending}
            />
          </div>
        )}

        <Tabs
          label={t('tax.tabs.label')}
          value={tab}
          options={[
            { value: 'report', label: t('tax.tabs.report') },
            { value: 'issues', label: t('tax.tabs.issues') },
          ]}
          onValueChange={(next) => {
            const params = new URLSearchParams();
            params.set('quarter', quarter);
            if (next === 'issues') params.set('tab', 'issues');
            filters.setParams(params);
          }}
        >
          {tab === 'report' ? (
            <TaxReportPanel quarter={quarter} filters={filters} />
          ) : (
            <TaxIssuesPanel quarter={quarter} filters={filters} />
          )}
        </Tabs>
      </Stack>

      {isExporting ? (
        <TaxExportDialog
          quarter={quarter}
          summary={summary.data}
          onClose={() => {
            setIsExporting(false);
          }}
        />
      ) : null}
    </PageShell>
  );
}

function TaxReportPanel({
  quarter,
  filters,
}: {
  quarter: string;
  filters: ReturnType<typeof useFilterParams>;
}) {
  const { t, i18n } = useTranslation('finance');
  const search = filters.params.get('q') ?? '';
  const report = useTaxReport({
    quarter,
    page: filters.page,
    limit: filters.pageSize,
    ...(search === '' ? {} : { q: search }),
  });
  const [vendorId, setVendorId] = useState<string | null>(null);
  const rows = report.data?.items ?? [];
  const amount = (value: number) => formatAmount(i18n.language, value);

  const columns: readonly OpsTableColumn<TaxReportRow>[] = [
    {
      id: 'vendor',
      header: t('tax.columns.vendor'),
      width: 'fill',
      hideable: false,
      cell: (row) => (
        <TextCell
          value={row.vendorName}
          secondary={
            row.entityType === null
              ? null
              : t(`tax.entityType.${row.entityType}`, { defaultValue: row.entityType })
          }
        />
      ),
    },
    {
      id: 'taxId',
      header: t('tax.columns.taxId'),
      kind: 'code',
      cell: (row) => <TextCell value={row.taxId ?? t('tax.vendor.missing')} />,
    },
    {
      id: 'revenue',
      header: t('tax.columns.revenue'),
      kind: 'number',
      cell: (row) => (
        <TextCell
          value={amount(row.revenueMinor)}
          secondary={t('tax.columns.orders', { count: row.orderCount })}
        />
      ),
    },
    {
      id: 'vat',
      header: t('tax.columns.vat'),
      kind: 'number',
      priority: 2,
      cell: (row) => <span className="tabular-nums">{amount(row.vatWithheldMinor)}</span>,
    },
    {
      id: 'pit',
      header: t('tax.columns.pit'),
      kind: 'number',
      priority: 2,
      cell: (row) => <span className="tabular-nums">{amount(row.pitWithheldMinor)}</span>,
    },
    {
      id: 'data',
      header: t('tax.columns.data'),
      kind: 'status',
      cell: (row) =>
        row.openIssueCount === 0 ? (
          <OpsStatusBadge tone="success" label={t('tax.data.ok')} />
        ) : (
          <OpsStatusBadge
            variant={row.openErrorCount > 0 ? 'solid' : 'status'}
            tone={row.openErrorCount > 0 ? 'danger' : 'warning'}
            label={t('tax.data.issues', { count: row.openIssueCount })}
          />
        ),
    },
    {
      id: 'actions',
      header: t('tax.columns.actions'),
      kind: 'actions',
      width: 'xs',
      sticky: 'right',
      hideable: false,
      cell: (row) => (
        <RowActions
          actions={[
            {
              key: 'detail',
              label: t('tax.columns.detail'),
              icon: Eye,
              onClick: () => {
                setVendorId(row.vendorId);
              },
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <OpsDataTable
        tableId="finance-tax-report"
        caption={t('tax.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.vendorId}
        {...resolveTableState({
          query: report,
          hasData: report.data !== undefined,
          rowCount: rows.length,
          hasFilters: search !== '',
        })}
        pageSize={filters.pageSize}
        onRetry={() => {
          void report.refetch();
        }}
        emptyState={
          <EmptyState
            isInline
            title={t('tax.empty.title')}
            description={t('tax.empty.description')}
          />
        }
        noResultsState={
          <EmptyState
            isInline
            title={t('table.noResults')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  filters.setFilter('q', undefined);
                }}
              >
                {t('table.clearFilters')}
              </Button>
            }
          />
        }
        errorState={
          <ErrorState
            isInline
            title={t('tax.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void report.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            searchValue={search}
            searchLabel={t('tax.search.label')}
            searchPlaceholder={t('tax.search.placeholder')}
            clearSearchLabel={t('table.clearSearch')}
            onSearchChange={(value) => {
              filters.setFilter('q', value);
            }}
            columnsControl={columnsControl}
            onReload={() => {
              void report.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={report.isFetching}
          />
        )}
        footer={
          report.data === undefined ? null : (
            <OpsPagination
              page={report.data.meta.page}
              totalPages={report.data.meta.totalPages}
              total={report.data.meta.total}
              pageSize={filters.pageSize}
              summary={t('table.pageSummary', { total: report.data.meta.total })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={(next) => {
                filters.setFilter('page', String(next));
              }}
              onPageSizeChange={(size) => {
                filters.setFilter('pageSize', String(size));
              }}
            />
          )
        }
      />
      {vendorId === null ? null : (
        <TaxVendorDialog
          vendorId={vendorId}
          quarter={quarter}
          onClose={() => {
            setVendorId(null);
          }}
        />
      )}
    </>
  );
}

function TaxIssuesPanel({
  quarter,
  filters,
}: {
  quarter: string;
  filters: ReturnType<typeof useFilterParams>;
}) {
  const { t, i18n } = useTranslation('finance');
  const { showToast } = useToast();
  const status = toIssueStatus(filters.params.get('status')) ?? 'OPEN';
  const field = toIssueField(filters.params.get('field'));
  const isFiltered = field !== undefined || status !== 'OPEN';
  const issues = useTaxIssues({
    quarter,
    page: filters.page,
    limit: filters.pageSize,
    status,
    ...(field === undefined ? {} : { field }),
  });
  const run = useRunTaxValidation();
  const [resolving, setResolving] = useState<TaxIssue | null>(null);
  const rows = issues.data?.items ?? [];

  const clearIssueFilters = () => {
    const next = new URLSearchParams();
    next.set('quarter', quarter);
    next.set('tab', 'issues');
    filters.setParams(next);
  };

  const columns: readonly OpsTableColumn<TaxIssue>[] = [
    {
      id: 'vendor',
      header: t('tax.issues.columns.vendor'),
      width: 'fill',
      hideable: false,
      cell: (row) => <TextCell value={row.vendor.name} secondary={t(`tax.field.${row.field}`)} />,
    },
    {
      id: 'detail',
      header: t('tax.issues.columns.detail'),
      width: 'lg',
      cell: (row) => (
        <TextCell value={row.detail ?? row.issueCode} secondary={row.resolutionNote} />
      ),
    },
    {
      id: 'severity',
      header: t('tax.issues.columns.severity'),
      kind: 'status',
      cell: (row) => (
        <OpsStatusBadge
          variant={row.severity === 'ERROR' ? 'solid' : 'status'}
          tone={row.severity === 'ERROR' ? 'danger' : 'warning'}
          label={t(`tax.severity.${row.severity}`)}
        />
      ),
    },
    {
      id: 'detectedAt',
      header: t('tax.issues.columns.detectedAt'),
      kind: 'datetime',
      priority: 2,
      cell: (row) => <TextCell value={formatDateTime(i18n.language, row.detectedAt)} />,
    },
    {
      id: 'actions',
      header: t('tax.columns.actions'),
      kind: 'actions',
      width: 'xs',
      sticky: 'right',
      hideable: false,
      cell: (row) =>
        row.status === 'OPEN' ? (
          <RowActions
            actions={[
              {
                key: 'resolve',
                label: t('tax.issues.resolve'),
                icon: Wrench,
                onClick: () => {
                  setResolving(row);
                },
              },
            ]}
          />
        ) : (
          <OpsStatusBadge tone="neutral" label={t(`tax.issueStatus.${row.status}`)} />
        ),
    },
  ];

  return (
    <>
      <OpsDataTable
        tableId="finance-tax-issues"
        caption={t('tax.issues.caption')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        {...resolveTableState({
          query: issues,
          hasData: issues.data !== undefined,
          rowCount: rows.length,
          hasFilters: isFiltered,
        })}
        pageSize={filters.pageSize}
        onRetry={() => {
          void issues.refetch();
        }}
        emptyState={
          <EmptyState
            isInline
            title={t('tax.issues.empty.title')}
            description={t('tax.issues.empty.description')}
          />
        }
        noResultsState={
          <EmptyState
            isInline
            title={t('table.noResults')}
            action={
              <Button variant="outline" onClick={clearIssueFilters}>
                {t('table.clearFilters')}
              </Button>
            }
          />
        }
        errorState={
          <ErrorState
            isInline
            title={t('tax.issues.loadFailed')}
            action={
              <Button
                variant="outline"
                onClick={() => {
                  void issues.refetch();
                }}
              >
                {t('common.retry')}
              </Button>
            }
          />
        }
        toolbar={(columnsControl) => (
          <OpsTableToolbar
            filters={
              <>
                <Select
                  size="sm"
                  aria-label={t('tax.issues.statusLabel')}
                  className="sm:w-44"
                  value={status}
                  options={TAX_ISSUE_STATUSES.map((value) => ({
                    value,
                    label: t(`tax.issueStatus.${value}`),
                  }))}
                  onChange={(event) => {
                    filters.setFilter('status', event.target.value);
                  }}
                />
                <Select
                  size="sm"
                  aria-label={t('tax.issues.fieldLabel')}
                  className="sm:w-48"
                  value={field ?? ''}
                  options={[
                    { value: '', label: t('tax.issues.allFields') },
                    ...TAX_ISSUE_FIELDS.map((value) => ({ value, label: t(`tax.field.${value}`) })),
                  ]}
                  onChange={(event) => {
                    filters.setFilter('field', event.target.value);
                  }}
                />
              </>
            }
            actions={
              <Button
                size="sm"
                isLoading={run.isPending}
                onClick={() => {
                  run.mutate(quarter, {
                    onSuccess: (result) => {
                      showToast({
                        type: 'success',
                        message: t('tax.issues.runDone', {
                          checked: result.checkedVendorCount,
                          found: result.newIssueCount,
                          resolved: result.resolvedIssueCount,
                        }),
                      });
                    },
                  });
                }}
              >
                {t('tax.issues.run')}
              </Button>
            }
            columnsControl={columnsControl}
            onReload={() => {
              void issues.refetch();
            }}
            reloadLabel={t('table.reload')}
            isReloading={issues.isFetching}
          />
        )}
        footer={
          issues.data === undefined ? null : (
            <OpsPagination
              page={issues.data.meta.page}
              totalPages={issues.data.meta.totalPages}
              total={issues.data.meta.total}
              pageSize={filters.pageSize}
              summary={t('table.pageSummary', { total: issues.data.meta.total })}
              previousLabel={t('table.previous')}
              nextLabel={t('table.next')}
              onPageChange={(next) => {
                filters.setFilter('page', String(next));
              }}
              onPageSizeChange={(size) => {
                filters.setFilter('pageSize', String(size));
              }}
            />
          )
        }
      />
      {run.isError ? (
        <Alert tone="danger">{messageOf(run.error, t('tax.issues.runFailed'))}</Alert>
      ) : null}
      {resolving === null ? null : (
        <ResolveTaxIssueDialog
          issue={resolving}
          onClose={() => {
            setResolving(null);
          }}
        />
      )}
    </>
  );
}
