import { useTranslation } from 'react-i18next';

import { ENTITY_TYPES, type DocumentType } from '@repo/shared-types';

import type { VendorApplication } from '@/features/vendor-onboarding/types';
import { Input, Select, Stack, TaxIdField } from '@/shared/ui';

import { DocumentSlot } from './document-slot';

export interface LegalStepValues {
  entityType: string;
  legalName: string;
  taxId: string;
  legalRepName: string;
  legalRepCccd: string;
}

export interface LegalStepProps {
  values: LegalStepValues;
  errors: Partial<Record<keyof LegalStepValues, string>>;
  isReadOnly: boolean;
  /** Fields the reviewer asked to be corrected; highlighted rather than hidden. */
  flaggedFields: readonly string[];
  application: VendorApplication | null;
  onChange: <K extends keyof LegalStepValues>(field: K, value: LegalStepValues[K]) => void;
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
  errors,
  isReadOnly,
  flaggedFields,
  application,
  onChange,
  onUpload,
}: LegalStepProps) {
  const { t } = useTranslation('vendorOnboarding');

  const isFlagged = (field: string): boolean => flaggedFields.includes(field);

  return (
    <Stack gap="loose">
      <header>
        <h1 className="text-title text-foreground">{t('legal.title')}</h1>
        {/* Says why the form asks for a tax id, which is the first question
            every cooperative asks. */}
        <p className="text-body text-muted-foreground mt-1">{t('legal.subtitle')}</p>
      </header>

      <section>
        <h2 className="text-heading text-foreground border-border mb-4 border-b pb-2">
          {t('legal.orgHeading')}
        </h2>

        <Stack gap="normal">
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

          <DocumentSlot
            label={t('legal.businessLicense')}
            documentType="BUSINESS_LICENSE"
            documents={application?.documents ?? []}
            isReadOnly={isReadOnly}
            onUpload={onUpload}
          />
        </Stack>
      </section>

      <section>
        <h2 className="text-heading text-foreground border-border mb-4 border-b pb-2">
          {t('legal.repHeading')}
        </h2>

        <Stack gap="normal">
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

          {/* Front and back side by side: they are one document, and a column
              layout makes an applicant believe the second is optional. */}
          <div className="grid gap-3 sm:grid-cols-2">
            <DocumentSlot
              label={t('legal.cccdFront')}
              documentType="CCCD_FRONT"
              documents={application?.documents ?? []}
              isReadOnly={isReadOnly}
              onUpload={onUpload}
            />
            <DocumentSlot
              label={t('legal.cccdBack')}
              documentType="CCCD_BACK"
              documents={application?.documents ?? []}
              isReadOnly={isReadOnly}
              onUpload={onUpload}
            />
          </div>
        </Stack>
      </section>
    </Stack>
  );
}
