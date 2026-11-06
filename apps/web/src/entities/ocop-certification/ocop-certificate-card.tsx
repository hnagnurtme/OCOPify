import { ExternalLink, ShieldCheck } from 'lucide-react';
import type { ReactNode } from 'react';

import { OcopStarBadge } from '@/entities/ocop-certification/ocop-star-badge';
import {
  Badge,
  RecordDocumentPreview,
  RecordField,
  RecordFields,
  buttonVariants,
  type BadgeTone,
  type RecordDocument,
} from '@/shared/ui';

function looksLikePdf(url: string | null | undefined): boolean {
  if (!url) return false;
  const path = url.split('?')[0]?.toLowerCase() ?? '';
  return path.endsWith('.pdf');
}

export interface OcopCertificateLabels {
  certificateNumber?: string | undefined;
  issuingAuthority?: string | undefined;
  issuedAt?: string | undefined;
  expiresAt?: string | undefined;
  productName?: string | undefined;
  document?: string | undefined;
  documentEmpty?: string | undefined;
  documentOpen?: string | undefined;
  current?: string | undefined;
}

export interface OcopCertificateCardProps {
  /** Optional title shown in card header, e.g. "Chứng nhận #1" or product name. */
  title?: ReactNode;
  /** OCOP star level (usually 3, 4, 5). */
  starRating?: number | null | undefined;
  starsLabel?: string | undefined;

  /** Whether this certificate is the active/current one honoured by the platform. */
  isCurrent?: boolean | undefined;

  /** Platform verification status. */
  status?: string | null | undefined;
  statusLabel?: string | undefined;
  statusTone?: BadgeTone | undefined;

  /** Validity state (e.g. VALID, EXPIRING, EXPIRED). */
  validityState?: string | null | undefined;
  validityLabel?: string | undefined;
  validityTone?: BadgeTone | undefined;
  validityNotice?: ReactNode;

  /** Core certificate details. */
  certificateNumber?: string | null | undefined;
  issuingAuthority?: string | null | undefined;
  issuedAt?: string | null | undefined;
  expiresAt?: string | null | undefined;
  productName?: string | null | undefined;

  /** Document attachment. Either pass a full RecordDocument or a direct documentUrl. */
  document?: RecordDocument | null | undefined;
  documentUrl?: string | null | undefined;

  /** Field labels for localization. */
  labels?: OcopCertificateLabels | undefined;

  /** Action buttons shown at the card foot (e.g. Edit, Delete, Renew). */
  actions?: ReactNode;
  className?: string | undefined;
}

/**
 * Standard OCOP Certificate Card shared across Compliance Review, Vendor Catalog,
 * and Vendor Operations.
 *
 * Provides a structured header with Badges (Stars, Current, Status, Validity),
 * a 2-column definition grid using RecordFields, and a full-size RecordDocumentPreview.
 */
export function OcopCertificateCard({
  title,
  starRating,
  starsLabel,
  isCurrent = false,
  status,
  statusLabel,
  statusTone = 'neutral',
  validityLabel,
  validityTone = 'neutral',
  validityNotice,
  certificateNumber,
  issuingAuthority,
  issuedAt,
  expiresAt,
  productName,
  document,
  documentUrl,
  labels,
  actions,
  className,
}: OcopCertificateCardProps) {
  const lbl = {
    certificateNumber: labels?.certificateNumber ?? 'Số quyết định / chứng nhận',
    issuingAuthority: labels?.issuingAuthority ?? 'Cơ quan cấp',
    issuedAt: labels?.issuedAt ?? 'Ngày cấp',
    expiresAt: labels?.expiresAt ?? 'Ngày hết hiệu lực',
    productName: labels?.productName ?? 'Tên sản phẩm',
    document: labels?.document ?? 'Bản chụp Quyết định công nhận',
    documentEmpty: labels?.documentEmpty ?? 'Chưa có bản chụp',
    documentOpen: labels?.documentOpen ?? 'Xem giấy chứng nhận',
    current: labels?.current ?? 'Hiện hành',
  };

  // Resolve document preview object
  const resolvedDocument: RecordDocument | undefined =
    document ??
    (documentUrl
      ? {
          fileName: certificateNumber ? `Quyết định ${certificateNumber}` : 'Bản scan quyết định',
          signedUrl: documentUrl,
          mimeType: looksLikePdf(documentUrl) ? 'application/pdf' : 'image/jpeg',
        }
      : undefined);

  const finalUrl = resolvedDocument?.signedUrl ?? documentUrl;

  return (
    <article
      className={`border-border rounded-surface bg-card space-y-4 border p-4 sm:p-5 ${className ?? ''}`}
    >
      <div className="border-border flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {title ? (
            <h3 className="text-body text-foreground font-semibold">{title}</h3>
          ) : (
            <h3 className="text-body text-foreground font-semibold">Chứng nhận OCOP</h3>
          )}
          {isCurrent ? <Badge tone="info">{lbl.current}</Badge> : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {typeof starRating === 'number' && starRating > 0 ? (
            <OcopStarBadge stars={starRating} label={starsLabel} />
          ) : null}

          {validityLabel ? <Badge tone={validityTone}>{validityLabel}</Badge> : null}

          {statusLabel ? (
            <Badge tone={statusTone}>
              {status === 'VERIFIED' ? (
                <ShieldCheck className="size-3.5" aria-hidden="true" />
              ) : null}
              <span>{statusLabel}</span>
            </Badge>
          ) : null}
        </div>
      </div>

      <RecordFields>
        {productName ? (
          <RecordField label={lbl.productName} className="sm:col-span-2">
            {productName}
          </RecordField>
        ) : null}

        <RecordField label={lbl.certificateNumber}>
          {certificateNumber && certificateNumber.trim() !== '' ? (
            <span className="text-foreground font-medium">{certificateNumber}</span>
          ) : null}
        </RecordField>

        <RecordField label={lbl.issuingAuthority}>{issuingAuthority}</RecordField>

        <RecordField label={lbl.issuedAt}>
          {issuedAt ? <span className="tabular-nums">{issuedAt}</span> : null}
        </RecordField>

        <RecordField label={lbl.expiresAt}>
          {expiresAt ? (
            <span className="tabular-nums">
              {expiresAt}
              {validityNotice ? <span className="ml-1">{validityNotice}</span> : null}
            </span>
          ) : null}
        </RecordField>
      </RecordFields>

      <div className="space-y-3 pt-1">
        <RecordDocumentPreview
          label={lbl.document}
          document={resolvedDocument}
          emptyLabel={lbl.documentEmpty}
        />

        {finalUrl ? (
          <div className="flex justify-end">
            <a
              href={finalUrl}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              <span>{lbl.documentOpen}</span>
            </a>
          </div>
        ) : null}
      </div>

      {actions ? (
        <div className="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-3">
          {actions}
        </div>
      ) : null}
    </article>
  );
}
