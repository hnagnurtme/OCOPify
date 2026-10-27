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
  type VendorCertification,
} from '@/features/vendor-ops/types';
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Stack,
  Tabs,
  TextCell,
  Textarea,
  useToast,
  type DataTableColumn,
  type DataTableState,
} from '@/shared/ui';

const PAGE_SIZE = 20;

interface RefusalFormValues {
  rejectionReason: string;
}

/**
 * The platform's queue for cooperative certificates.
 *
 * Approving is one click because the evidence is on screen; refusing always
 * asks for a reason, because "hồ sơ bị trả" with no reason is a dead end for
 * the cooperative that has to fix it (plan/07 §3.2).
 *
 * One endpoint covers both refusals: a certificate still waiting goes back as
 * `REJECTED`, one already in force is `REVOKED`. The server picks from the
 * status it finds, so this screen never has to.
 */
export function AdminVendorCertificationsPage() {
  const { t, i18n } = useTranslation('vendorOps');
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [refusing, setRefusing] = useState<VendorCertification | null>(null);

  const tab: AdminCertificationTab =
    ADMIN_CERTIFICATION_TABS.find((candidate) => candidate === params.get('tab')) ?? 'PENDING';
  const page = Math.max(1, Number(params.get('page') ?? '1'));

  const certifications = useAdminCertifications(tab, page);
  const verify = useVerifyCertification();
  const revoke = useRevokeCertification();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RefusalFormValues>({ defaultValues: { rejectionReason: '' } });

  const rows = certifications.data?.items ?? [];

  function setParam(key: string, value: string | undefined): void {
    const next = new URLSearchParams(params);
    if (value === undefined) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  function onApprove(id: string): void {
    verify.mutate(id, {
      onSuccess: () => {
        showToast({ type: 'success', message: t('adminCertifications.toast.approved') });
      },
      onError: (error) => {
        showToast({ type: 'error', message: error.message });
      },
    });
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

  const columns: DataTableColumn<VendorCertification>[] = [
    {
      id: 'vendorName',
      header: t('adminCertifications.columns.vendor'),
      kind: 'identity',
      hideable: false,
      cell: (row) => <TextCell value={row.vendorName} secondary={row.certificateNumber} />,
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
      cell: (row) => <TextCell value={formatDate(i18n.language, row.expiresAt)} />,
    },
    {
      id: 'status',
      header: t('adminCertifications.columns.status'),
      cell: (row) => (
        <Badge tone={row.status === 'VERIFIED' ? 'success' : 'neutral'}>
          {t(`certifications.status.${row.status}`)}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: t('adminCertifications.columns.actions'),
      kind: 'actions',
      hideable: false,
      cell: (row) => (
        <Stack direction="row" gap="snug">
          {row.documentUrl === null ? null : (
            <a
              href={row.documentUrl}
              target="_blank"
              rel="noreferrer"
              className="text-primary text-label underline"
            >
              {t('adminCertifications.actions.review')}
            </a>
          )}
          {row.status === 'PENDING' ? (
            <Button
              size="sm"
              onClick={() => {
                onApprove(row.id);
              }}
            >
              {t('adminCertifications.actions.approve')}
            </Button>
          ) : null}
          {row.status === 'PENDING' || row.status === 'VERIFIED' ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setRefusing(row);
              }}
            >
              {row.status === 'VERIFIED'
                ? t('adminCertifications.actions.revoke')
                : t('adminCertifications.actions.reject')}
            </Button>
          ) : null}
        </Stack>
      ),
    },
  ];

  const state: DataTableState = certifications.isError
    ? 'error'
    : certifications.isPending
      ? 'loading'
      : certifications.isFetching
        ? 'reloading'
        : rows.length === 0
          ? 'empty'
          : 'ready';

  const meta = certifications.data?.meta;

  return (
    <div className="p-4 sm:p-6">
      <Stack gap="loose">
        <PageHeader
          title={t('adminCertifications.title')}
          subtitle={t('adminCertifications.subtitle')}
        />

        <Tabs
          label={t('adminCertifications.tabsLabel')}
          value={tab}
          options={ADMIN_CERTIFICATION_TABS.map((candidate) => ({
            value: candidate,
            label: t(`adminCertifications.tabs.${candidate}`),
          }))}
          onValueChange={(value) => {
            setParam('tab', value === 'PENDING' ? undefined : value);
          }}
        >
          <DataTable
            caption={t('adminCertifications.tableCaption')}
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            state={state}
            pageSize={PAGE_SIZE}
            emptyState={<EmptyState isInline title={t('adminCertifications.empty')} />}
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
              meta === undefined || meta.totalPages <= 1 ? null : (
                <Pagination
                  page={meta.page}
                  totalPages={meta.totalPages}
                  summary={t('common.pageSummary', { total: meta.total })}
                  previousLabel={t('common.previous')}
                  nextLabel={t('common.next')}
                  onPageChange={(next) => {
                    setParam('page', String(next));
                  }}
                />
              )
            }
          />
        </Tabs>
      </Stack>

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
    </div>
  );
}
