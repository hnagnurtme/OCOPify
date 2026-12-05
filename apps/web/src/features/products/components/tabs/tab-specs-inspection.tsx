import { ExternalLink, FileCheck, FileText, ShieldCheck, Sparkles, ZoomIn } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ImageLightboxModal } from '@/features/products/components/gallery/image-lightbox-modal';
import type { ProductDetailItem } from '@/features/products/types';
import { buttonVariants } from '@/shared/ui';

export interface TabSpecsInspectionProps {
  product: ProductDetailItem;
}

function looksLikePdf(url: string | null | undefined): boolean {
  if (!url) return false;
  const path = url.split('?')[0]?.toLowerCase() ?? '';
  return path.endsWith('.pdf');
}

export function TabSpecsInspection({ product }: TabSpecsInspectionProps) {
  const { t } = useTranslation('product');
  const [isCertLightboxOpen, setIsCertLightboxOpen] = useState(false);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const rawDocumentUrl = product.certification.documentUrl ?? null;
  const isPdfDocument = looksLikePdf(rawDocumentUrl);
  const hasImageError = rawDocumentUrl !== null && failedUrl === rawDocumentUrl;
  const canRenderImage = rawDocumentUrl !== null && !isPdfDocument && !hasImageError;

  const certNumber = product.certification.certificateNumber;
  const authority = product.certification.issuingAuthority;
  const issuedDateLabel = new Date(product.certification.issuedAt).toLocaleDateString('vi-VN');
  const expiresDateLabel = new Date(product.certification.expiresAt).toLocaleDateString('vi-VN');

  const specsRows = [
    {
      label: t('specs.productName'),
      value: product.name,
      isHighlighted: false,
    },
    {
      label: t('specs.materialArea'),
      value: product.origin
        ? `${product.origin.provinceName} (Vùng ${product.origin.regionName})`
        : 'Việt Nam',
      isHighlighted: false,
    },
    {
      label: 'Chủ thể OCOP',
      value: product.vendor.displayName,
      isHighlighted: false,
    },
    {
      label: t('specs.certification'),
      value: `OCOP ${String(product.ocopStarRating)} Sao Quốc Gia (QĐ số: ${certNumber})`,
      isHighlighted: true,
    },
    {
      label: 'Cơ quan cấp chứng nhận',
      value: authority,
      isHighlighted: false,
    },
    {
      label: 'Thời hạn chứng nhận',
      value: `Từ ${issuedDateLabel} đến ${expiresDateLabel}`,
      isHighlighted: false,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Left Column: Specifications Table & Producer Description (7 cols) */}
      <div className="space-y-6 lg:col-span-7">
        <div>
          <h3 className="text-foreground text-body mb-3 font-bold">{t('specs.tableTitle')}</h3>
          <div className="border-border bg-card rounded-overlay overflow-hidden border">
            <table className="text-label sm:text-body w-full text-left">
              <tbody className="divide-border divide-y">
                {specsRows.map((row, idx) => (
                  <tr key={row.label} className={idx % 2 === 0 ? 'bg-muted/10' : 'bg-transparent'}>
                    <td className="text-muted-foreground w-1/3 p-3 font-medium">{row.label}</td>
                    <td
                      className={`p-3 font-medium ${
                        row.isHighlighted ? 'text-primary font-bold' : 'text-foreground'
                      }`}
                    >
                      {row.value}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Dynamic Producer Description & Guide Box */}
        {product.description && (
          <div className="rounded-overlay border-primary-100 bg-primary-50 border p-5">
            <div className="text-body text-primary mb-3 flex items-center gap-2 font-bold">
              <Sparkles className="size-4" aria-hidden="true" />
              <span>Mô tả & Hướng dẫn sử dụng</span>
            </div>
            <div className="text-foreground/80 text-label sm:text-body whitespace-pre-line leading-relaxed">
              {product.description}
            </div>
          </div>
        )}
      </div>

      {/* Right Column: OCOP Certificate (5 cols) */}
      <div className="lg:col-span-5">
        <div className="border-border bg-muted/30 rounded-overlay border p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-foreground text-body font-bold">{t('specs.certTitle')}</h3>
            <span className="text-caption rounded-pill border-ocop-star bg-ocop-star-light text-ocop-star-foreground flex items-center gap-1 border px-2.5 py-0.5 font-bold">
              <FileCheck className="text-ocop-star size-3.5" aria-hidden="true" />
              <span>OCOP {product.ocopStarRating} Sao</span>
            </span>
          </div>

          {canRenderImage && rawDocumentUrl ? (
            <button
              type="button"
              onClick={() => {
                setIsCertLightboxOpen(true);
              }}
              className="border-border bg-card shadow-xs rounded-overlay hover:shadow-raised group relative aspect-[3/4] w-full cursor-pointer overflow-hidden border text-left transition-transform duration-200"
            >
              <img
                src={rawDocumentUrl}
                alt={`Giấy chứng nhận OCOP ${product.name}`}
                onError={() => {
                  setFailedUrl(rawDocumentUrl);
                }}
                className="group-hover:scale-102 size-full object-contain transition-transform duration-300"
              />
              {/* Hover overlay hint */}
              <div className="bg-foreground/40 absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                <span className="text-foreground bg-card/95 rounded-overlay shadow-floating text-label flex items-center gap-1.5 px-3 py-1.5 font-bold">
                  <ZoomIn className="text-primary size-4" aria-hidden="true" />
                  <span>{t('specs.viewCertificate')}</span>
                </span>
              </div>
            </button>
          ) : (
            <div className="border-border bg-card rounded-overlay flex flex-col items-center justify-center gap-3 border border-dashed px-5 py-8 text-center">
              <div className="bg-primary-50 text-primary rounded-pill flex size-12 items-center justify-center">
                {isPdfDocument ? (
                  <FileText className="size-6" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="size-6" aria-hidden="true" />
                )}
              </div>

              <div className="space-y-1">
                <p className="text-foreground text-body font-semibold">
                  Quyết định số: {certNumber}
                </p>
                <p className="text-muted-foreground text-label">{authority}</p>
                <p className="text-muted-foreground text-caption tabular-nums">
                  Hiệu lực: {issuedDateLabel} – {expiresDateLabel}
                </p>
              </div>

              <p className="text-muted-foreground text-caption max-w-xs leading-relaxed">
                {rawDocumentUrl === null
                  ? t('specs.certEmpty')
                  : isPdfDocument
                    ? t('specs.certPdfHint')
                    : t('specs.certUnavailable')}
              </p>

              {rawDocumentUrl ? (
                <a
                  href={rawDocumentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                  <span>{t('specs.openDocument')}</span>
                </a>
              ) : null}
            </div>
          )}

          {/* Caption */}
          <div className="text-muted-foreground text-label mt-3 space-y-0.5 text-center">
            <p className="text-foreground font-bold">
              Giấy chứng nhận sản phẩm OCOP {product.ocopStarRating} Sao Quốc Gia
            </p>
            <p className="text-caption text-muted-foreground">
              {authority} • Quyết định số: {certNumber}
            </p>
          </div>
        </div>
      </div>

      {/* Lightbox Modal */}
      {canRenderImage && rawDocumentUrl ? (
        <ImageLightboxModal
          isOpen={isCertLightboxOpen}
          onClose={() => {
            setIsCertLightboxOpen(false);
          }}
          imageUrl={rawDocumentUrl}
          altText="Giấy chứng nhận OCOP"
          title={`Chứng nhận OCOP - ${product.name}`}
        />
      ) : null}
    </div>
  );
}
