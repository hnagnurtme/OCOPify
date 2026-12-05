import { Ban, Check, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';

import {
  useAdminCertifications,
  useRevokeCertification,
  useVerifyCertification,
} from '@/features/vendor-ops/api/use-certifications';
import { formatDate } from '@/features/vendor-ops/format';
import {
  ADMIN_CERTIFICATION_TABS,
  type AdminCertificationTab,
  type CertificationStatus,
  type VendorCertification,
} from '@/features/vendor-ops/types';
import { useAbility } from '@/lib/auth';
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
  DateTimeCell,
  Dialog,
  EmptyState,
  ErrorState,
  IdentityCell,
  PageHeader,
  PageShell,
  Stack,
  Tabs,
  TextCell,
  Textarea,
  useToast,
  type BadgeTone,
} from '@/shared/ui';

const PAGE_SIZE = 20;

const STATUS_TONE: Record<CertificationStatus, BadgeTone> = {
  DRAFT: 'neutral',
  PENDING: 'warning',
  VERIFIED: 'success',
  REJECTED: 'danger',
  REVOKED: 'danger',
};

interface RefusalFormValues {
  rejectionReason: string;
}

/**
 * Cooperative facility licence review queue (`/compliance/certifications?tab=facility`),
 * built on `OpsDataTable` + `RowActions` with confirmation before approving and
 * reason dialog before rejecting/revoking.
 */
