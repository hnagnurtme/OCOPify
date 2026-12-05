import { useTranslation } from 'react-i18next';

import { useCertificationExpiries } from '@/features/admin-operations/api/use-certification-expiries';
import { buildCertificationColumns } from '@/features/admin-operations/components/certification-columns';
import { CertificationDetail } from '@/features/admin-operations/components/certification-detail';
import { CertificationFilters } from '@/features/admin-operations/components/certification-filters';
import { CertificationStats } from '@/features/admin-operations/components/certification-stats';
import { ExportCertificationsButton } from '@/features/admin-operations/components/export-certifications-button';
import { OperationsTabs } from '@/features/admin-operations/components/operations-tabs';
import { useFilterParams } from '@/features/admin-operations/hooks/use-filter-params';
import {
  DEFAULT_CERTIFICATION_WINDOW,
  toCertificationKind,
  toCertificationState,
  toCertificationWindow,
  type CertificationFilter,
} from '@/features/admin-operations/types';
import {
  OpsDataTable,
  OpsPagination,
  OpsTableToolbar,
  resolveTableState,
} from '@/shared/components';
import { Button, EmptyState, ErrorState, PageShell, Stack } from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

/**
 * "Giám sát chứng nhận hết hạn" (Figma `504:52367`, DR-0042 §7): KPI tiles, the
 * expired band, the watch list and the detail card of the selected row.
 */
export function AdminCertificationsPage() {
  const { t, i18n } = useTranslation('adminOperations');
  const { params, setParams, setFilter, linkTo, page, pageSize } = useFilterParams({
    defaults: { within: String(DEFAULT_CERTIFICATION_WINDOW) },
    dropOnChange: ['cert'],
  });

  const filter: CertificationFilter = {
    withinDays: toCertificationWindow(params.get('within')),
    kind: toCertificationKind(params.get('kind')),
    state: toCertificationState(params.get('state')),
    q: params.get('q') ?? undefined,
  };
  const selectedId = params.get('cert');

  const list = useCertificationExpiries({ ...filter, page, limit: pageSize });

  const rows = list.data?.items ?? [];
  const selected = rows.find((row) => row.id === selectedId);
  const isFiltered =
    filter.kind !== undefined ||
    filter.state !== undefined ||
    (filter.q ?? '') !== '' ||
    filter.withinDays !== DEFAULT_CERTIFICATION_WINDOW;

  const resolvedState = resolveTableState({
    query: list,
    hasData: list.data !== undefined,
    rowCount: rows.length,
    hasFilters: isFiltered,
  });

  return (
    <PageShell width="full">
      <OperationsTabs value="certifications">
        <Stack gap="loose">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-heading text-foreground font-semibold">
                {t('certifications.title')}
              </h2>
              <p className="text-muted-foreground text-body">{t('certifications.subtitle')}</p>
            </div>
            <ExportCertificationsButton filter={filter} />
          </div>

          <CertificationStats />

          <OpsDataTable
            tableId="admin-cert-expiries"
            caption={t('certifications.list.title')}
            cardHeader={{
              title: t('certifications.list.title'),
              subtitle: t('certifications.list.subtitle'),
            }}
            columns={buildCertificationColumns({ t, language: i18n.language, linkTo })}
            rows={rows}
            rowKey={(row) => row.id}
            state={resolvedState.state}
            isRefetchError={resolvedState.isRefetchError}
            onRetry={() => {
              void list.refetch();
            }}
            pageSize={pageSize}
            highlightedRowId={selectedId}
            emptyState={
              <EmptyState
                isInline
                title={t('certifications.empty.title')}
                description={t('certifications.empty.description')}
              />
            }
            noResultsState={
              <EmptyState
                isInline
                title={t('certifications.noResults.title')}
                description={t('certifications.noResults.description')}
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setParams(new URLSearchParams());
                    }}
                  >
                    {t('actions.clearFilters')}
                  </Button>
                }
              />
            }
            errorState={
              <ErrorState
                isInline
                title={t('certifications.error.title')}
                description={t('certifications.error.description')}
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      void list.refetch();
                    }}
                  >
                    {t('actions.retry')}
                  </Button>
                }
              />
            }
            toolbar={(columnsControl) => (
              <OpsTableToolbar
                searchValue={filter.q ?? ''}
                searchLabel={t('certifications.search.label')}
                searchPlaceholder={t('certifications.search.placeholder')}
                clearSearchLabel={t('actions.clearSearch')}
                onSearchChange={(value) => {
                  setFilter('q', value);
                }}
                filters={<CertificationFilters filter={filter} onChange={setFilter} />}
                columnsControl={columnsControl}
                onReload={() => {
                  void list.refetch();
                }}
                reloadLabel={t('actions.reload')}
                isReloading={list.isFetching}
              />
            )}
            footer={
              list.data === undefined ? null : (
                <OpsPagination
                  page={list.data.meta.page}
                  pageSize={pageSize}
                  total={list.data.meta.total}
                  totalPages={list.data.meta.totalPages}
                  summary={t('table.pageSummary', { total: list.data.meta.total })}
                  onPageChange={(next) => {
                    setFilter('page', String(next));
                  }}
                  onPageSizeChange={(nextSize) => {
                    setFilter(
                      'limit',
                      nextSize === DEFAULT_PAGE_SIZE ? undefined : String(nextSize),
                    );
                  }}
                />
              )
            }
          />

          {selected === undefined ? null : (
            <CertificationDetail
              row={selected}
              onClose={() => {
                const next = new URLSearchParams(params);
                next.delete('cert');
                setParams(next, { replace: true });
              }}
            />
          )}
        </Stack>
      </OperationsTabs>
    </PageShell>
  );
}
