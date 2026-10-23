import { useTranslation } from 'react-i18next';

import { ENTITY_TYPES, type DocumentType } from '@repo/shared-types';

import type { VendorApplication } from '@/features/vendor-onboarding/types';
import { Input, Select, Stack, TaxIdField, type SelectOption } from '@/shared/ui';

import { DocumentSlot, type LocalFiles } from './document-slot';
import { StepSection } from './step-section';

export interface LegalStepValues {
  entityType: string;
  legalName: string;
  taxId: string;
  /**
   * The contact number, here rather than on step 4.
   *
   * The business licence carries the name, the tax id, the seat and a contact
   * number — read once, typed once (plan/HANDOFF.md §5 item 1). It is also a
   * NOT NULL column, so `getOrCreateDraft` cannot write a draft without it.
   */
  hotline: string;
  legalRepName: string;
  legalRepCccd: string;
  /** The legal seat, in two levels: the district tier is gone (DR-0002). */
  addressProvince: string;
  addressWard: string;
  addressDetail: string;
}

export interface LegalStepProps {
  values: LegalStepValues;
  /** Provinces for the seat's address, from the public catalogue. */
  provinces: readonly SelectOption[];
  isLoadingProvinces: boolean;
  /** The wards of the chosen province; disabled until there is one. */
  wards: { options: readonly SelectOption[]; isPending: boolean; isEnabled: boolean };
  errors: Partial<Record<keyof LegalStepValues, string>>;
  isReadOnly: boolean;
  /** Fields the reviewer asked to be corrected; highlighted rather than hidden. */
  flaggedFields: readonly string[];
  application: VendorApplication | null;
  onChange: <K extends keyof LegalStepValues>(field: K, value: LegalStepValues[K]) => void;
  /** Files picked in this session, by document type: preview and pending state. */
  localFiles?: LocalFiles | undefined;
  onUpload: (file: File, documentType: DocumentType) => void;
}

/**
 * Step 2 of the wizard: who the applicant legally is.
 *
 * Two groups, in the order the Figma frame has them, because that is the order
 * the paperwork sits in on the desk: the organisation's licence first, then the
 * representative's ID card.
 */
