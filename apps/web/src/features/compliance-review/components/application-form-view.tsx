import { useTranslation } from 'react-i18next';

import type { DocumentType } from '@repo/shared-types';

import { OcopCertificateCard } from '@/entities/ocop-certification';
import type { AdminApplicationDetail } from '@/features/vendor-onboarding';
import {
  Badge,
  Card,
  RecordAddressField,
  RecordBankFields,
  RecordDocumentPreview,
  RecordField,
  RecordFields,
  RecordSection,
} from '@/shared/ui';

type Document = AdminApplicationDetail['documents'][number];

/** Latest of its type: "Đổi tệp" adds a row, and the API lists oldest first. */
function latestOf(documents: readonly Document[], type: DocumentType): Document | undefined {
  return documents.filter((document) => document.documentType === type).at(-1);
}

const Section = RecordSection;
const Field = RecordField;
const Fields = RecordFields;

function DocumentPreview({
  label,
  document,
  shape = 'tile',
}: {
  label: string;
  document: Document | undefined;
  shape?: 'tile' | 'round';
}) {
  const { t } = useTranslation('compliance');
  return (
    <RecordDocumentPreview
      label={label}
      document={document}
      emptyLabel={t('notUploaded')}
      shape={shape}
    />
  );
}

/**
 * The hồ sơ laid out as the applicant filled it in: the same three steps, the
 * same numbered groups, the same labels — read-only, with the scans shown
 * rather than named. A reviewer checks the form against the scans, so the two
 * sit side by side instead of in separate lists.
 */
export function ApplicationFormView({ application }: { application: AdminApplicationDetail }) {
  const { t, i18n } = useTranslation('compliance');
  const { t: tv } = useTranslation('vendorOnboarding');
  const docs = application.documents;
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString(i18n.language);

  return (
    <div className="space-y-6">
      <Card className="space-y-8">
        <h2 className="text-heading text-foreground">{t('steps.legal')}</h2>

        <Section index={1} heading={tv('legal.orgHeading')}>
          <Fields>
            <Field label={tv('legal.entityType')}>
              {t(`entityTypes.${application.entityType}`)}
            </Field>
            <Field label={tv('legal.legalName')}>{application.legalName}</Field>
            <Field label={tv('legal.taxId')}>
              <span className="tabular-nums">{application.taxId}</span>
            </Field>
            <Field label={tv('legal.hotline')}>
              <span className="tabular-nums">{application.hotline}</span>
            </Field>
            <RecordAddressField
              label={tv('legal.addressHeading')}
              detail={application.addressDetail}
              ward={application.addressWard}
              province={application.addressProvince}
            />
          </Fields>
          <DocumentPreview
            label={tv('legal.businessLicense')}
            document={latestOf(docs, 'BUSINESS_LICENSE')}
          />
        </Section>

        <Section index={2} heading={tv('legal.repHeading')}>
          <Fields>
            <Field label={tv('legal.repName')}>{application.legalRepName}</Field>
            {/* Unmasked: a reviewer checking an ID card against a scan needs the
                number. It is never put in a URL, a query key or a log. */}
            <Field label={tv('legal.repCccd')}>
              <span className="tabular-nums">{application.legalRepCccd}</span>
            </Field>
          </Fields>
          <div className="grid gap-4 sm:grid-cols-2">
            <DocumentPreview
              label={tv('legal.cccdFront')}
              document={latestOf(docs, 'CCCD_FRONT')}
            />
            <DocumentPreview label={tv('legal.cccdBack')} document={latestOf(docs, 'CCCD_BACK')} />
          </div>
        </Section>
      </Card>

      <Card className="space-y-6">
        <h2 className="text-heading text-foreground">{t('steps.certification')}</h2>
        {application.products.length === 0 ? (
          <p className="text-body text-muted-foreground">{t('noCertificates')}</p>
        ) : (
          <ul className="space-y-4">
            {application.products.map((product, index) => (
              <li key={product.id}>
                <OcopCertificateCard
                  title={tv('certification.cardTitle', { index: index + 1 })}
                  starRating={product.starRating}
                  starsLabel={tv('certification.stars', { count: product.starRating })}
                  productName={product.productName}
                  certificateNumber={product.certificateNumber}
                  issuingAuthority={product.issuingAuthority}
                  issuedAt={formatDate(product.issuedDate)}
                  expiresAt={formatDate(product.expiresAt)}
                  document={docs.find((document) => document.id === product.documentFileId)}
                  labels={{
                    productName: tv('certification.productName'),
                    certificateNumber: tv('certification.certificateNumber'),
                    issuingAuthority: tv('certification.issuingAuthority'),
                    issuedAt: tv('certification.issuedDate'),
                    expiresAt: tv('certification.expiresAt'),
                    document: tv('certification.document'),
                    documentEmpty: t('notUploaded'),
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="space-y-8">
        <h2 className="text-heading text-foreground">{t('steps.storefront')}</h2>

        <Section index={1} heading={tv('storefront.identityHeading')}>
          {/* Logo centred against the whole right column (name + cover), and a wide
              gap so the cover sits to the right instead of hugging the logo. */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-10">
            <DocumentPreview
              label={tv('storefront.logo')}
              document={latestOf(docs, 'STORE_LOGO')}
              shape="round"
            />
            <div className="min-w-0 flex-1 space-y-4">
              <Fields>
                <Field label={tv('storefront.brandName')} className="sm:col-span-2">
                  {application.brandName}
                </Field>
              </Fields>
              <DocumentPreview
                label={tv('storefront.cover')}
                document={latestOf(docs, 'STORE_COVER')}
              />
            </div>
          </div>
        </Section>

        <Section index={2} heading={tv('storefront.opsHeading')}>
          <Fields>
            <Field label={t('fields.hotline')}>
              <span className="tabular-nums">{application.hotline}</span>
              {application.hotlineZaloEnabled ? (
                <Badge tone="success" className="ml-2">
                  Zalo
                </Badge>
              ) : null}
            </Field>
            <RecordAddressField
              label={tv('storefront.pickupHeading')}
              detail={application.pickupAddressDetail}
              ward={application.pickupAddressWard}
              province={application.pickupAddressProvince}
            />
          </Fields>
        </Section>

        <Section index={3} heading={tv('storefront.bankHeading')}>
          <Fields>
            <RecordBankFields
              bankName={application.bankName}
              bankCode={application.bankCode}
              accountNumber={application.bankAccountNumber}
              accountHolder={application.bankAccountHolder}
              labels={{
                bankName: tv('storefront.bankName'),
                accountNumber: tv('storefront.bankAccountNumber'),
                accountHolder: tv('storefront.bankAccountHolder'),
              }}
            />
          </Fields>
        </Section>
      </Card>
    </div>
  );
}
