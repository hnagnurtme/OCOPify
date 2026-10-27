import { ExternalLink, FileText, ShieldCheck, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { certificationExpiry } from '@/features/vendor-catalog/certification';
import { formatDate } from '@/features/vendor-catalog/format';
import type { VendorProductCertification } from '@/features/vendor-catalog/types';
import { Badge, buttonVariants, type BadgeTone } from '@/shared/ui';

const EXPIRY_TONE: Record<string, BadgeTone> = {
  VALID: 'success',
  EXPIRING: 'warning',
  EXPIRED: 'danger',
};

/**
 * A signed link carries a query string and often no extension at all, so the
 * url cannot say whether the scan is a picture. Only a `.pdf` is ruled out up
 * front; everything else is drawn as an image, and the `onError` below falls
 * back to the file tile for whatever turns out not to be one.
 */
function looksLikePdf(url: string): boolean {
  const path = url.split('?')[0]?.toLowerCase() ?? '';
  return path.endsWith('.pdf');
}

export interface CertificationCardProps {
  certification: VendorProductCertification;
}

/**
 * One OCOP certificate, as a card rather than as a row of labels.
 *
 * Figma `737:30025` draws the certificate as four read-only fields and a file
 * strip. The scan is the part a cooperative actually recognises — it is the
 * paper on its office wall — so it leads here, at a size you can read the seal
 * on, and the four fields sit beside it. A PDF cannot be shown as a picture, so
 * it keeps a file tile of the same size; both open the real document in a new
 * tab, and the link is signed for ten minutes (DR-0034).
 */
export function CertificationCard({ certification }: CertificationCardProps) {
  const { t, i18n } = useTranslation('vendorCatalog');

  const [hasImageFailed, setImageFailed] = useState(false);

  const expiry = certificationExpiry(certification.expiresAt);
  const tone = EXPIRY_TONE[expiry.state] ?? 'neutral';
  const url = certification.documentUrl;
  const isPicture = url !== null && !looksLikePdf(url) && !hasImageFailed;

  return (
    <article className="border-border rounded-surface bg-card flex flex-wrap gap-4 border p-4 sm:flex-nowrap">
      <div className="shrink-0">
        {url === null ? (
          <div className="bg-muted text-muted-foreground rounded-inner flex size-28 flex-col items-center justify-center gap-1">
            <FileText className="size-6" aria-hidden="true" />
            <span className="text-caption">{t('certification.documentMissing')}</span>
          </div>
        ) : isPicture ? (
          <a href={url} target="_blank" rel="noreferrer" className="block">
            <img
              src={url}
              alt={t('certification.documentAlt', { number: certification.certificateNumber })}
              className="border-border rounded-inner size-28 border object-cover"
              onError={() => {
                setImageFailed(true);
              }}
            />
          </a>
        ) : (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="bg-muted text-muted-foreground hover:text-foreground rounded-inner flex size-28 flex-col items-center justify-center gap-1"
          >
            <FileText className="size-6" aria-hidden="true" />
            <span className="text-caption">{t('certification.documentFile')}</span>
          </a>
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="warning">
            <Star className="text-ocop-star size-4" aria-hidden="true" />
            {t('ocop.stars', { count: certification.starRating })}
          </Badge>
          <Badge tone={tone}>{t(`certification.state.${expiry.state}`)}</Badge>
          {certification.status === 'VERIFIED' ? (
            <Badge tone="success">
              <ShieldCheck className="size-4" aria-hidden="true" />
              {t('certification.status.VERIFIED')}
            </Badge>
          ) : (
            <Badge tone="neutral">
              {certification.status === 'REVOKED'
                ? t('certification.status.REVOKED')
                : t('certification.status.PENDING')}
            </Badge>
          )}
        </div>

        {/* A definition list, not a table: two columns of label and value that
            re-flow to one on a phone without the cells losing their pairing. */}
        <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground text-caption">{t('certification.number')}</dt>
            <dd className="text-foreground text-label font-semibold">
              {certification.certificateNumber}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-caption">{t('certification.authority')}</dt>
            <dd className="text-foreground text-label">{certification.issuingAuthority}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-caption">{t('form.certIssuedAt')}</dt>
            <dd className="text-foreground text-label tabular-nums">
              {formatDate(i18n.language, certification.issuedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-caption">{t('form.certExpiresAt')}</dt>
            <dd className="text-foreground text-label tabular-nums">
              {formatDate(i18n.language, certification.expiresAt)}
              {expiry.state === 'EXPIRED' ? (
                <span className="text-destructive"> · {t('certification.expired')}</span>
              ) : (
                <span className="text-muted-foreground">
                  {' · '}
                  {t('certification.remaining', { days: expiry.daysRemaining })}
                </span>
              )}
            </dd>
          </div>
        </dl>

        {url === null ? null : (
          <a
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            {t('certification.documentOpen')}
          </a>
        )}
      </div>
    </article>
  );
}
