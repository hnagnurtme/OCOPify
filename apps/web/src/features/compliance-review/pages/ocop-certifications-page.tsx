import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import {
  OCOP_CERTIFICATION_STATES,
  useOcopCertifications,
  type OcopCertificationRow,
} from '@/features/compliance-review/api/use-ocop-certifications';
import {
  ActionsCell,
  Badge,
  Button,
  DataTable,
  PageHeader,
  PageShell,
  Pagination,
  Select,
  TableToolbar,
  buttonVariants,
  type BadgeTone,
  type DataTableColumn,
} from '@/shared/ui';

const PAGE_SIZE = 20;

const STATE_TONES = {
  VALID: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRED: 'danger',
} as const satisfies Record<OcopCertificationRow['validityState'], BadgeTone>;

/**
 * "Quản lý Chứng nhận OCOP" — `/compliance/certifications`, Figma `226:15709`
 * (plan/10 §2.1, DR-0044 §5).
 *
 * Product OCOP certificates lapsing within twelve months, expired first. Search,
 * state and page live in the URL (rule 04 §C3).
 *
 * "Thêm thủ công" is drawn but disabled: creating a certificate needs a
 * `documentAssetId`, and the admin file store (`admin/media`) still asks
 * `manage all`. TODO(plan10-1a-admin-media).
 */
export function OcopCertificationsPage() {
  const { t, i18n } = useTranslation('compliance');
  const [params, setParams] = useSearchParams();

  const page = Number(params.get('page') ?? '1');
  const search = params.get('q') ?? '';
  const stateParam = params.get('state');
  const state = OCOP_CERTIFICATION_STATES.find((candidate) => candidate === stateParam);

  const { data, isPending, isFetching, isError, refetch } = useOcopCertifications({
    page,
    limit: PAGE_SIZE,
    q: search,
    state,
  });

  const setParam = (key: string, value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const columns: readonly DataTableColumn<OcopCertificationRow>[] = [
    {
      id: 'certificateNumber',
      header: t('certifications.columns.certificateNumber'),
      priority: 2,
      cell: (row) => <span className="text-muted-foreground">{row.certificateNumber}</span>,
    },
    {
      id: 'product',
      header: t('certifications.columns.product'),
      width: 'fill',
      hideable: false,
      cell: (row) => row.product?.name ?? '—',
    },
    {
      id: 'vendor',
      header: t('certifications.columns.vendor'),
      priority: 2,
      cell: (row) => row.vendorName,
    },
    {
      id: 'stars',
      header: t('certifications.columns.stars'),
      cell: (row) =>
        row.product === null ? (
          '—'
        ) : (
          <Badge tone="warning">
            {t('certifications.stars', { count: row.product.starRating })}
          </Badge>
        ),
    },
    {
      id: 'expiresAt',
      header: t('certifications.columns.expiresAt'),
      kind: 'datetime',
      cell: (row) => new Date(row.expiresAt).toLocaleDateString(i18n.language),
    },
    {
      id: 'state',
      header: t('certifications.columns.state'),
      hideable: false,
      cell: (row) => (
        <Badge tone={STATE_TONES[row.validityState]}>
          {t(`certifications.states.${row.validityState}`)}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: t('certifications.columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) =>
        row.product === null ? null : (
          <ActionsCell>
            <Link
              to={`/admin/products/${row.product.id}`}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {t('certifications.view')}
            </Link>
          </ActionsCell>
        ),
    },
  ];

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          subtitle={t('certifications.subtitle')}
          actions={
            <div className="flex flex-col items-end gap-1">
              <div className="flex flex-wrap justify-end gap-2">
                <Link
                  className={buttonVariants({ variant: 'outline' })}
                  to="/compliance/certifications/renewals"
                >
                  {t('renewals.openLink')}
                </Link>
                <Button disabled aria-describedby="add-certification-blocked">
                  <Plus className="size-4" aria-hidden="true" />
                  {t('certifications.addManual')}
                </Button>
              </div>
              <p
                id="add-certification-blocked"
                className="text-caption text-muted-foreground max-w-xs text-right"
              >
                {t('certifications.addManualBlocked')}
              </p>
            </div>
          }
        />
      }
    >
      <DataTable
        caption={t('certifications.title')}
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
        emptyLabel={t('certifications.empty')}
        toolbar={
          <TableToolbar
            searchValue={search}
            searchLabel={t('certifications.searchLabel')}
            searchPlaceholder={t('certifications.searchPlaceholder')}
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
                aria-label={t('certifications.columns.state')}
                value={state ?? ''}
                placeholder={t('certifications.allStates')}
                options={OCOP_CERTIFICATION_STATES.map((candidate) => ({
                  value: candidate,
                  label: t(`certifications.filters.${candidate}`),
                }))}
                onChange={(event) => {
                  setParam('state', event.target.value);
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
    </PageShell>
  );
}
