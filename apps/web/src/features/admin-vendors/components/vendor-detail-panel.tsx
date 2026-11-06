import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useAdminVendor } from '@/features/admin-vendors/api/use-admin-vendors';
import { useProvinces } from '@/features/admin-vendors/api/use-provinces';
import { VendorProfileForm } from '@/features/admin-vendors/components/vendor-profile-form';
import { VendorStatusChip } from '@/features/admin-vendors/components/vendor-status-chip';
import { formatDateTime } from '@/features/admin-vendors/format';
import type { AdminVendor } from '@/features/admin-vendors/types';
import { isNotFoundError } from '@/features/admin-vendors/vendor-errors';
import { EMPTY_VALUE } from '@/lib/i18n/format';
import { cn } from '@/lib/utils';
import {
  Alert,
  Button,
  CanAction,
  DataList,
  ErrorState,
  SidePanel,
  Skeleton,
  TEXT_LINK,
  type DataListEntry,
} from '@/shared/ui';

export interface VendorDetailPanelProps {
  vendorId: string;
  onClose: () => void;
  onChangeOperation: (vendor: AdminVendor) => void;
  onChangeFeatured: (vendor: AdminVendor) => void;
}

/** Province names as the catalogue and the application spell them differ in case and spacing. */
function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi');
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-foreground text-body font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function ReadOnlyImage({ label, image }: { label: string; image: AdminVendor['logo'] }) {
  const { t } = useTranslation('adminVendors');
  return (
    <figure className="space-y-1">
      <figcaption className="text-muted-foreground text-caption">{label}</figcaption>
      {image === null ? (
        <p className="bg-muted text-muted-foreground text-label rounded-inner p-3">
          {t('panel.noPublicImage')}
        </p>
      ) : (
        <img
          src={image.url}
          alt={image.altText}
          className="rounded-inner bg-muted max-h-32 w-full object-cover"
        />
      )}
    </figure>
  );
}

/**
 * The side panel behind `?vendor=<uuid>` (plan/03 §5.4). It has its own query:
 * the three actions answer with a fresh detail, and a panel fed from the table
 * row would show old data until the list refetched.
 *
 * Read-only on purpose: the nine fields that come from the approved
 * application have no endpoint that edits them, and logo/cover are not editable
 * from here (Q-V6). Only the profile form below writes.
 */
