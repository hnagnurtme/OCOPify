import { CheckCircle2, MapPin, MessageSquare, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { useChatDockStore } from '@/features/chat';
import { useVendorDetail } from '@/features/products/api/use-vendor-detail';
import type { ProductDetailItem } from '@/features/products/types';

export interface CooperativeCardProps {
  product: ProductDetailItem;
}

export function CooperativeCard({ product }: CooperativeCardProps) {
  const { t } = useTranslation('product');
  const navigate = useNavigate();
  const { openChatWithVendor } = useChatDockStore();

  const { data: vendor } = useVendorDetail(product.vendor.slug);

  const vendorLocation =
    vendor?.location && typeof vendor.location === 'object' && 'provinceName' in vendor.location
      ? (vendor.location as { provinceName: string })
      : undefined;

  const vendorLogo =
    vendor?.logo && typeof vendor.logo === 'object' && 'url' in vendor.logo
      ? (vendor.logo as { url: string })
      : undefined;

  const vendorName = vendor?.displayName ?? product.vendor.displayName;
  const provinceName = vendorLocation?.provinceName ?? product.origin?.provinceName;
  const regionName = product.origin?.regionName;
  const fullAddress = provinceName
    ? regionName
      ? `${provinceName} (${regionName})`
      : provinceName
    : 'Việt Nam';

  const ratingValue = vendor?.ratingAverage
    ? Number(vendor.ratingAverage).toFixed(1)
    : product.ratingAverage
      ? Number(product.ratingAverage).toFixed(1)
      : null;

  const productsCount = vendor?.publishedProductCount ?? 1;

  const logoUrl =
    vendorLogo?.url ??
    product.thumbnail?.url ??
    'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=120&q=80';

  const defaultVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0];

  const handleConsult = () => {
    openChatWithVendor({
      vendor: {
        id: vendor?.id ?? product.vendor.id,
        slug: product.vendor.slug,
        name: vendorName,
        logoUrl,
      },
      product: {
        id: product.id,
        slug: product.slug,
        name: product.name,
        thumbnailUrl: product.thumbnail?.url ?? logoUrl,
        priceMinor: defaultVariant ? defaultVariant.priceMinor : 0,
        ocopStarRating: product.ocopStarRating,
      },
    });
    void navigate(`/chat?vendor=${product.vendor.slug}&productId=${product.id}`);
  };

  return (
    <div className="border-border bg-card shadow-xs rounded-overlay flex flex-col justify-between gap-4 border p-5 md:flex-row md:items-center">
      {/* Left: Cooperative Profile */}
      <div className="flex items-center gap-4">
        {/* Avatar / Logo */}
        <div className="border-border rounded-pill bg-primary-50 relative flex size-14 shrink-0 items-center justify-center overflow-hidden border">
          <img src={logoUrl} alt={vendorName} className="h-full w-full object-cover" />
          <span className="shadow-xs rounded-pill bg-primary absolute bottom-0 right-0 flex size-4 items-center justify-center text-white">
            <CheckCircle2 className="size-3 stroke-[3]" />
          </span>
        </div>

        {/* Info */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-foreground text-body sm:text-heading font-bold">{vendorName}</h3>
            {product.ocopStarRating && (
              <span className="text-caption rounded-pill border-ocop-star bg-ocop-star-light text-ocop-star-foreground border px-2 py-0.5 font-bold">
                OCOP {product.ocopStarRating} Sao
              </span>
            )}
          </div>

          <div className="text-muted-foreground text-label flex items-center gap-1.5">
            <MapPin className="text-primary size-3.5 shrink-0" />
            <span className="truncate">{fullAddress}</span>
          </div>

          <div className="text-caption text-muted-foreground flex items-center gap-3 pt-0.5">
            <span className="text-foreground font-medium">
              {ratingValue === null
                ? t('purchase.noReviews')
                : t('vendor.rating', { rating: ratingValue })}
            </span>
            <span>•</span>
            <span>{t('vendor.productsCount', { count: productsCount })}</span>
          </div>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2.5 sm:self-end md:self-center">
        <button
          type="button"
          onClick={handleConsult}
          className="shadow-2xs rounded-overlay text-label border-primary text-primary hover:bg-primary-50 flex items-center gap-2 border bg-white px-4 py-2.5 font-bold transition-colors active:scale-95"
        >
          <MessageSquare className="size-4" />
          <span>{t('vendor.consult')}</span>
        </button>

        <Link
          to={`/vendors/${product.vendor.slug}`}
          className="shadow-2xs rounded-overlay text-label bg-primary hover:bg-primary-800 flex items-center gap-2 px-4 py-2.5 font-bold text-white transition-colors active:scale-95"
        >
          <Store className="size-4" />
          <span>{t('vendor.visitShop')}</span>
        </Link>
      </div>
    </div>
  );
}
