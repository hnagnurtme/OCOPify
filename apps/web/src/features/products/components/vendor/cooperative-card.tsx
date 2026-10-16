import { CheckCircle2, MapPin, MessageSquare, Store } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useVendorDetail } from '@/features/products/api/use-vendor-detail';
import type { ProductDetailItem } from '@/features/products/types';
import { useToast } from '@/shared/ui/use-toast';

export interface CooperativeCardProps {
  product: ProductDetailItem;
}

export function CooperativeCard({ product }: CooperativeCardProps) {
  const { t } = useTranslation('product');
  const { showToast } = useToast();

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
      : '5.0';

  const productsCount = vendor?.publishedProductCount ?? 1;

  const logoUrl =
    vendorLogo?.url ??
    product.thumbnail?.url ??
    'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?auto=format&fit=crop&w=120&q=80';

  const handleConsult = () => {
    showToast({
      type: 'info',
      message: `Đang kết nối tới tổng đài hỗ trợ của ${vendorName}...`,
    });
  };

  return (
    <div className="border-border bg-card shadow-xs flex flex-col justify-between gap-4 rounded-2xl border p-5 md:flex-row md:items-center">
      {/* Left: Cooperative Profile */}
      <div className="flex items-center gap-4">
        {/* Avatar / Logo */}
        <div className="border-border relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-emerald-50">
          <img src={logoUrl} alt={vendorName} className="h-full w-full object-cover" />
          <span className="shadow-xs absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white">
            <CheckCircle2 className="h-3 w-3 stroke-[3]" />
          </span>
        </div>

        {/* Info */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-foreground text-base font-bold sm:text-lg">{vendorName}</h3>
            {product.ocopStarRating && (
              <span className="text-2xs rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 font-bold text-amber-700">
                OCOP {product.ocopStarRating} Sao
              </span>
            )}
          </div>

          <div className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span className="truncate">{fullAddress}</span>
          </div>

          <div className="text-2xs text-muted-foreground flex items-center gap-3 pt-0.5">
            <span className="text-foreground font-medium">
              {t('vendor.rating', { rating: ratingValue })}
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
          className="shadow-2xs flex items-center gap-2 rounded-xl border border-[#15803D] bg-white px-4 py-2.5 text-xs font-bold text-[#15803D] transition-colors hover:bg-emerald-50 active:scale-95"
        >
          <MessageSquare className="h-4 w-4" />
          <span>{t('vendor.consult')}</span>
        </button>

        <Link
          to={`/vendors/${product.vendor.slug}`}
          className="shadow-2xs flex items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#166534] active:scale-95"
        >
          <Store className="h-4 w-4" />
          <span>{t('vendor.visitShop')}</span>
        </Link>
      </div>
    </div>
  );
}