export function VendorDetailPanel({
  vendorId,
  onClose,
  onChangeOperation,
  onChangeFeatured,
}: VendorDetailPanelProps) {
  const { t, i18n } = useTranslation('adminVendors');
  const query = useAdminVendor(vendorId);
  const provinces = useProvinces();
  const vendor = query.data;
  const language = i18n.language;

  const yesNo = (value: boolean) => (value ? t('panel.yes') : t('panel.no'));
  const entityType =
    vendor?.entityType === null || vendor === undefined
      ? null
      : t(`entityType.${vendor.entityType}`, { defaultValue: vendor.entityType });

  const isLocationMismatch =
    vendor?.location != null &&
    vendor.addressProvince !== null &&
    !sameName(vendor.location.provinceName, vendor.addressProvince);

  function renderBody(current: AdminVendor) {
    const identity: DataListEntry[] = [
      { id: 'name', label: t('panel.name'), value: current.name },
      { id: 'displayName', label: t('panel.displayName'), value: current.displayName },
      { id: 'slug', label: t('panel.slug'), value: current.slug },
      { id: 'entityType', label: t('panel.entityType'), value: entityType },
    ];
    const legal: DataListEntry[] = [
      { id: 'taxId', label: t('panel.taxId'), value: current.taxId },
      { id: 'rep', label: t('panel.legalRepresentative'), value: current.legalRepresentativeName },
      { id: 'hotline', label: t('panel.hotline'), value: current.hotline },
    ];
    const address: DataListEntry[] = [
      { id: 'province', label: t('panel.addressProvince'), value: current.addressProvince },
      { id: 'ward', label: t('panel.addressWard'), value: current.addressWard },
      { id: 'detail', label: t('panel.addressDetail'), value: current.addressDetail },
      // Still in the response and still a column, though addresses are two-level now (DR-0002).
      ...(current.addressDistrict === null
        ? []
        : [{ id: 'district', label: t('panel.addressDistrict'), value: current.addressDistrict }]),
      {
        id: 'location',
        label: t('panel.location'),
        value:
          current.location === null
            ? t('panel.locationUnknown')
            : `${current.location.provinceName} · ${current.location.regionName}`,
      },
    ];
    const operation: DataListEntry[] = [
      {
        id: 'status',
        label: t('panel.operationalStatus'),
        value: <VendorStatusChip status={current.operationalStatus} />,
      },
      { id: 'active', label: t('panel.isActive'), value: yesNo(current.isActive) },
      { id: 'featured', label: t('panel.isFeatured'), value: yesNo(current.isFeatured) },
      {
        id: 'order',
        label: t('panel.featuredSortOrder'),
        value: String(current.featuredSortOrder),
      },
    ];
    const time: DataListEntry[] = [
      {
        id: 'created',
        label: t('panel.createdAt'),
        value: formatDateTime(language, current.createdAt),
      },
      {
        id: 'updated',
        label: t('panel.updatedAt'),
        value: formatDateTime(language, current.updatedAt),
      },
    ];

    return (
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <ReadOnlyImage label={t('panel.logo')} image={current.logo} />
          <ReadOnlyImage label={t('panel.cover')} image={current.cover} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CanAction I="manage" a="Vendor">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onChangeOperation(current);
              }}
            >
              {t('actions.changeOperation')}
            </Button>
          </CanAction>
          <CanAction I="manage" a="Vendor">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                onChangeFeatured(current);
              }}
            >
              {t('actions.changeFeatured')}
            </Button>
          </CanAction>
          <a
            href={`/vendors/${current.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(TEXT_LINK, 'text-label')}
          >
            {t('panel.storefront')}
          </a>
          {/* Suspension lives in `/admin/operations` (DR-0041, Q32); not rebuilt here. */}
          <Link to="/admin/operations" className={cn(TEXT_LINK, 'text-label')}>
            {t('panel.suspensionLink')}
          </Link>
        </div>

        <p className="text-muted-foreground text-label">{t('panel.fromApplication')}</p>

        <Section title={t('panel.sections.identity')}>
          <DataList entries={identity} fallback={EMPTY_VALUE} />
        </Section>
        <Section title={t('panel.sections.legal')}>
          <DataList entries={legal} fallback={EMPTY_VALUE} />
        </Section>
        <Section title={t('panel.sections.address')}>
          {isLocationMismatch ? (
            <Alert tone="warning">
              <p>{t('panel.locationMismatch')}</p>
            </Alert>
          ) : null}
          <DataList entries={address} fallback={EMPTY_VALUE} />
        </Section>
        <Section title={t('panel.sections.operation')}>
          <DataList entries={operation} fallback={EMPTY_VALUE} />
        </Section>
        <Section title={t('panel.sections.time')}>
          <DataList entries={time} fallback={EMPTY_VALUE} />
        </Section>

        {/* Re-keyed on `updatedAt`: a successful save drops the draft. */}
        <VendorProfileForm
          key={`${current.id}:${current.updatedAt}`}
          vendor={current}
          provinces={provinces.data}
        />
      </div>
    );
  }

  return (
    <SidePanel
      title={vendor === undefined ? t('panel.title') : (vendor.displayName ?? vendor.name)}
      {...(vendor === undefined ? {} : { description: vendor.slug })}
      closeLabel={t('actions.close')}
      width="lg"
      onClose={onClose}
    >
      {query.isPending ? (
        <div role="status" aria-busy="true" className="space-y-3">
          <span className="sr-only">{t('panel.loading')}</span>
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : query.isError || vendor === undefined ? (
        <ErrorState
          isInline
          title={isNotFoundError(query.error) ? t('panel.notFound') : t('panel.loadFailed')}
          action={
            isNotFoundError(query.error) ? (
              <Button variant="outline" onClick={onClose}>
                {t('panel.clearSelection')}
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
        renderBody(vendor)
      )}
    </SidePanel>
  );
}
