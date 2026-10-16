import { Award, ChevronLeft, ChevronRight, QrCode, Search } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ProductDetailItem, PublicImage } from '@/features/products/types';
import { cn } from '@/lib/utils';

import { ImageLightboxModal } from './image-lightbox-modal';
import { QrTraceModal } from './qr-trace-modal';

export interface ProductGalleryProps {
  product: ProductDetailItem;
}

export function ProductGallery({ product }: ProductGalleryProps) {
  const { t } = useTranslation('product');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);

  const fallbackImage: PublicImage = {
    url: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=800&q=80',
    altText: product.name,
  };

  const allImages: PublicImage[] =
    product.images.length > 0
      ? product.images
      : product.thumbnail
        ? [product.thumbnail]
        : [fallbackImage];

  const activeImage: PublicImage = allImages[selectedIndex] ?? allImages[0] ?? fallbackImage;

  const handlePrev = () => {
    setSelectedIndex((prev) => (prev === 0 ? allImages.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setSelectedIndex((prev) => (prev === allImages.length - 1 ? 0 : prev + 1));
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Main Image Frame */}
      <div className="border-border bg-muted/20 shadow-xs rounded-overlay relative aspect-square w-full overflow-hidden border">
        {/* OCOP Badge Floating on Top Left */}
        {product.ocopStarRating && (
          <div className="backdrop-blur-xs rounded-pill shadow-raised text-label border-ocop-star/80 text-ocop-star-foreground absolute left-3 top-3 z-10 flex items-center gap-1.5 border bg-white/95 px-3 py-1 font-bold">
            <Award aria-hidden="true" className="text-ocop-star size-4" />
            <span>{t('badge.ocopNational', { stars: product.ocopStarRating })}</span>
          </div>
        )}

        {/* Main Image */}
        <img
          src={activeImage.url}
          alt={activeImage.altText}
          className="h-full w-full object-cover transition-transform duration-300 hover:scale-105"
        />

        {/* Bottom Floating Action Buttons */}
        <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2">
          {/* Zoom button */}
          <button
            type="button"
            onClick={() => {
              setIsLightboxOpen(true);
            }}
            className="border-border text-foreground backdrop-blur-xs rounded-overlay shadow-raised flex size-9 items-center justify-center border bg-white/90 transition-colors hover:bg-white"
            title={t('gallery.zoom')}
          >
            <Search className="size-4" />
          </button>

          {/* Trace QR Digital Stamp button */}
          <button
            type="button"
            onClick={() => {
              setIsQrModalOpen(true);
            }}
            className="backdrop-blur-xs rounded-overlay shadow-raised text-label border-primary-300/80 text-primary-800 hover:bg-primary-50 hover:text-primary-900 flex items-center gap-1.5 border bg-white/95 px-3 py-1.5 font-bold transition-all"
          >
            <QrCode className="text-primary size-4" />
            <span>{t('gallery.traceQr')}</span>
          </button>
        </div>
      </div>

      {/* Thumbnails Carousel Bar */}
      {allImages.length > 1 && (
        <div className="relative flex items-center gap-2">
          {allImages.length > 5 && (
            <button
              type="button"
              onClick={handlePrev}
              className="border-border bg-card text-foreground shadow-2xs hover:bg-muted rounded-surface flex size-8 shrink-0 items-center justify-center border"
              title={t('gallery.prev')}
            >
              <ChevronLeft className="size-4" />
            </button>
          )}

          <div className="scrollbar-none flex flex-1 items-center gap-2 overflow-x-auto py-1">
            {allImages.map((img, index) => {
              const isActive = index === selectedIndex;
              return (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => {
                    setSelectedIndex(index);
                  }}
                  className={cn(
                    'rounded-overlay relative aspect-square size-16 shrink-0 overflow-hidden border transition-all duration-150',
                    isActive
                      ? 'border-primary ring-primary/20 shadow-xs border-2 ring-2'
                      : 'border-border/80 opacity-70 hover:opacity-100',
                  )}
                >
                  <img src={img.url} alt={img.altText} className="h-full w-full object-cover" />
                </button>
              );
            })}
          </div>

          {allImages.length > 5 && (
            <button
              type="button"
              onClick={handleNext}
              className="border-border bg-card text-foreground shadow-2xs hover:bg-muted rounded-surface flex size-8 shrink-0 items-center justify-center border"
              title={t('gallery.next')}
            >
              <ChevronRight className="size-4" />
            </button>
          )}
        </div>
      )}

      {/* Lightbox Modal */}
      <ImageLightboxModal
        isOpen={isLightboxOpen}
        onClose={() => {
          setIsLightboxOpen(false);
        }}
        imageUrl={activeImage.url}
        altText={activeImage.altText}
        title={product.name}
      />

      {/* QR Trace Modal */}
      <QrTraceModal
        isOpen={isQrModalOpen}
        onClose={() => {
          setIsQrModalOpen(false);
        }}
        product={product}
      />
    </div>
  );
}
