import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { useAdminVendor } from '@/features/admin-vendors/api/use-admin-vendors';
import { FeaturedModal } from '@/features/admin-vendors/components/featured-modal';
import { OperationModal } from '@/features/admin-vendors/components/operation-modal';
import { VendorDetailBody } from '@/features/admin-vendors/components/vendor-detail-body';
import { VendorStatusChip } from '@/features/admin-vendors/components/vendor-status-chip';
import type { AdminVendor } from '@/features/admin-vendors/types';
import { isNotFoundError } from '@/features/admin-vendors/vendor-errors';
import { VendorDashboardOverview } from '@/features/vendor-dashboard';
import { cn } from '@/lib/utils';
import { Button, Card, ErrorState, PageHeader, PageShell, Skeleton, TEXT_LINK } from '@/shared/ui';

type VendorDialog =
  { kind: 'operation'; vendor: AdminVendor } | { kind: 'featured'; vendor: AdminVendor };

/**
 * `/admin/vendors/:vendorId` (DR-0051): one shop as a full page instead of a
 * side panel. The top is the shop's own overview, read-only, fed from the
 * `admin/vendors/:id/*` endpoints; under it, the profile and the actions the
 * panel used to hold.
 */
export function AdminVendorDetailPage() {
  const { t } = useTranslation('adminVendors');
  const { vendorId } = useParams<{ vendorId: string }>();
  const navigate = useNavigate();
  const query = useAdminVendor(vendorId);
  const [dialog, setDialog] = useState<VendorDialog | null>(null);
  const vendor = query.data;

  const back = (
    <Link to="/admin/vendors" className={cn(TEXT_LINK, 'text-label')}>
      {t('detailPage.back')}
    </Link>
  );

  return (
    <PageShell
      width="full"
      header={
        <PageHeader
          title={vendor === undefined ? t('panel.title') : (vendor.displayName ?? vendor.name)}
          {...(vendor === undefined ? {} : { subtitle: vendor.slug })}
          {...(vendor === undefined
            ? {}
            : { titleAdornment: <VendorStatusChip status={vendor.operationalStatus} /> })}
          actions={back}
        />
      }
    >
      {query.isPending ? (
        <div role="status" aria-busy="true" className="space-y-3">
          <span className="sr-only">{t('panel.loading')}</span>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : query.isError || vendor === undefined ? (
        <ErrorState
          isInline
          title={isNotFoundError(query.error) ? t('panel.notFound') : t('panel.loadFailed')}
          action={
            isNotFoundError(query.error) ? (
              <Button
                variant="outline"
                onClick={() => {
                  void navigate('/admin/vendors');
                }}
              >
                {t('detailPage.back')}
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  void query.refetch();
                }}
              >
                {t('actions.retry')}
              </Button>
            )
          }
        />
      ) : (
        <>
          <VendorDashboardOverview vendorId={vendor.id} />
          <Card className="p-6">
            <VendorDetailBody
              vendor={vendor}
              onChangeOperation={(current) => {
                setDialog({ kind: 'operation', vendor: current });
              }}
              onChangeFeatured={(current) => {
                setDialog({ kind: 'featured', vendor: current });
              }}
            />
          </Card>
        </>
      )}

      {dialog?.kind === 'operation' ? (
        <OperationModal
          vendor={dialog.vendor}
          onClose={() => {
            setDialog(null);
          }}
          onFixProfile={() => {
            setDialog(null);
          }}
        />
      ) : null}
      {dialog?.kind === 'featured' ? (
        <FeaturedModal
          vendor={dialog.vendor}
          onClose={() => {
            setDialog(null);
          }}
        />
      ) : null}
    </PageShell>
  );
}
