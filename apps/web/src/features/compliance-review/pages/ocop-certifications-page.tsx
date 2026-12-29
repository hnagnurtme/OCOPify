import { Eye, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';

import {
  OCOP_CERTIFICATION_STATES,
  useOcopCertifications,
  type OcopCertificationRow,
} from '@/features/compliance-review/api/use-ocop-certifications';
import { AdminVendorCertificationsPanel } from '@/features/vendor-ops';
import {
  OpsDataTable,
  OpsPagination,
  OpsStatusBadge,
  OpsTableToolbar,
  RowActions,
  resolveTableState,
  type OpsTableColumn,
} from '@/shared/components';
import { parseTablePageSize } from '@/shared/hooks';
import {
  Badge,
  Button,
  CodeCell,
  DateTimeCell,
  EmptyCell,
  IdentityCell,
  PageHeader,
  PageShell,
  Select,
  Tabs,
  TextCell,
  buttonVariants,
  type BadgeTone,
} from '@/shared/ui';

const DEFAULT_PAGE_SIZE = 20;

const COMPLIANCE_CERT_TABS = ['ocop', 'facility'] as const;
type ComplianceCertTab = (typeof COMPLIANCE_CERT_TABS)[number];

function isComplianceCertTab(value: string | null): value is ComplianceCertTab {
  return COMPLIANCE_CERT_TABS.some((candidate) => candidate === value);
}

const STATE_TONES = {
  VALID: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRED: 'danger',
} as const satisfies Record<OcopCertificationRow['validityState'], BadgeTone>;

function OcopProductCertificatesPanel() {
  const { t, i18n } = useTranslation('compliance');
  const [params, setParams] = useSearchParams();

  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const pageSize = parseTablePageSize(params.get('limit'), DEFAULT_PAGE_SIZE);
  const search = params.get('q') ?? '';
  const stateParam = params.get('state');
  const state = OCOP_CERTIFICATION_STATES.find((candidate) => candidate === stateParam);

  const certifications = useOcopCertifications({
    page,
    limit: pageSize,
    q: search,
    state,
  });

  const setParam = (key: string, value: string | undefined): void => {
    const next = new URLSearchParams(params);
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const rows = certifications.data?.items ?? [];
  const hasFilters = search !== '' || state !== undefined;
  const resolvedState = resolveTableState({
    query: certifications,
    hasData: certifications.data !== undefined,
    rowCount: rows.length,
    hasFilters,
  });

  const columns: readonly OpsTableColumn<OcopCertificationRow>[] = [
    {
      id: 'certificateNumber',
      header: t('certifications.columns.certificateNumber'),
      kind: 'code',
      priority: 2,
      cell: (row) => <CodeCell value={row.certificateNumber} />,
    },
    {
      id: 'product',
      header: t('certifications.columns.product'),
      kind: 'identity',
      width: 'fill',
      hideable: false,
      cell: (row) =>
        row.product === null ? (
          <EmptyCell />
        ) : (
          <IdentityCell to={`/admin/products/${row.product.id}`} primary={row.product.name} />
        ),
    },
    {
      id: 'vendor',
      header: t('certifications.columns.vendor'),
      priority: 2,
      cell: (row) => <TextCell value={row.vendorName} />,
    },
    {
      id: 'stars',
      header: t('certifications.columns.stars'),
      kind: 'badge',
      cell: (row) =>
        row.product === null ? (
          <EmptyCell />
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
      cell: (row) => (
        <DateTimeCell value={new Date(row.expiresAt).toLocaleDateString(i18n.language)} />
      ),
    },
    {
      id: 'state',
      header: t('certifications.columns.state'),
      kind: 'status',
      hideable: false,
      cell: (row) => (
        <OpsStatusBadge
          variant={row.validityState === 'EXPIRED' ? 'solid' : 'status'}
          tone={STATE_TONES[row.validityState]}
          label={t(`certifications.states.${row.validityState}`)}
        />
      ),
    },
    {
      id: 'actions',
      header: t('certifications.columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <RowActions
          actions={[
            {
              key: 'view',
              label: t('certifications.view'),
              icon: Eye,
              hidden: row.product === null,
              to: row.product === null ? undefined : `/admin/products/${row.product.id}`,
            },
          ]}
        />
      ),
    },
  ];

  return (
    <OpsDataTable
      tableId="compliance-ocop-certs"
      caption={t('certifications.tabs.ocop')}
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      state={resolvedState.state}
      isRefetchError={resolvedState.isRefetchError}
      onRetry={() => {
        void certifications.refetch();
      }}
      pageSize={pageSize}
      emptyLabel={t('certifications.empty')}
      noResultsState={{
        onClearFilters: () => {
          setParams(new URLSearchParams());
        },
      }}
      toolbar={(columnsControl) => (
        <OpsTableToolbar
          searchValue={search}
          searchLabel={t('certifications.searchLabel')}
          searchPlaceholder={t('certifications.searchPlaceholder')}
          clearSearchLabel={t('clearSearch')}
          onSearchChange={(value) => {
            setParam('q', value);
          }}
          columnsControl={columnsControl}
          onReload={() => {
            void certifications.refetch();
          }}
          reloadLabel={t('reload')}
          isReloading={certifications.isFetching}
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
      )}
      footer={
        certifications.data === undefined ? null : (
          <OpsPagination
            page={certifications.data.meta.page}
            pageSize={pageSize}
            total={certifications.data.meta.total}
            totalPages={certifications.data.meta.totalPages}
            summary={t('pageSummary', { total: certifications.data.meta.total })}
            onPageChange={(next) => {
              setParam('page', String(next));
            }}
            onPageSizeChange={(nextSize) => {
              setParam('limit', nextSize === DEFAULT_PAGE_SIZE ? undefined : String(nextSize));
            }}
          />
        )
      }
    />
  );
}

/**
 * "Quản lý chứng nhận" — `/compliance/certifications` (Figma `226:15709`,
 * DR-0044 §5, DR-0062).
 *
 * Mirrors `/vendor/certifications` by grouping the two compliance certificate
 * queues under one sidebar destination with URL-synced tabs:
 * - `ocop` (`Chứng nhận sản phẩm OCOP`): every current product OCOP star certificate,
 *   soonest to lapse first, plus renewal review link.
 * - `facility` (`Giấy phép cơ sở HTX`): cooperative facility licences (ATTP,
 *   VietGAP, Organic, ...) awaiting verification or revocation.
 */
export function OcopCertificationsPage() {
  const { t } = useTranslation('compliance');
  const [params, setParams] = useSearchParams();

  const tabParam = params.get('tab');
  const activeTab: ComplianceCertTab = isComplianceCertTab(tabParam) ? tabParam : 'ocop';

  function onTabChange(nextValue: string): void {
    const next = new URLSearchParams();
    if (nextValue === 'facility') {
      next.set('tab', 'facility');
    }
    setParams(next, { replace: true });
  }

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          subtitle={t('certifications.subtitle')}
          actions={
            activeTab === 'ocop' ? (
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
            ) : undefined
          }
        />
      }
    >
      <Tabs
        label={t('certifications.tabsLabel')}
        value={activeTab}
        options={[
          { value: 'ocop', label: t('certifications.tabs.ocop') },
          { value: 'facility', label: t('certifications.tabs.facility') },
        ]}
        onValueChange={onTabChange}
      >
        {activeTab === 'ocop' ? (
          <OcopProductCertificatesPanel />
        ) : (
          <AdminVendorCertificationsPanel />
        )}
      </Tabs>
    </PageShell>
  );
}
