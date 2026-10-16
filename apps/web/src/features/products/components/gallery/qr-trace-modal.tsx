import { CheckCircle2, QrCode, ShieldCheck, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { ProductDetailItem } from '@/features/products/types';

export interface QrTraceModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: ProductDetailItem;
}

export function QrTraceModal({ isOpen, onClose, product }: QrTraceModalProps) {
  const { t } = useTranslation('product');

  if (!isOpen) return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        className="backdrop-blur-xs fixed inset-0 bg-black/60"
        role="button"
        tabIndex={0}
        onClick={() => {
          onClose();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || e.key === 'Enter') {
            onClose();
          }
        }}
        aria-label="Đóng cửa sổ"
      />

      <div className="border-border bg-card rounded-overlay shadow-overlay relative z-10 w-full max-w-lg border p-6">
        {/* Header */}
        <div className="border-border flex items-center justify-between border-b pb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-overlay bg-primary-50 text-primary flex size-10 items-center justify-center">
              <QrCode className="size-5" />
            </div>
            <div>
              <h3 className="text-foreground text-body font-bold">{t('traceModal.title')}</h3>
              <p className="text-muted-foreground text-label">{t('traceModal.subtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
            className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-surface p-1.5 transition-colors"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="space-y-4 py-4">
          {/* QR Code Display Box */}
          <div className="rounded-overlay border-primary-100 bg-primary-50 flex flex-col items-center justify-center border p-5 text-center">
            <div className="border-border shadow-xs rounded-overlay border bg-white p-3">
              <svg
                className="size-36"
                viewBox="0 0 100 100"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <rect width="100" height="100" fill="white" />
                <rect x="5" y="5" width="26" height="26" rx="4" fill="#15803D" />
                <rect x="9" y="9" width="18" height="18" rx="2" fill="white" />
                <rect x="13" y="13" width="10" height="10" rx="1" fill="#15803D" />

                <rect x="69" y="5" width="26" height="26" rx="4" fill="#15803D" />
                <rect x="73" y="9" width="18" height="18" rx="2" fill="white" />
                <rect x="77" y="13" width="10" height="10" rx="1" fill="#15803D" />

                <rect x="5" y="69" width="26" height="26" rx="4" fill="#15803D" />
                <rect x="9" y="73" width="18" height="18" rx="2" fill="white" />
                <rect x="13" y="77" width="10" height="10" rx="1" fill="#15803D" />

                <rect x="36" y="8" width="8" height="8" fill="#15803D" />
                <rect x="48" y="14" width="12" height="6" fill="#15803D" />
                <rect x="36" y="24" width="16" height="7" fill="#15803D" />
                <rect x="8" y="36" width="14" height="8" fill="#15803D" />
                <rect x="28" y="36" width="10" height="10" fill="#15803D" />
                <rect x="44" y="36" width="12" height="12" rx="2" fill="#166534" />
                <rect x="62" y="36" width="8" height="18" fill="#15803D" />
                <rect x="76" y="36" width="16" height="8" fill="#15803D" />
                <rect x="8" y="48" width="8" height="14" fill="#15803D" />
                <rect x="22" y="52" width="16" height="8" fill="#15803D" />
                <rect x="76" y="48" width="16" height="10" fill="#15803D" />
                <rect x="36" y="62" width="10" height="12" fill="#15803D" />
                <rect x="52" y="62" width="18" height="8" fill="#15803D" />
                <rect x="76" y="64" width="16" height="16" fill="#15803D" />
                <rect x="36" y="78" width="16" height="8" fill="#15803D" />
                <rect x="58" y="76" width="12" height="16" fill="#15803D" />
                <circle cx="50" cy="50" r="4" fill="#F59E0B" />
              </svg>
            </div>
            <div className="text-label text-primary-800 mt-2.5 flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="text-primary size-4" />
              <span>Tem số điện tử hợp lệ: {product.certification.certificateNumber}</span>
            </div>
            <span className="text-caption text-muted-foreground mt-0.5 truncate">{currentUrl}</span>
          </div>

          {/* Details Table */}
          <div className="divide-border border-border bg-card rounded-overlay text-label divide-y border">
            <div className="flex justify-between p-2.5">
              <span className="text-muted-foreground">{t('traceModal.product')}:</span>
              <span className="text-foreground text-right font-semibold">{product.name}</span>
            </div>
            <div className="flex justify-between p-2.5">
              <span className="text-muted-foreground">{t('traceModal.vendor')}:</span>
              <span className="text-foreground text-right font-semibold">
                {product.vendor.displayName}
              </span>
            </div>
            {product.origin && (
              <div className="flex justify-between p-2.5">
                <span className="text-muted-foreground">{t('traceModal.origin')}:</span>
                <span className="text-foreground font-semibold">
                  {product.origin.provinceName} ({product.origin.regionName})
                </span>
              </div>
            )}
            <div className="flex justify-between p-2.5">
              <span className="text-muted-foreground">{t('traceModal.starRating')}:</span>
              <span className="text-ocop-star font-bold">
                ⭐ OCOP {product.ocopStarRating} Sao Quốc Gia
              </span>
            </div>
            <div className="flex justify-between p-2.5">
              <span className="text-muted-foreground">{t('traceModal.authority')}:</span>
              <span className="text-foreground text-right font-medium">
                {product.certification.issuingAuthority}
              </span>
            </div>
            <div className="flex justify-between p-2.5">
              <span className="text-muted-foreground">{t('traceModal.validUntil')}:</span>
              <span className="text-foreground font-medium">
                {product.certification.expiresAt
                  ? new Date(product.certification.expiresAt).toLocaleDateString('vi-VN')
                  : '31/12/2026'}
              </span>
            </div>
          </div>

          {/* Verification Badge Notice */}
          <div className="rounded-overlay text-label border-ocop-star/60 bg-ocop-star-light/80 text-ocop-star-foreground flex items-start gap-2.5 border p-3">
            <ShieldCheck className="text-ocop-star mt-0.5 size-4 shrink-0" />
            <p className="leading-relaxed">{t('traceModal.verifiedNotice')}</p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
            className="bg-muted text-foreground hover:bg-muted/80 rounded-overlay text-body px-5 py-2 font-semibold transition-colors"
          >
            {t('traceModal.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
