import { useTranslation } from 'react-i18next';

import type { DocumentType } from '@repo/shared-types';

import type { VendorApplication } from '@/features/vendor-onboarding/types';
import { AddressSelect, Alert, CheckboxField, Input, Stack, type SelectOption } from '@/shared/ui';

import { DocumentSlot } from './document-slot';

export interface StorefrontStepValues {
  brandName: string;
  hotline: string;
  hotlineZaloEnabled: boolean;
  pickupAddressProvince: string;
  pickupAddressDistrict: string;
  pickupAddressWard: string;
  pickupAddressDetail: string;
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
  districts: readonly SelectOption[];
  wards: readonly SelectOption[];
  banks: readonly SelectOption[];
  isLoadingDistricts: boolean;
  isLoadingWards: boolean;
  /** True when the holder name matches neither the legal name nor the rep. */
  hasHolderMismatch: boolean;
  onChange: <K extends keyof StorefrontStepValues>(
    field: K,
    value: StorefrontStepValues[K],
  ) => void;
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
  districts,
  wards,
  banks,
  isLoadingDistricts,
  isLoadingWards,
  hasHolderMismatch,
  onChange,
  onUpload,
}: StorefrontStepProps) {
  const { t } = useTranslation('vendorOnboarding');

  return (
    <Stack gap="loose">
      <header>
        <h1 className="text-title text-foreground">{t('storefront.title')}</h1>
        <p className="text-body text-muted-foreground mt-1">{t('storefront.subtitle')}</p>
      </header>

      <section>
        <h2 className="text-heading text-foreground border-border mb-4 border-b pb-2">
          {t('storefront.identityHeading')}
        </h2>

        <Stack gap="normal">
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

          <div className="grid gap-3 sm:grid-cols-2">
            <DocumentSlot
              label={t('storefront.logo')}
              documentType="STORE_LOGO"
              documents={application?.documents ?? []}
              isReadOnly={isReadOnly}
              onUpload={onUpload}
            />
            <DocumentSlot
              label={t('storefront.cover')}
              documentType="STORE_COVER"
              documents={application?.documents ?? []}
              isReadOnly={isReadOnly}
              onUpload={onUpload}
            />
          </div>
        </Stack>
      </section>

      <section>
        <h2 className="text-heading text-foreground border-border mb-4 border-b pb-2">
          {t('storefront.opsHeading')}
        </h2>

        <Stack gap="normal">
          <Input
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

            {/*
              Four levels, cascading. Choosing a new province clears the
              district and ward in the page's state: without that the form
              posts a pair that does not exist and the courier quote is
              computed for the wrong place.
            */}
            <AddressSelect
              className="space-y-3"
              levels={[
                {
                  label: t('storefront.province'),
                  value: values.pickupAddressProvince,
                  options: [...provinces],
                  onChange: (value) => {
                    onChange('pickupAddressProvince', value);
                  },
                },
                {
                  label: t('storefront.district'),
                  value: values.pickupAddressDistrict,
                  options: [...districts],
                  isLoading: isLoadingDistricts,
                  onChange: (value) => {
                    onChange('pickupAddressDistrict', value);
                  },
                },
                {
                  label: t('storefront.ward'),
                  value: values.pickupAddressWard,
                  options: [...wards],
                  isLoading: isLoadingWards,
                  onChange: (value) => {
                    onChange('pickupAddressWard', value);
                  },
                },
              ]}
            />

            <Input
              className="mt-3"
              label={t('storefront.addressDetail')}
              value={values.pickupAddressDetail}
              error={errors.pickupAddressDetail}
              disabled={isReadOnly}
              onChange={(event) => {
                onChange('pickupAddressDetail', event.target.value);
              }}
            />
          </fieldset>
        </Stack>
      </section>

      <section>
        <h2 className="text-heading text-foreground border-border mb-4 border-b pb-2">
          {t('storefront.bankHeading')}
        </h2>

        <Stack gap="normal">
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

          <Input
            label={t('storefront.bankAccountHolder')}
            placeholder={t('storefront.bankAccountHolderPlaceholder')}
            value={values.bankAccountHolder}
            error={errors.bankAccountHolder}
            disabled={isReadOnly}
            onChange={(event) => {
              onChange('bankAccountHolder', event.target.value);
            }}
          />
          <p className="text-caption text-muted-foreground">
            {t('storefront.bankAccountHolderHint')}
          </p>

          {/*
            A warning, not a block. A mismatched holder name is the commonest
            cause of a failed payout — but bank statements abbreviate, so
            refusing the form would stop legitimate applicants.
          */}
          {hasHolderMismatch ? (
            <Alert tone="warning">{t('storefront.bankHolderMismatch')}</Alert>
          ) : null}
        </Stack>
      </section>
    </Stack>
  );
}
