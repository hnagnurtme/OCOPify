import { useTranslation } from 'react-i18next';

import type { DocumentType } from '@repo/shared-types';

import type { VendorApplication } from '@/features/vendor-onboarding/types';
import { Alert, CheckboxField, Input, Select, Stack, type SelectOption } from '@/shared/ui';

import { DocumentSlot, type LocalFiles } from './document-slot';
import { StepSection } from './step-section';

export interface StorefrontStepValues {
  brandName: string;
  hotline: string;
  hotlineZaloEnabled: boolean;
  pickupAddressProvince: string;
  pickupAddressWard: string;
  pickupAddressDetail: string;
  bankCode: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
}

export interface StorefrontStepProps {
  values: StorefrontStepValues;
  errors: Partial<Record<keyof StorefrontStepValues, string>>;
  isReadOnly: boolean;
  application: VendorApplication | null;
  provinces: readonly SelectOption[];
  isLoadingProvinces: boolean;
  /** The wards of the chosen province; disabled until there is one. */
  wards: { options: readonly SelectOption[]; isPending: boolean; isEnabled: boolean };
  banks: readonly SelectOption[];
  /** True when the holder name matches neither the legal name nor the rep. */
  hasHolderMismatch: boolean;
  onChange: <K extends keyof StorefrontStepValues>(
    field: K,
    value: StorefrontStepValues[K],
  ) => void;
  /** Files picked in this session, by document type: preview and pending state. */
  localFiles?: LocalFiles | undefined;
  onUpload: (file: File, documentType: DocumentType) => void;
}

/**
 * Step 4: how the storefront trades and where its money goes.
 *
 * Three groups, and the order matters: identity is what a shopper sees,
 * operations is what a courier needs, and the payout account is what gets the
 * cooperative paid. Putting the bank first makes the form feel like a payment
 * screen.
 */
