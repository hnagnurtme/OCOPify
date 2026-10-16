import { FileCheck, Sparkles, ZoomIn } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ImageLightboxModal } from '@/features/products/components/gallery/image-lightbox-modal';
import type { ProductDetailItem } from '@/features/products/types';

export interface TabSpecsInspectionProps {
  product: ProductDetailItem;
}

export function TabSpecsInspection({ product }: TabSpecsInspectionProps) {
  const { t } = useTranslation('product');
  const [isCertLightboxOpen, setIsCertLightboxOpen] = useState(false);

  // Fallback to high-res certificate sample scan if documentUrl is not yet uploaded
  const certImageUrl =
    product.certification.documentUrl ??
    'https://images.unsplash.com/photo-1589829545856-d10d557cf95f?auto=format&fit=crop&w=800&q=80';

  const certNumber = product.certification.certificateNumber;
  const authority = product.certification.issuingAuthority;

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
      value: `Từ ${new Date(product.certification.issuedAt).toLocaleDateString('vi-VN')} đến ${new Date(product.certification.expiresAt).toLocaleDateString('vi-VN')}`,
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
              <Sparkles className="size-4" />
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
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-foreground text-body font-bold">{t('specs.certTitle')}</h3>
            <span className="text-caption rounded-pill border-ocop-star bg-ocop-star-light text-ocop-star-foreground flex items-center gap-1 border px-2.5 py-0.5 font-bold">
              <FileCheck className="text-ocop-star size-3.5" />
              <span>OCOP {product.ocopStarRating} Sao</span>
            </span>
          </div>

          {/* Certificate Scan Container */}
          <button
            type="button"
            onClick={() => {
              setIsCertLightboxOpen(true);
            }}
            className="border-border shadow-xs rounded-overlay hover:shadow-raised group relative aspect-[3/4] w-full cursor-pointer overflow-hidden border bg-white text-left transition-transform duration-200"
          >
            <img
              src={certImageUrl}
              alt={`Giấy chứng nhận OCOP ${product.name}`}
              className="group-hover:scale-102 h-full w-full object-cover transition-transform duration-300"
            />
            {/* Hover overlay hint */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
              <span className="text-foreground rounded-overlay shadow-floating text-label flex items-center gap-1.5 bg-white/95 px-3 py-1.5 font-bold">
                <ZoomIn className="text-primary size-4" />
                <span>{t('specs.viewCertificate')}</span>
              </span>
            </div>
          </button>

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
      <ImageLightboxModal
        isOpen={isCertLightboxOpen}
        onClose={() => {
          setIsCertLightboxOpen(false);
        }}
        imageUrl={certImageUrl}
        altText="Giấy chứng nhận OCOP"
        title={`Chứng nhận OCOP - ${product.name}`}
      />
    </div>
  );
}
