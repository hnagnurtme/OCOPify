import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useOcopCertifications } from '@/features/vendor-ops/api/use-ocop-certifications';
import { OcopHiddenProductsCard } from '@/features/vendor-ops/components/ocop/ocop-hidden-products-card';
import { OcopMetrics } from '@/features/vendor-ops/components/ocop/ocop-metrics';
import { OcopReminderCard } from '@/features/vendor-ops/components/ocop/ocop-reminder-card';
import { OcopRenewalCard } from '@/features/vendor-ops/components/ocop/ocop-renewal-card';
import { daysUntil } from '@/features/vendor-ops/components/ocop/ocop-status';
import { OcopTable } from '@/features/vendor-ops/components/ocop/ocop-table';
import { Alert, Button, EmptyState, PageLoader } from '@/shared/ui';

/**
 * "Quản lý chứng nhận OCOP", Figma `497:42506` (DR-0054).
 *
 * The star certificates of the shop's products: the counters, the table, and
 * beside it the renewal form, the 90/60/30 countdown and the hidden products.
 * A certificate in the table is a current, verified one; a renewal that was
 * submitted is not a row but a state of the certificate it replaces.
 */
export function OcopCertificationsPanel() {
  const { t } = useTranslation('vendorOps');
  const certifications = useOcopCertifications();
  const [pickedId, setPickedId] = useState<string | undefined>(undefined);
  // One reading of the clock per render, so every card agrees on "today".
  const [now] = useState(() => new Date());

  if (certifications.isPending) return <PageLoader />;
  if (certifications.isError) {
    return (
      <Alert tone="danger">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>{t('common.loadFailed')}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void certifications.refetch();
            }}
          >
            {t('common.retry')}
          </Button>
        </div>
      </Alert>
    );
  }

  const { items, stats } = certifications.data;
  const current = items.filter((row) => row.isCurrent);
  const renewals = items.filter(
    (row) =>
      !row.isCurrent &&
      row.renewsCertificationId !== null &&
      (row.status === 'PENDING' || row.status === 'NEED_INFO'),
  );

  if (current.length === 0 && renewals.length === 0) {
    return <EmptyState title={t('ocop.empty.title')} description={t('ocop.empty.description')} />;
  }

  // Nothing picked: the one that is closest to its date, which `sortBy=expiresAt` put first.
  const selected = current.find((row) => row.id === pickedId) ?? current[0];
  const openRenewal =
    selected === undefined
      ? undefined
      : renewals.find((row) => row.renewsCertificationId === selected.id);
  const hiddenNames = current
    .filter((row) => daysUntil(row.expiresAt, now) <= 0)
    .map((row) => row.productName);
  const warned = current.filter((row) => daysUntil(row.expiresAt, now) <= 30);

  return (
    <div className="flex flex-col gap-5">
      {warned.length === 0 ? null : (
        <Alert tone="warning">{t('ocop.banner', { count: warned.length })}</Alert>
      )}

      <OcopMetrics stats={stats} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <OcopTable
            rows={current}
            now={now}
            selectedId={selected?.id}
            isReloading={certifications.isFetching}
            onReload={() => {
              void certifications.refetch();
            }}
            onRenew={setPickedId}
          />
          {selected === undefined ? null : (
            <OcopRenewalCard key={selected.id} certification={selected} openRenewal={openRenewal} />
          )}
        </div>

        <div className="flex flex-col gap-4">
          {selected === undefined ? null : (
            <OcopReminderCard expiresAt={selected.expiresAt} now={now} />
          )}
          <OcopHiddenProductsCard productNames={hiddenNames} />
        </div>
      </div>
    </div>
  );
}