export function StorefrontStep({
  values,
  errors,
  isReadOnly,
  application,
  provinces,
  isLoadingProvinces,
  wards,
  banks,
  hasHolderMismatch,
  onChange,
  localFiles,
  onUpload,
}: StorefrontStepProps) {
  const { t } = useTranslation('vendorOnboarding');

  return (
    <Stack gap="loose">
      <header>
        <h1 className="text-title sm:text-heading text-foreground">{t('storefront.title')}</h1>
        <p className="text-body text-muted-foreground mt-1">{t('storefront.subtitle')}</p>
      </header>

      <StepSection index={1} heading={t('storefront.identityHeading')}>
        {/* The logo as a round slot on the left, the name and the cover on the
            right (Figma 222:9899): it is the shape the logo takes on the
            storefront, so the applicant sees it as it will be shown. */}
        <div className="flex flex-col gap-4 sm:flex-row">
          <DocumentSlot
            label={t('storefront.logo')}
            documentType="STORE_LOGO"
            localFile={localFiles?.STORE_LOGO}
            shape="round"
            documents={application?.documents ?? []}
            isReadOnly={isReadOnly}
            onUpload={onUpload}
          />
          <Stack gap="normal" className="min-w-0 flex-1">
            <Input
              label={t('storefront.brandName')}
              placeholder={t('storefront.brandNamePlaceholder')}
              value={values.brandName}
              error={errors.brandName}
              disabled={isReadOnly}
              onChange={(event) => {
                onChange('brandName', event.target.value);
              }}
            />

            <DocumentSlot
              label={t('storefront.cover')}
              documentType="STORE_COVER"
              localFile={localFiles?.STORE_COVER}
              shape="tile"
              documents={application?.documents ?? []}
              isReadOnly={isReadOnly}
              onUpload={onUpload}
            />
          </Stack>
        </div>
      </StepSection>

      <StepSection index={2} heading={t('storefront.opsHeading')}>
        <Input
          id="hotline"
          label={t('storefront.hotline')}
          placeholder={t('storefront.hotlinePlaceholder')}
          value={values.hotline}
          error={errors.hotline}
          disabled={isReadOnly}
          inputMode="tel"
          onChange={(event) => {
            onChange('hotline', event.target.value);
          }}
        />

        <CheckboxField
          label={t('storefront.zalo')}
          checked={values.hotlineZaloEnabled}
          disabled={isReadOnly}
          onChange={(event) => {
            onChange('hotlineZaloEnabled', event.target.checked);
          }}
        />

        <fieldset className="border-0 p-0">
          <legend className="text-label text-foreground mb-2 font-semibold">
            {t('storefront.pickupHeading')}
          </legend>

          {/* A Stack, not `mt-3` on each control: the class landed on the
                control under its label (see LegalStep). */}
          <Stack gap="normal">
            <div className="grid gap-3 sm:grid-cols-2">
              {/*
              Two levels, not three. Nghị quyết 202/2025/QH15 abolished the
              district tier, so the hierarchy is province → ward and the
              `pickup_address_district` column stays unused rather than being
              filled with a level that no longer exists.

              The ward is typed rather than chosen: the 34-province dataset in
              `core/database/seed-master-data.ts` carries provinces only, and a
              dropdown with no rows in it is worse than a text field — it reads
              as a broken form.
            */}
              <Select
                label={t('storefront.province')}
                value={values.pickupAddressProvince}
                error={errors.pickupAddressProvince}
                disabled={isReadOnly || isLoadingProvinces}
                placeholder={
                  isLoadingProvinces
                    ? t('storefront.provinceLoading')
                    : t('storefront.provincePlaceholder')
                }
                options={[...provinces]}
                onChange={(event) => {
                  onChange('pickupAddressProvince', event.target.value);
                }}
              />

              {/*
              The ward list arrives per province from `GET /api/v1/wards`, so
              the control stays disabled until a province is chosen: asking for
              3,300 rows nobody will scroll is a payload with no use, and the
              pair has to belong to the same place because the courier quote is
              computed from it.
            */}
              <Select
                label={t('storefront.ward')}
                value={values.pickupAddressWard}
                error={errors.pickupAddressWard}
                disabled={isReadOnly || !wards.isEnabled || wards.isPending}
                placeholder={
                  wards.isEnabled
                    ? wards.isPending
                      ? t('storefront.wardLoading')
                      : t('storefront.wardPlaceholder')
                    : t('storefront.wardNeedsProvince')
                }
                options={[...wards.options]}
                onChange={(event) => {
                  onChange('pickupAddressWard', event.target.value);
                }}
              />
            </div>

            <Input
              label={t('storefront.addressDetail')}
              value={values.pickupAddressDetail}
              error={errors.pickupAddressDetail}
              disabled={isReadOnly}
              onChange={(event) => {
                onChange('pickupAddressDetail', event.target.value);
              }}
            />
          </Stack>
        </fieldset>
      </StepSection>

      <StepSection index={3} heading={t('storefront.bankHeading')}>
        <Input
          label={t('storefront.bankName')}
          placeholder={t('storefront.bankNamePlaceholder')}
          value={values.bankName}
          error={errors.bankName}
          disabled={isReadOnly}
          list="ocopify-bank-list"
          onChange={(event) => {
            onChange('bankName', event.target.value);
          }}
        />
        {/* A datalist, not a Select: the bank list is long, and typing three
              letters beats scrolling a hundred rows on a phone. */}
        <datalist id="ocopify-bank-list">
          {banks.map((bank) => (
            <option key={bank.value} value={bank.label} />
          ))}
        </datalist>

        {/* Number and holder on one row, as Figma 222:9899 has them: the
              holder name is checked against the number's account. */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t('storefront.bankAccountNumber')}
            placeholder={t('storefront.bankAccountNumberPlaceholder')}
            value={values.bankAccountNumber}
            error={errors.bankAccountNumber}
            disabled={isReadOnly}
            inputMode="numeric"
            onChange={(event) => {
              onChange('bankAccountNumber', event.target.value);
            }}
          />

          <div className="space-y-1.5">
            <Input
              id="bankAccountHolder"
              label={t('storefront.bankAccountHolder')}
              placeholder={t('storefront.bankAccountHolderPlaceholder')}
              value={values.bankAccountHolder}
              error={errors.bankAccountHolder}
              disabled={isReadOnly}
              onChange={(event) => {
                onChange('bankAccountHolder', event.target.value);
              }}
            />
            <p className="text-label text-muted-foreground">
              {t('storefront.bankAccountHolderHint')}
            </p>
          </div>
        </div>

        {/*
            A warning, not a block. A mismatched holder name is the commonest
            cause of a failed payout — but bank statements abbreviate, so
            refusing the form would stop legitimate applicants.
          */}
        {hasHolderMismatch ? (
          <Alert tone="warning">{t('storefront.bankHolderMismatch')}</Alert>
        ) : null}
      </StepSection>
    </Stack>
  );
}
