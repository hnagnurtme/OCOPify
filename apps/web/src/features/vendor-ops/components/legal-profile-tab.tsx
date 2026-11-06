import { useTranslation } from 'react-i18next';

import { useVendorLegalProfile } from '@/features/vendor-ops/api/use-profile';
import type {
  VendorLegalDocument,
  VendorLegalDocumentType,
  VendorSelfProfile,
} from '@/features/vendor-ops/types';
import {
  Alert,
  Card,
  PageLoader,
  RecordDocumentPreview,
  RecordField,
  RecordFields,
  RecordSection,
} from '@/shared/ui';

function documentOf(
  documents: readonly VendorLegalDocument[],
  type: VendorLegalDocumentType,
): VendorLegalDocument | undefined {
  return documents.find((document) => document.documentType === type);
}

function joinAddress(...parts: readonly string[]): string {
  return parts.filter((part) => part.trim() !== '').join(', ');
}

/**
 * "Thông tin pháp lý" — the legal half of the application the platform
 * accepted, laid out as the compliance desk reads it. Read-only: the facts were
 * checked against the scans, so a change goes through the platform.
 *
 * A shop with no accepted application (created by the platform directly) falls
 * back to the legal fields of the shop record, without scans.
 */
export function LegalProfileTab({ profile }: { profile: VendorSelfProfile }) {
  const { t } = useTranslation('vendorOps');
  const { t: tv } = useTranslation('vendorOnboarding');
  const { t: tc } = useTranslation('compliance');
  const legal = useVendorLegalProfile({ isEnabled: true });

  if (legal.isPending) return <PageLoader />;

  if (legal.isError) {
    return <Alert tone="danger">{t('settings.legal.loadFailed')}</Alert>;
  }

  const application = legal.data.application;
  const documents = legal.data.documents;
  const emptyLabel = tc('notUploaded');
  const entityType = application?.entityType ?? profile.entityType ?? '';

  return (
    <div className="space-y-5">
      <Alert tone="info">{t('settings.legalHint')}</Alert>

      <Card className="space-y-8">
        <RecordSection index={1} heading={tv('legal.orgHeading')}>
          <RecordFields>
            <RecordField label={tv('legal.entityType')}>
              {entityType === '' ? '' : tc(`entityTypes.${entityType}`, entityType)}
            </RecordField>
            <RecordField label={tv('legal.legalName')}>
              {application?.legalName ?? profile.name}
            </RecordField>
            <RecordField label={tv('legal.taxId')}>
              <span className="tabular-nums">{application?.taxId ?? profile.taxId ?? ''}</span>
            </RecordField>
            <RecordField label={tv('legal.hotline')}>
              <span className="tabular-nums">{application?.hotline ?? profile.hotline ?? ''}</span>
            </RecordField>
            <RecordField label={tv('legal.addressHeading')} className="sm:col-span-2">
              {application === null
                ? ''
                : joinAddress(
                    application.addressDetail,
                    application.addressWard,
                    application.addressProvince,
                  )}
            </RecordField>
          </RecordFields>
          {application === null ? null : (
            <RecordDocumentPreview
              label={tv('legal.businessLicense')}
              document={documentOf(documents, 'BUSINESS_LICENSE')}
              emptyLabel={emptyLabel}
            />
          )}
        </RecordSection>

        <RecordSection index={2} heading={tv('legal.repHeading')}>
          <RecordFields>
            <RecordField label={tv('legal.repName')}>
              {application?.legalRepName ?? profile.legalRepresentativeName ?? ''}
            </RecordField>
            <RecordField label={tv('legal.repCccd')}>
              <span className="tabular-nums">{application?.legalRepCccd ?? ''}</span>
            </RecordField>
          </RecordFields>
          {application === null ? null : (
            <div className="grid gap-4 sm:grid-cols-2">
              <RecordDocumentPreview
                label={tv('legal.cccdFront')}
                document={documentOf(documents, 'CCCD_FRONT')}
                emptyLabel={emptyLabel}
              />
              <RecordDocumentPreview
                label={tv('legal.cccdBack')}
                document={documentOf(documents, 'CCCD_BACK')}
                emptyLabel={emptyLabel}
              />
            </div>
          )}
        </RecordSection>
      </Card>
    </div>
  );
}
