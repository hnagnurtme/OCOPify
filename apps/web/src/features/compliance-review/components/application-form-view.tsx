import { FileText } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import type { DocumentType } from '@repo/shared-types';

import type { AdminApplicationDetail } from '@/features/vendor-onboarding';
import { cn } from '@/lib/utils';
import { Badge, Card } from '@/shared/ui';

type Document = AdminApplicationDetail['documents'][number];

/** Latest of its type: "Đổi tệp" adds a row, and the API lists oldest first. */
function latestOf(documents: readonly Document[], type: DocumentType): Document | undefined {
  return documents.filter((document) => document.documentType === type).at(-1);
}

function Section({
  index,
  heading,
  children,
}: {
  index: number;
  heading: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4">
      <h3 className="text-body text-foreground border-border border-b pb-2 font-semibold">
        {index}. {heading}
      </h3>
      {children}
    </section>
  );
}

function Field({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const isEmpty = children === null || children === undefined || children === '';
  return (
    <div className={cn('min-w-0', className)}>
      <dt className="text-label text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'text-body mt-1 break-words',
          isEmpty ? 'text-muted-foreground' : 'text-foreground',
        )}
      >
        {isEmpty ? '—' : children}
      </dd>
    </div>
  );
}

function Fields({ children }: { children: ReactNode }) {
  return <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl>;
}

/**
 * One attachment as the reviewer needs it: the scan itself, whole, opening
 * full-size in a new tab (the signed URL is short-lived, and leaving the page
 * loses the reviewer's place).
 */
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
  const url = document?.signedUrl ?? undefined;
  const isImage = document?.mimeType?.startsWith('image/') === true;

  return (
    <figure
      className={cn('min-w-0 space-y-1.5', shape === 'round' && 'flex flex-col items-center')}
    >
      <figcaption
        className={cn('text-label text-muted-foreground', shape === 'round' && 'text-center')}
      >
        {label}
      </figcaption>
      {document === undefined ? (
        <div
          className={cn(
            'border-border text-label text-muted-foreground flex items-center justify-center border border-dashed',
            shape === 'round' ? 'rounded-pill size-24' : 'rounded-surface h-36',
          )}
        >
          {t('notUploaded')}
        </div>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          title={document.fileName}
          className={cn(
            'border-border bg-muted hover:border-primary flex items-center justify-center overflow-hidden border transition-colors',
            shape === 'round'
              ? 'rounded-pill size-24'
              : isImage
                ? 'rounded-surface w-fit max-w-full'
                : 'rounded-surface h-36 w-full',
          )}
        >
          {isImage && url !== undefined ? (
            <img
              src={url}
              alt={label}
              className={cn(
                shape === 'round' ? 'size-full object-cover' : 'max-h-72 w-auto max-w-full',
              )}
            />
          ) : (
            <span className="text-muted-foreground flex flex-col items-center gap-1 px-2 text-center">
              <FileText className="size-6" aria-hidden="true" />
              <span className="text-label line-clamp-2">{document.fileName}</span>
            </span>
          )}
        </a>
      )}
    </figure>
  );
}

function joinAddress(...parts: readonly (string | null | undefined)[]): string {
  return parts.filter((part): part is string => typeof part === 'string' && part !== '').join(', ');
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
            <Field label={tv('legal.addressHeading')} className="sm:col-span-2">
              {joinAddress(
                application.addressDetail,
                application.addressWard,
                application.addressProvince,
              )}
            </Field>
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
              <li key={product.id} className="border-border rounded-surface space-y-4 border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-body text-foreground font-semibold">
                    {tv('certification.cardTitle', { index: index + 1 })}
                  </h3>
                  <Badge tone="warning">
                    {tv('certification.stars', { count: product.starRating })}
                  </Badge>
                </div>
                <Fields>
                  <Field label={tv('certification.productName')} className="sm:col-span-2">
                    {product.productName}
                  </Field>
                  <Field label={tv('certification.certificateNumber')}>
                    {(product.certificateNumber ?? '') === '' ? '—' : product.certificateNumber}
                  </Field>
                  <Field label={tv('certification.issuingAuthority')}>
                    {(product.issuingAuthority ?? '') === '' ? '—' : product.issuingAuthority}
                  </Field>
                  <Field label={tv('certification.issuedDate')}>
                    {formatDate(product.issuedDate)}
                  </Field>
                  <Field label={tv('certification.expiresAt')}>
                    {formatDate(product.expiresAt)}
                  </Field>
                </Fields>
                <DocumentPreview
                  label={tv('certification.document')}
                  document={docs.find((document) => document.id === product.documentFileId)}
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
            <Field label={tv('storefront.pickupHeading')} className="sm:col-span-2">
              {joinAddress(
                application.pickupAddressDetail,
                application.pickupAddressWard,
                application.pickupAddressProvince,
              )}
            </Field>
          </Fields>
        </Section>

        <Section index={3} heading={tv('storefront.bankHeading')}>
          <Fields>
            <Field label={tv('storefront.bankName')}>
              {application.bankName ?? application.bankCode}
            </Field>
            <Field label={tv('storefront.bankAccountNumber')}>
              <span className="tabular-nums">{application.bankAccountNumber}</span>
            </Field>
            <Field label={tv('storefront.bankAccountHolder')} className="sm:col-span-2">
              {application.bankAccountHolder}
            </Field>
          </Fields>
        </Section>
      </Card>
    </div>
  );
}
