import { useTranslation } from 'react-i18next';

import { useCertificationExpiries } from '@/features/admin-operations/api/use-certification-expiries';
import { buildCertificationColumns } from '@/features/admin-operations/components/certification-columns';
import { CertificationDetail } from '@/features/admin-operations/components/certification-detail';
import { CertificationFilters } from '@/features/admin-operations/components/certification-filters';
import { CertificationStats } from '@/features/admin-operations/components/certification-stats';
import { ExportCertificationsButton } from '@/features/admin-operations/components/export-certifications-button';
import { OperationsTabs } from '@/features/admin-operations/components/operations-tabs';
import { tableStateOf, useFilterParams } from '@/features/admin-operations/hooks/use-filter-params';
import {
  DEFAULT_CERTIFICATION_WINDOW,
  toCertificationKind,
  toCertificationState,
  toCertificationWindow,
  type CertificationFilter,
} from '@/features/admin-operations/types';
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  Pagination,
  Stack,
  TableToolbar,
} from '@/shared/ui';

const PAGE_SIZE = 20;

/**
 * "Giám sát chứng nhận hết hạn" (Figma `504:52367`, DR-0042 §7): KPI tiles, the
 * expired band, the watch list and the detail card of the selected row.
 *
 * Window, kind, state, search, page and the selected certificate live in the
 * URL (rule 04 §C3). "Xuất danh sách" walks the same endpoint with the same
 * filters and writes the CSV in the browser (plan/09 §3.7).
 */
export function AdminCertificationsPage() {
  const { t, i18n } = useTranslation('adminOperations');
  const { params, setParams, setFilter, linkTo, page } = useFilterParams({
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

  const list = useCertificationExpiries({ ...filter, page, limit: PAGE_SIZE });

  const rows = list.data?.items ?? [];
  const selected = rows.find((row) => row.id === selectedId);
  const isFiltered =
    filter.kind !== undefined ||
    filter.state !== undefined ||
    (filter.q ?? '') !== '' ||
    filter.withinDays !== DEFAULT_CERTIFICATION_WINDOW;

  const state = tableStateOf(list, rows.length, isFiltered);

  return (
    <div className="p-4 sm:p-6">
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

          <section aria-labelledby="certification-list-heading" className="space-y-4">
            <div>
              <h2
                id="certification-list-heading"
                className="text-heading text-foreground font-semibold"
              >
                {t('certifications.list.title')}
              </h2>
              <p className="text-muted-foreground text-body">{t('certifications.list.subtitle')}</p>
            </div>

            <DataTable
              caption={t('certifications.list.title')}
              columns={buildCertificationColumns({ t, language: i18n.language, linkTo })}
              rows={rows}
              rowKey={(row) => row.id}
              state={state}
              pageSize={PAGE_SIZE}
              rowClassName={(row) => (row.id === selectedId ? 'bg-selected' : undefined)}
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
              toolbar={
                <TableToolbar
                  searchValue={filter.q ?? ''}
                  searchLabel={t('certifications.search.label')}
                  searchPlaceholder={t('certifications.search.placeholder')}
                  clearSearchLabel={t('actions.clearSearch')}
                  onSearchChange={(value) => {
                    setFilter('q', value);
                  }}
                  filters={<CertificationFilters filter={filter} onChange={setFilter} />}
                  onReload={() => {
                    void list.refetch();
                  }}
                  reloadLabel={t('actions.reload')}
                  isReloading={list.isFetching}
                />
              }
              footer={
                list.data === undefined ? null : (
                  <Pagination
                    page={list.data.meta.page}
                    totalPages={list.data.meta.totalPages}
                    summary={t('table.pageSummary', { total: list.data.meta.total })}
                    previousLabel={t('table.previous')}
                    nextLabel={t('table.next')}
                    onPageChange={(next) => {
                      setFilter('page', String(next));
                    }}
                  />
                )
              }
            />
          </section>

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
    </div>
  );
}