export function AdminVendorCertificationsPanel() {
  const { t, i18n } = useTranslation('vendorOps');
  const ability = useAbility();
  const canOpenAdminVendor = ability.can('manage', 'all');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [refusing, setRefusing] = useState<VendorCertification | null>(null);

  const rawStatus = params.get('status') ?? params.get('tab');
  const statusTab: AdminCertificationTab =
    ADMIN_CERTIFICATION_TABS.find((candidate) => candidate === rawStatus) ?? 'PENDING';
  const page = Math.max(1, Number(params.get('page') ?? '1'));

  const certifications = useAdminCertifications(statusTab, page);
  const verify = useVerifyCertification();
  const revoke = useRevokeCertification();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RefusalFormValues>({ defaultValues: { rejectionReason: '' } });

  const rows = certifications.data?.items ?? [];

  function setStatusFilter(nextStatus: string | undefined): void {
    const next = new URLSearchParams(params);
    if (ADMIN_CERTIFICATION_TABS.some((candidate) => candidate === next.get('tab'))) {
      next.delete('tab');
    }
    if (nextStatus === undefined) next.delete('status');
    else next.set('status', nextStatus);
    next.delete('page');
    setParams(next);
  }

  function setPageParam(nextPage: number): void {
    const next = new URLSearchParams(params);
    if (nextPage <= 1) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next);
  }

  async function onApprove(id: string): Promise<void> {
    try {
      await verify.mutateAsync(id);
      showToast({ type: 'success', message: t('adminCertifications.toast.approved') });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : t('common.loadFailed');
      showToast({ type: 'error', message });
    }
  }

  function onRefuse(values: RefusalFormValues): void {
    if (refusing === null) return;
    const wasVerified = refusing.status === 'VERIFIED';

    revoke.mutate(
      { id: refusing.id, rejectionReason: values.rejectionReason.trim() },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: wasVerified
              ? t('adminCertifications.toast.revoked')
              : t('adminCertifications.toast.rejected'),
          });
          setRefusing(null);
          reset();
        },
        onError: (error) => {
          showToast({ type: 'error', message: error.message });
        },
      },
    );
  }

  const columns: OpsTableColumn<VendorCertification>[] = [
    {
      id: 'vendorName',
      header: t('adminCertifications.columns.vendor'),
      kind: 'identity',
      hideable: false,
      cell: (row) =>
        canOpenAdminVendor ? (
          <IdentityCell
            to={`/admin/vendors/${row.vendorId}`}
            primary={row.vendorName ?? '—'}
            secondary={row.certificateNumber}
          />
        ) : (
          <TextCell value={row.vendorName} secondary={row.certificateNumber} />
        ),
    },
    {
      id: 'certificationType',
      header: t('adminCertifications.columns.type'),
      cell: (row) => <TextCell value={t(`certifications.type.${row.certificationType}`)} />,
    },
    {
      id: 'issuingAuthority',
      header: t('adminCertifications.columns.authority'),
      priority: 2,
      cell: (row) => <TextCell value={row.issuingAuthority} />,
    },
    {
      id: 'expiresAt',
      header: t('adminCertifications.columns.expiresAt'),
      kind: 'datetime',
      cell: (row) => <DateTimeCell value={formatDate(i18n.language, row.expiresAt)} />,
    },
    {
      id: 'status',
      header: t('adminCertifications.columns.status'),
      kind: 'status',
      cell: (row) => (
        <OpsStatusBadge
          tone={STATUS_TONE[row.status]}
          label={t(`certifications.status.${row.status}`)}
        />
      ),
    },
    {
      id: 'actions',
      header: t('adminCertifications.columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <RowActions
          maxInline={3}
          actions={[
            {
              key: 'document',
              label: t('adminCertifications.actions.review'),
              icon: ExternalLink,
              hidden: row.documentUrl === null,
              externalHref: row.documentUrl ?? undefined,
            },
            {
              key: 'approve',
              label: t('adminCertifications.actions.approve'),
              icon: Check,
              tone: 'primary',
              hidden: row.status !== 'PENDING',
              confirm: {
                title: t('adminCertifications.actions.approve'),
                message: `${row.vendorName ?? '—'} — ${row.certificateNumber}`,
              },
              onClick: () => onApprove(row.id),
            },
            {
              key: 'refuse',
              label:
                row.status === 'VERIFIED'
                  ? t('adminCertifications.actions.revoke')
                  : t('adminCertifications.actions.reject'),
              icon: Ban,
              tone: 'danger',
              hidden: row.status !== 'PENDING' && row.status !== 'VERIFIED',
              onClick: () => {
                setRefusing(row);
              },
            },
          ]}
        />
      ),
    },
  ];

  const resolvedState = resolveTableState({
    query: certifications,
    hasData: certifications.data !== undefined,
    rowCount: rows.length,
    hasFilters: statusTab !== 'PENDING',
  });

  const meta = certifications.data?.meta;

  return (
    <>
      <Tabs
        label={t('adminCertifications.tabsLabel')}
        value={statusTab}
        options={ADMIN_CERTIFICATION_TABS.map((candidate) => ({
          value: candidate,
          label: t(`adminCertifications.tabs.${candidate}`),
        }))}
        onValueChange={(value) => {
          setStatusFilter(value === 'PENDING' ? undefined : value);
        }}
      >
        <OpsDataTable
          tableId="compliance-facility-certs"
          caption={t('adminCertifications.tableCaption')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.id}
          state={resolvedState.state}
          isRefetchError={resolvedState.isRefetchError}
          onRetry={() => {
            void certifications.refetch();
          }}
          pageSize={PAGE_SIZE}
          toolbar={(columnsControl) => (
            <OpsTableToolbar
              columnsControl={columnsControl}
              onReload={() => {
                void certifications.refetch();
              }}
              isReloading={certifications.isFetching}
            />
          )}
          emptyState={<EmptyState isInline title={t('adminCertifications.empty')} />}
          noResultsState={{
            title: t('adminCertifications.empty'),
            onClearFilters: () => {
              setStatusFilter(undefined);
            },
          }}
          errorState={
            <ErrorState
              isInline
              title={t('common.loadFailed')}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    void certifications.refetch();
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
                pageSize={PAGE_SIZE}
                total={meta.total}
                totalPages={meta.totalPages}
                summary={t('common.pageSummary', { total: meta.total })}
                hideWhenSinglePage
                onPageChange={setPageParam}
              />
            )
          }
        />
      </Tabs>

      {refusing === null ? null : (
        <Dialog
          title={
            refusing.status === 'VERIFIED'
              ? t('adminCertifications.rejectDialog.revokeTitle')
              : t('adminCertifications.rejectDialog.title')
          }
          closeLabel={t('adminCertifications.actions.close')}
          onClose={() => {
            setRefusing(null);
            reset();
          }}
        >
          <form
            noValidate
            onSubmit={(event) => {
              void handleSubmit(onRefuse)(event);
            }}
          >
            <Stack gap="normal">
              <Textarea
                label={t('adminCertifications.rejectDialog.reason')}
                placeholder={t('adminCertifications.rejectDialog.reasonPlaceholder')}
                rows={4}
                error={errors.rejectionReason?.message}
                {...register('rejectionReason', {
                  required: t('adminCertifications.rejectDialog.reasonRequired'),
                })}
              />

              <Stack direction="row" gap="snug">
                <Button
                  variant="outline"
                  onClick={() => {
                    setRefusing(null);
                    reset();
                  }}
                >
                  {t('adminCertifications.rejectDialog.cancel')}
                </Button>
                <Button type="submit" isLoading={revoke.isPending}>
                  {t('adminCertifications.rejectDialog.confirm')}
                </Button>
              </Stack>
            </Stack>
          </form>
        </Dialog>
      )}
    </>
  );
}

/** Standalone page wrapper preserved for backwards compatibility. */
export function AdminVendorCertificationsPage() {
  const { t } = useTranslation('vendorOps');

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={t('adminCertifications.title')}
          subtitle={t('adminCertifications.subtitle')}
        />
      }
    >
      <AdminVendorCertificationsPanel />
    </PageShell>
  );
}
