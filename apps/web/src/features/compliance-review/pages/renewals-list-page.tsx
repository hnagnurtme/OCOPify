import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import {
  RENEWAL_KINDS,
  RENEWAL_STATUSES,
  useRenewals,
  type RenewalListItem,
} from '@/features/compliance-review/api/use-renewals';
import { RemainingDaysBadge } from '@/features/compliance-review/components/remaining-days-badge';
import {
  Badge,
  DataTable,
  PageHeader,
  PageShell,
  Pagination,
  Select,
  TableToolbar,
  buttonVariants,
  type DataTableColumn,
} from '@/shared/ui';

const PAGE_SIZE = 20;

/**
 * Renewal queue — `/compliance/certifications/renewals` (plan/10 4b, Q49,
 * DR-0044 §7). Figma draws only the review of one renewal (`504:50694`); this
 * list is how the reviewer reaches it, the soonest-lapsing certificate first.
 * Under "Quản lý chứng nhận" in the sidebar (plan/10 §5.2).
 */
export function RenewalsListPage() {
  const { t, i18n } = useTranslation('compliance');
  const [params, setParams] = useSearchParams();

  const page = Number(params.get('page') ?? '1');
  const status = RENEWAL_STATUSES.find((candidate) => candidate === params.get('status'));
  const kind = RENEWAL_KINDS.find((candidate) => candidate === params.get('kind'));
  const { data, isPending, isFetching, isError, refetch } = useRenewals({
    page,
    limit: PAGE_SIZE,
    status,
    kind,
  });

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const columns: readonly DataTableColumn<RenewalListItem>[] = [
    {
      id: 'product',
      header: t('renewals.columns.product'),
      width: 'fill',
      hideable: false,
      cell: (row) => (
        <Link
          className="text-primary hover:underline"
          to={`/compliance/certifications/renewals/${row.id}`}
        >
          {row.product.name}
        </Link>
      ),
    },
    {
      id: 'kind',
      header: t('renewals.columns.kind'),
      cell: (row) => (
        <Badge tone={row.kind === 'NEW' ? 'info' : 'neutral'}>
          {t(`renewals.kinds.${row.kind}`)}
        </Badge>
      ),
    },
    {
      id: 'vendor',
      header: t('renewals.columns.vendor'),
      priority: 2,
      cell: (row) => row.vendor.name,
    },
    {
      id: 'certificateNumber',
      header: t('renewals.columns.certificateNumber'),
      priority: 3,
      cell: (row) => <span className="text-muted-foreground">{row.certificateNumber}</span>,
    },
    {
      id: 'stars',
      header: t('renewals.columns.stars'),
      priority: 2,
      cell: (row) => (
        <Badge tone="warning">{t('certifications.stars', { count: row.starRating })}</Badge>
      ),
    },
    {
      id: 'previousExpiresAt',
      header: t('renewals.columns.previousExpiresAt'),
      cell: (row) =>
        row.previous === null || row.daysUntilPreviousExpiry === null ? (
          <span
            className="text-muted-foreground"
            title={row.kind === 'NEW' ? t('renewals.noPrevious') : undefined}
          >
            {row.kind === 'NEW' ? t('renewals.noPreviousShort') : '—'}
          </span>
        ) : (
          <div className="flex flex-col items-start gap-1">
            <span className="tabular-nums">
              {new Date(row.previous.expiresAt).toLocaleDateString(i18n.language)}
            </span>
            <RemainingDaysBadge days={row.daysUntilPreviousExpiry} />
          </div>
        ),
    },
    {
      id: 'status',
      header: t('renewals.columns.status'),
      cell: (row) => (
        <Badge tone={row.status === 'PENDING' ? 'success' : 'warning'}>
          {row.kind === 'NEW' && row.status === 'PENDING'
            ? t('renewals.newStatusPending')
            : t(`renewals.statuses.${row.status}`)}
        </Badge>
      ),
    },
    {
      id: 'action',
      header: t('renewals.columns.action'),
      hideable: false,
      cell: (row) => (
        <Link
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
          to={`/compliance/certifications/renewals/${row.id}`}
        >
          {t('renewals.review')}
        </Link>
      ),
    },
  ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('renewals.title')}
          subtitle={t('renewals.subtitle')}
          actions={
            <Link
              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
              to="/compliance/certifications"
            >
              {t('certifications.title')}
            </Link>
          }
        />
      }
    >
      <DataTable
        caption={t('renewals.title')}
        columns={columns}
        rows={data?.items ?? []}
        rowKey={(row) => row.id}
        {...(isError
          ? { state: 'error' as const }
          : isPending
            ? { state: 'loading' as const }
            : isFetching
              ? { state: 'reloading' as const }
              : {})}
        pageSize={PAGE_SIZE}
        emptyLabel={t('renewals.empty')}
        toolbar={
          <TableToolbar
            onReload={() => {
              void refetch();
            }}
            reloadLabel={t('reload')}
            isReloading={isFetching}
            filters={
              <>
                <Select
                  size="sm"
                  aria-label={t('renewals.columns.kind')}
                  value={kind ?? ''}
                  placeholder={t('renewals.allKinds')}
                  options={RENEWAL_KINDS.map((candidate) => ({
                    value: candidate,
                    label: t(`renewals.kinds.${candidate}`),
                  }))}
                  onChange={(event) => {
                    setParam('kind', event.target.value);
                  }}
                />
                <Select
                  size="sm"
                  aria-label={t('renewals.columns.status')}
                  value={status ?? ''}
                  placeholder={t('renewals.allStatuses')}
                  options={RENEWAL_STATUSES.map((candidate) => ({
                    value: candidate,
                    label: t(`renewals.statuses.${candidate}`),
                  }))}
                  onChange={(event) => {
                    setParam('status', event.target.value);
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
    </PageShell>
  );
}
