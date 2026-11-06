import { useTranslation } from 'react-i18next';

import { useVendorLegalProfile } from '@/features/vendor-ops/api/use-profile';
import type {
  VendorLegalDocument,
  VendorLegalDocumentType,
  VendorSelfProfile,
} from '@/features/vendor-ops/types';
import { SectionCard } from '@/shared/components/section-card';
import {
  Alert,
  PageLoader,
  RecordAddressField,
  RecordDocumentPreview,
  RecordField,
  RecordFields,
} from '@/shared/ui';

function documentOf(
  documents: readonly VendorLegalDocument[],
  type: VendorLegalDocumentType,
): VendorLegalDocument | undefined {
  return documents.find((document) => document.documentType === type);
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
    <div className="space-y-6">
      <Alert tone="info">{t('settings.legalHint')}</Alert>

      <SectionCard index={1} title={tv('legal.orgHeading')}>
        <div className="space-y-6">
          <RecordFields>
            <RecordField label={tv('legal.entityType')}>
              {entityType === '' ? '' : tc(`entityTypes.${entityType}`, entityType)}
            </RecordField>
            <RecordField label={tv('legal.legalName')}>
              {application?.legalName ?? profile.name}
            </RecordField>
            <RecordField label={tv('legal.taxId')}>
              <span className="font-mono font-semibold tabular-nums">
                {application?.taxId ?? profile.taxId ?? ''}
              </span>
            </RecordField>
            <RecordField label={tv('legal.hotline')}>
              <span className="tabular-nums">{application?.hotline ?? profile.hotline ?? ''}</span>
            </RecordField>
            <RecordAddressField
              label={tv('legal.addressHeading')}
              detail={application?.addressDetail}
              ward={application?.addressWard}
              province={application?.addressProvince}
            />
          </RecordFields>
          {application === null ? null : (
            <div className="border-border/80 border-t pt-4">
              <RecordDocumentPreview
                label={tv('legal.businessLicense')}
                document={documentOf(documents, 'BUSINESS_LICENSE')}
                emptyLabel={emptyLabel}
              />
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard index={2} title={tv('legal.repHeading')}>
        <div className="space-y-6">
          <RecordFields>
            <RecordField label={tv('legal.repName')}>
              {application?.legalRepName ?? profile.legalRepresentativeName ?? ''}
            </RecordField>
            <RecordField label={tv('legal.repCccd')}>
              <span className="font-mono tabular-nums">{application?.legalRepCccd ?? ''}</span>
            </RecordField>
          </RecordFields>
          {application === null ? null : (
            <div className="border-border/80 grid gap-4 border-t pt-4 sm:grid-cols-2">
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
        </div>
      </SectionCard>
    </div>
  );
}
