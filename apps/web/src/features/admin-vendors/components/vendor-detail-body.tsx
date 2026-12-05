import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useProvinces } from '@/features/admin-vendors/api/use-provinces';
import { VendorProfileForm } from '@/features/admin-vendors/components/vendor-profile-form';
import { VendorStatusChip } from '@/features/admin-vendors/components/vendor-status-chip';
import { formatDateTime } from '@/features/admin-vendors/format';
import type { AdminVendor } from '@/features/admin-vendors/types';
import {
  Alert,
  Badge,
  Button,
  CanAction,
  RecordAddressField,
  RecordField,
  RecordFields,
  RecordSection,
  buttonVariants,
} from '@/shared/ui';

/** Province names as the catalogue and the application spell them differ in case and spacing. */
function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('vi') === b.trim().toLocaleLowerCase('vi');
}

export interface VendorDetailBodyProps {
  vendor: AdminVendor;
  onChangeOperation: (vendor: AdminVendor) => void;
  onChangeFeatured: (vendor: AdminVendor) => void;
}

/** The profile, status and edit form of one shop; shared by the side panel and the detail page. */
export function VendorDetailBody({
  vendor: current,
  onChangeOperation,
  onChangeFeatured,
}: VendorDetailBodyProps) {
  const { t, i18n } = useTranslation('adminVendors');
  const provinces = useProvinces();
  const language = i18n.language;

  const yesNo = (value: boolean) => (value ? t('panel.yes') : t('panel.no'));
  const entityType =
    current.entityType === null
      ? null
      : t(`entityType.${current.entityType}`, { defaultValue: current.entityType });

  const isLocationMismatch =
    current.location != null &&
    current.addressProvince !== null &&
    !sameName(current.location.provinceName, current.addressProvince);

  return (
    <div className="space-y-8">
      {/* 1. Header Nhận diện thương hiệu (Logo tròn + Ảnh bìa banner) */}
      <div className="border-border rounded-surface bg-muted/20 flex flex-col gap-6 border p-5 sm:flex-row sm:items-start">
        <div className="flex flex-col items-center gap-2 sm:items-start">
          <span className="text-muted-foreground text-caption font-medium">{t('panel.logo')}</span>
          {current.logo === null ? (
            <div className="border-border text-label text-muted-foreground rounded-pill flex size-24 items-center justify-center border border-dashed p-2 text-center">
              {t('panel.noPublicImage')}
            </div>
          ) : (
            <img
              src={current.logo.url}
              alt={current.logo.altText}
              className="border-border rounded-pill shadow-xs size-24 border object-cover"
            />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="space-y-1">
            <span className="text-muted-foreground text-caption font-medium">
              {t('panel.cover')}
            </span>
            {current.cover === null ? (
              <div className="border-border text-label text-muted-foreground rounded-surface flex h-28 w-full items-center justify-center border border-dashed">
                {t('panel.noPublicImage')}
              </div>
            ) : (
              <img
                src={current.cover.url}
                alt={current.cover.altText}
                className="border-border rounded-surface max-h-36 w-full border object-cover"
              />
            )}
          </div>
        </div>
      </div>

      {/* 2. Thanh hành động & Điều hướng nhanh */}
      <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b pb-4">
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
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/vendors/${current.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            <span>{t('panel.storefront')}</span>
          </a>
          <Link
            to={`/compliance/certifications?q=${encodeURIComponent(current.name)}`}
            className={buttonVariants({ variant: 'ghost', size: 'sm' })}
          >
            {t('panel.certificationsLink')}
          </Link>
          <Link to="/admin/operations" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            {t('panel.suspensionLink')}
          </Link>
        </div>
      </div>

      <p className="text-muted-foreground text-label">{t('panel.fromApplication')}</p>

      {/* 3. Khối thông tin hồ sơ theo chuẩn RecordSection & RecordFields */}
      <div className="space-y-6">
        <RecordSection index={1} heading={t('panel.sections.identity')}>
          <RecordFields className="sm:grid-cols-2 lg:grid-cols-4">
            <RecordField label={t('panel.name')}>{current.name}</RecordField>
            <RecordField label={t('panel.displayName')}>{current.displayName}</RecordField>
            <RecordField label={t('panel.slug')}>
              <span className="text-label font-mono">{current.slug}</span>
            </RecordField>
            <RecordField label={t('panel.entityType')}>{entityType}</RecordField>
          </RecordFields>
        </RecordSection>

        <RecordSection index={2} heading={t('panel.sections.legal')}>
          <RecordFields className="sm:grid-cols-2 lg:grid-cols-3">
            <RecordField label={t('panel.taxId')}>
              <span className="font-semibold tabular-nums">{current.taxId}</span>
            </RecordField>
            <RecordField label={t('panel.legalRepresentative')}>
              {current.legalRepresentativeName}
            </RecordField>
            <RecordField label={t('panel.hotline')}>
              <span className="tabular-nums">{current.hotline}</span>
            </RecordField>
          </RecordFields>
        </RecordSection>

        <RecordSection index={3} heading={t('panel.sections.address')}>
          {isLocationMismatch ? (
            <Alert tone="warning">
              <p>{t('panel.locationMismatch')}</p>
            </Alert>
          ) : null}
          <RecordFields>
            <RecordAddressField
              label={t('panel.sections.address')}
              detail={current.addressDetail}
              ward={current.addressWard}
              province={current.addressProvince}
            />
            {current.addressDistrict ? (
              <RecordField label={t('panel.addressDistrict')}>
                {current.addressDistrict}
              </RecordField>
            ) : null}
            <RecordField label={t('panel.location')} className="sm:col-span-2">
              {current.location === null
                ? t('panel.locationUnknown')
                : `${current.location.provinceName} · ${current.location.regionName}`}
            </RecordField>
          </RecordFields>
        </RecordSection>

        <RecordSection index={4} heading={t('panel.sections.operation')}>
          <RecordFields className="grid-cols-2 sm:grid-cols-4">
            <RecordField label={t('panel.operationalStatus')}>
              <VendorStatusChip status={current.operationalStatus} />
            </RecordField>
            <RecordField label={t('panel.isActive')}>
              <Badge tone={current.isActive ? 'success' : 'neutral'}>
                {yesNo(current.isActive)}
              </Badge>
            </RecordField>
            <RecordField label={t('panel.isFeatured')}>
              <Badge tone={current.isFeatured ? 'warning' : 'neutral'}>
                {yesNo(current.isFeatured)}
              </Badge>
            </RecordField>
            <RecordField label={t('panel.featuredSortOrder')}>
              <span className="tabular-nums">{current.featuredSortOrder}</span>
            </RecordField>
          </RecordFields>
        </RecordSection>

        <RecordSection index={5} heading={t('panel.sections.time')}>
          <RecordFields className="grid-cols-1 sm:grid-cols-2">
            <RecordField label={t('panel.createdAt')}>
              <span className="tabular-nums">{formatDateTime(language, current.createdAt)}</span>
            </RecordField>
            <RecordField label={t('panel.updatedAt')}>
              <span className="tabular-nums">{formatDateTime(language, current.updatedAt)}</span>
            </RecordField>
          </RecordFields>
        </RecordSection>
      </div>

      {/* 4. Form chỉnh sửa hồ sơ gian hàng */}
      <div className="border-border border-t pt-6">
        <VendorProfileForm
          key={`${current.id}:${current.updatedAt}`}
          vendor={current}
          provinces={provinces.data}
        />
      </div>
    </div>
  );
}