export function LegalStep({
  values,
  provinces,
  isLoadingProvinces,
  wards,
  errors,
  isReadOnly,
  flaggedFields,
  application,
  onChange,
  localFiles,
  onUpload,
}: LegalStepProps) {
  const { t } = useTranslation('vendorOnboarding');

  const isFlagged = (field: string): boolean => flaggedFields.includes(field);

  return (
    <Stack gap="loose">
      <header>
        <h1 className="text-title sm:text-heading text-foreground">{t('legal.title')}</h1>
        {/* Says why the form asks for a tax id, which is the first question
            every cooperative asks. */}
        <p className="text-body text-muted-foreground mt-1">{t('legal.subtitle')}</p>
      </header>

      <StepSection index={1} heading={t('legal.orgHeading')}>
        <Select
          label={t('legal.entityType')}
          value={values.entityType}
          error={errors.entityType}
          disabled={isReadOnly}
          options={ENTITY_TYPES.map((type) => ({
            value: type,
            label: t(`legal.entityTypes.${type}`),
          }))}
          onChange={(event) => {
            onChange('entityType', event.target.value);
          }}
        />

        {/* Name and tax id on one row, as Figma 222:9345 has them: both are
              read off the same line of the licence. */}
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            /* A fixed id, not the generated one: the "còn thiếu" dialog
               focuses by id, and a `useId()` value changes every mount. */
            id="legalName"
            label={t('legal.legalName')}
            placeholder={t('legal.legalNamePlaceholder')}
            value={values.legalName}
            error={errors.legalName}
            disabled={isReadOnly}
            aria-describedby={isFlagged('legalName') ? 'flagged-legalName' : undefined}
            onChange={(event) => {
              onChange('legalName', event.target.value);
            }}
          />

          <TaxIdField
            label={t('legal.taxId')}
            placeholder={t('legal.taxIdPlaceholder')}
            value={values.taxId}
            error={errors.taxId}
            disabled={isReadOnly}
            onValueChange={(value) => {
              onChange('taxId', value);
            }}
          />
        </div>

        <DocumentSlot
          label={t('legal.businessLicense')}
          documentType="BUSINESS_LICENSE"
          localFile={localFiles?.BUSINESS_LICENSE}
          documents={application?.documents ?? []}
          isReadOnly={isReadOnly}
          onUpload={onUpload}
        />

        <Input
          /* A fixed id: the "còn thiếu" dialog focuses by id. */
          id="legalHotline"
          label={t('legal.hotline')}
          placeholder={t('legal.hotlinePlaceholder')}
          value={values.hotline}
          error={errors.hotline}
          disabled={isReadOnly}
          inputMode="tel"
          onChange={(event) => {
            onChange('hotline', event.target.value);
          }}
        />

        {/*
            The seat as it reads on the licence. Same two controls as the pickup
            address on step 4, so one hồ sơ does not show two different ways of
            choosing a province.
          */}
        <fieldset className="border-0 p-0">
          <legend className="text-label text-foreground mb-2 font-semibold">
            {t('legal.addressHeading')}
          </legend>

          {/* A Stack, not `mt-3` on each control: the class landed on the
                control under its label, so the label sat flush against the
                field above it. */}
          <Stack gap="normal">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label={t('legal.province')}
                value={values.addressProvince}
                error={errors.addressProvince}
                disabled={isReadOnly || isLoadingProvinces}
                placeholder={
                  isLoadingProvinces ? t('legal.provinceLoading') : t('legal.provincePlaceholder')
                }
                options={[...provinces]}
                onChange={(event) => {
                  onChange('addressProvince', event.target.value);
                }}
              />

              <Select
                label={t('legal.ward')}
                value={values.addressWard}
                error={errors.addressWard}
                disabled={isReadOnly || !wards.isEnabled || wards.isPending}
                placeholder={
                  wards.isEnabled
                    ? wards.isPending
                      ? t('legal.wardLoading')
                      : t('legal.wardPlaceholder')
                    : t('legal.wardNeedsProvince')
                }
                options={[...wards.options]}
                onChange={(event) => {
                  onChange('addressWard', event.target.value);
                }}
              />
            </div>

            <Input
              label={t('legal.addressDetail')}
              placeholder={t('legal.addressDetailPlaceholder')}
              value={values.addressDetail}
              error={errors.addressDetail}
              disabled={isReadOnly}
              onChange={(event) => {
                onChange('addressDetail', event.target.value);
              }}
            />
          </Stack>
        </fieldset>
      </StepSection>

      <StepSection index={2} heading={t('legal.repHeading')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={t('legal.repName')}
            placeholder={t('legal.repNamePlaceholder')}
            value={values.legalRepName}
            error={errors.legalRepName}
            disabled={isReadOnly}
            onChange={(event) => {
              onChange('legalRepName', event.target.value);
            }}
          />

          <Input
            label={t('legal.repCccd')}
            placeholder={t('legal.repCccdPlaceholder')}
            value={values.legalRepCccd}
            error={errors.legalRepCccd}
            disabled={isReadOnly}
            inputMode="numeric"
            /*
             * The national ID is identifying data: it never goes into a query
             * key, a log or the saved draft, so autofill is off and the browser
             * is told not to remember it.
             */
            autoComplete="off"
            onChange={(event) => {
              onChange('legalRepCccd', event.target.value);
            }}
          />
        </div>

        {/* Front and back side by side: they are one document, and a column
              layout makes an applicant believe the second is optional. Two
              columns on a phone too (Figma 661:46540). */}
        <div className="grid grid-cols-2 gap-3">
          <DocumentSlot
            label={t('legal.cccdFront')}
            documentType="CCCD_FRONT"
            localFile={localFiles?.CCCD_FRONT}
            shape="tile"
            documents={application?.documents ?? []}
            isReadOnly={isReadOnly}
            onUpload={onUpload}
          />
          <DocumentSlot
            label={t('legal.cccdBack')}
            documentType="CCCD_BACK"
            localFile={localFiles?.CCCD_BACK}
            shape="tile"
            documents={application?.documents ?? []}
            isReadOnly={isReadOnly}
            onUpload={onUpload}
          />
        </div>
      </StepSection>
    </Stack>
  );
}
