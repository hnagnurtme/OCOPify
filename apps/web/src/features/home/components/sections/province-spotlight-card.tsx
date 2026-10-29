import {
  ArrowRight,
  ChevronRight,
  Leaf,
  Loader2,
  MapPin,
  Package,
  ShoppingCartPlus,
  Star,
  Store,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { useAddToCart } from '@/features/cart';
import { useCatalogProducts, type CatalogFilterState } from '@/features/catalog';
import { getProvinceGeoMetadata } from '@/features/home/data/province-geo-metadata';
import type { ProvinceMapStatItem } from '@/features/home/types';
import { cn } from '@/lib/utils';
import { useToast } from '@/shared/ui';

export interface ProvinceSpotlightCardProps {
  selectedProvinceCode: string;
  starFilter?: number | null;
  provinceStat?: ProvinceMapStatItem | undefined;
  className?: string;
}

function formatVnd(priceMinor: number): string {
  return `${priceMinor.toLocaleString('vi-VN')}đ`;
}

export function ProvinceSpotlightCard({
  selectedProvinceCode,
  starFilter = null,
  provinceStat,
  className,
}: ProvinceSpotlightCardProps) {
  const { showToast } = useToast();
  const [addingVariantId, setAddingVariantId] = useState<string | null>(null);
  const addToCartMutation = useAddToCart();

  const meta = getProvinceGeoMetadata(selectedProvinceCode);

  const hasFiveStar = (provinceStat?.fiveStarCount ?? 0) > 0;
  const hasFourStar = (provinceStat?.fourStarCount ?? 0) > 0;
  const hasThreeStar = (provinceStat?.threeStarCount ?? 0) > 0;
  const highestStarTier = hasFiveStar ? 5 : hasFourStar ? 4 : hasThreeStar ? 3 : null;
  const displayStarTier = starFilter ?? highestStarTier;

  const cleanProvinceName = useMemo(() => {
    return meta.provinceName.replace(/^(Thành phố|Tỉnh)\s+/i, '');
  }, [meta.provinceName]);

  const ctaLabel = useMemo(() => {
    const starPart = starFilter !== null ? ` ${String(starFilter)} Sao` : '';
    return `Khám phá toàn bộ đặc sản${starPart} ${cleanProvinceName}`;
  }, [starFilter, cleanProvinceName]);

  const catalogFilter: CatalogFilterState = useMemo(
    () => ({
      q: '',
      category: '',
      region: '',
      provinces: [selectedProvinceCode],
      stars: starFilter ? ([starFilter] as (3 | 4 | 5)[]) : [],
      sort: 'soldCount',
      order: 'desc',
      page: 1,
      view: 'grid',
    }),
    [selectedProvinceCode, starFilter],
  );

  const { data: catalogData, isLoading: isProductsLoading } = useCatalogProducts(catalogFilter, 4);

  const products = catalogData?.data ?? [];
  const totalInProvince = provinceStat?.productCount ?? catalogData?.meta.total ?? 0;
  const matchingStarCount =
    starFilter === 5
      ? (provinceStat?.fiveStarCount ?? 0)
      : starFilter === 4
        ? (provinceStat?.fourStarCount ?? 0)
        : starFilter === 3
          ? (provinceStat?.threeStarCount ?? 0)
          : totalInProvince;

  const catalogHref = useMemo(() => {
    const params = new URLSearchParams();
    params.set('province', selectedProvinceCode);
    if (starFilter) {
      params.set('star', String(starFilter));
    }
    return `/catalog?${params.toString()}`;
  }, [selectedProvinceCode, starFilter]);

  const handleAddToCart = (variantId: string, productName: string) => {
    setAddingVariantId(variantId);
    addToCartMutation.mutate(
      { variantId, quantity: 1, buyNow: false },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: `Đã thêm "${productName}" vào giỏ hàng`,
          });
          setAddingVariantId(null);
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Không thể thêm sản phẩm vào giỏ',
          });
          setAddingVariantId(null);
        },
      },
    );
  };

  return (
    <div
      className={cn(
        'border-border/80 bg-card flex flex-col justify-between gap-6 rounded-3xl border p-5 shadow-xl transition-all duration-300 lg:p-7',
        className,
      )}
    >
      {/* 1. Header: Province Identity & Microclimate */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 text-primary ring-primary/20 flex size-12 shrink-0 items-center justify-center rounded-2xl ring-1">
              <MapPin className="size-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-foreground text-2xl font-bold tracking-tight">
                  {meta.provinceName}
                </h3>
                {displayStarTier !== null && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold',
                      displayStarTier === 5
                        ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]'
                        : displayStarTier === 4
                          ? 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]'
                          : 'border-[#FCD34D] bg-[#FEF3C7] text-[#B45309]',
                    )}
                  >
                    <Star className="size-3 fill-current" />
                    <span>{String(displayStarTier)} Sao</span>
                  </span>
                )}
              </div>
              <p className="text-muted-foreground mt-0.5 text-xs font-medium">
                {meta.climateSubtitle}
              </p>
            </div>
          </div>
        </div>

        {/* 2. Editorial Narrative Box */}
        <div className="bg-muted/40 border-border/60 relative rounded-2xl border p-4">
          <div className="text-primary mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
            <Leaf className="size-3.5" />
            <span>{meta.spotlightHeading}</span>
          </div>
          <p className="text-foreground/80 text-xs leading-relaxed sm:text-sm">
            {meta.storyDescription}
          </p>
        </div>
      </div>

      {/* 3. 2-Column KPI Stats: Sản phẩm & Nhà cung cấp */}
      <div className="grid grid-cols-2 gap-3">
        {/* Metric 1: Sản phẩm OCOP */}
        <div className="border-border/80 bg-muted/30 hover:border-primary/40 flex flex-col justify-between rounded-2xl border p-4 transition-all">
          <div>
            <div className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold">
              <Package className="text-primary size-4 shrink-0" />
              <span>Sản phẩm OCOP</span>
            </div>
            <div className="text-foreground mt-2 flex items-baseline gap-1.5 text-2xl font-black">
              <span>{provinceStat?.productCount ?? 0}</span>
              <span className="text-muted-foreground text-xs font-semibold">Sản phẩm</span>
            </div>
          </div>
          <div className="text-muted-foreground pt-1.5 text-[11px] font-medium">
            {matchingStarCount > 0 && starFilter ? (
              <span className="text-primary font-bold">
                {matchingStarCount} sản phẩm ({String(starFilter)} Sao)
              </span>
            ) : (provinceStat?.fiveStarCount ?? 0) > 0 || (provinceStat?.fourStarCount ?? 0) > 0 ? (
              <span>
                {(provinceStat?.fiveStarCount ?? 0) > 0 && (
                  <strong className="text-[#B45309]">{provinceStat?.fiveStarCount} (5 Sao)</strong>
                )}
                {(provinceStat?.fiveStarCount ?? 0) > 0 &&
                  (provinceStat?.fourStarCount ?? 0) > 0 && (
                    <span className="text-muted-foreground/40 mx-1">•</span>
                  )}
                {(provinceStat?.fourStarCount ?? 0) > 0 && (
                  <strong className="text-[#1D4ED8]">{provinceStat?.fourStarCount} (4 Sao)</strong>
                )}
              </span>
            ) : (
              <span>Đạt chuẩn OCOP Quốc gia</span>
            )}
          </div>
        </div>

        {/* Metric 2: Nhà cung cấp */}
        <div className="border-border/80 bg-muted/30 hover:border-primary/40 flex flex-col justify-between rounded-2xl border p-4 transition-all">
          <div>
            <div className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold">
              <Store className="text-primary size-4 shrink-0" />
              <span>Nhà cung cấp</span>
            </div>
            <div className="text-foreground mt-2 flex items-baseline gap-1.5 text-2xl font-black">
              <span>{provinceStat?.vendorCount ?? 0}</span>
              <span className="text-muted-foreground text-xs font-semibold">Đơn vị</span>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Featured 2x2 Products Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-foreground flex items-center gap-1.5 text-sm font-bold">
            <span>
              {starFilter
                ? `Đặc sản tiêu biểu OCOP ${String(starFilter)} Sao`
                : 'Đặc sản tiêu biểu'}
            </span>
            {products.length > 0 && (
              <span className="bg-primary/10 text-primary py-0.2 rounded-full px-2 text-xs font-semibold">
                {products.length}
              </span>
            )}
          </h4>
          <Link
            to={catalogHref}
            className="text-primary hover:text-primary-hover flex items-center gap-0.5 text-xs font-semibold transition-colors"
          >
            <span>Xem danh mục</span>
            <ChevronRight className="size-3.5" />
          </Link>
        </div>

        {/* Products Grid */}
        {isProductsLoading ? (
          <div className="grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="bg-muted/30 border-border/50 h-44 animate-pulse rounded-2xl border p-2"
              />
            ))}
          </div>
        ) : products.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {products.slice(0, 4).map((product) => {
              const isAddingThis = addingVariantId === product.defaultVariantId;
              const thumbObj =
                product.thumbnail &&
                typeof product.thumbnail === 'object' &&
                'url' in product.thumbnail
                  ? (product.thumbnail as { url: string; altText?: string })
                  : null;

              return (
                <div
                  key={product.id}
                  className="bg-card border-border/80 hover:border-primary/50 group relative flex flex-col justify-between overflow-hidden rounded-2xl border p-3 transition-all duration-200 hover:shadow-md"
                >
                  <div className="space-y-2">
                    {/* Thumbnail & Star Badge */}
                    <div className="bg-muted/60 relative aspect-video w-full overflow-hidden rounded-xl">
                      {thumbObj?.url ? (
                        <img
                          src={thumbObj.url}
                          alt={product.name}
                          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : (
                        <div className="text-muted-foreground/50 flex size-full items-center justify-center">
                          <Package className="size-8" />
                        </div>
                      )}

                      {/* OCOP Star Badge */}
                      <div className="absolute left-1.5 top-1.5 z-10">
                        <span
                          className={cn(
                            'shadow-xs inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold text-white',
                            product.ocopStarRating === 5
                              ? 'bg-[#F59E0B]'
                              : product.ocopStarRating === 4
                                ? 'bg-[#2563EB]'
                                : 'bg-[#059669]',
                          )}
                        >
                          <Star className="size-2.5 fill-current" />
                          <span>{String(product.ocopStarRating)} Sao</span>
                        </span>
                      </div>
                    </div>

                    {/* Product Name & Vendor */}
                    <div>
                      <div className="text-muted-foreground flex items-center gap-1 truncate text-[10px] font-medium">
                        <Store className="text-primary size-3 shrink-0" />
                        <span className="truncate">{product.vendor.displayName}</span>
                      </div>
                      <Link
                        to={`/products/${product.slug}`}
                        className="text-foreground hover:text-primary mt-0.5 line-clamp-2 text-xs font-bold transition-colors"
                      >
                        {product.name}
                      </Link>
                    </div>
                  </div>

                  {/* Price & Add to Cart button */}
                  <div className="border-border/40 mt-3 flex items-center justify-between border-t pt-2">
                    <span className="text-primary text-sm font-extrabold">
                      {formatVnd(product.priceMinor)}
                    </span>
                    <button
                      type="button"
                      disabled={isAddingThis}
                      onClick={() => {
                        handleAddToCart(product.defaultVariantId, product.name);
                      }}
                      className="bg-primary hover:bg-primary-hover shadow-xs flex size-8 cursor-pointer items-center justify-center rounded-xl text-white transition-all hover:scale-105 active:scale-95 disabled:opacity-60"
                      title={`Thêm "${product.name}" vào giỏ hàng`}
                      aria-label={`Thêm ${product.name} vào giỏ hàng`}
                    >
                      {isAddingThis ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <ShoppingCartPlus className="size-4" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-muted/30 border-border/60 space-y-2 rounded-2xl border p-6 text-center">
            <Package className="text-muted-foreground/60 mx-auto size-8" />
            <p className="text-muted-foreground text-xs">
              {starFilter
                ? `Hiện tại ${meta.provinceName} chưa có sản phẩm OCOP ${String(starFilter)} Sao được niêm yết.`
                : 'Đang cập nhật thêm sản phẩm OCOP đạt chuẩn cho khu vực này.'}
            </p>
          </div>
        )}
      </div>

      {/* 5. Bottom Full-Width CTA: Standardized 1-Line Height with Quantity Badge */}
      <Link
        to={catalogHref}
        title={ctaLabel}
        className="bg-primary hover:bg-primary-hover group flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl px-4 text-center font-bold text-white shadow-md transition-all hover:shadow-lg active:scale-[0.99]"
      >
        <span className="truncate text-xs font-bold sm:text-sm">{ctaLabel}</span>
        {matchingStarCount > 0 && (
          <span className="shrink-0 rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold text-white">
            {matchingStarCount}
          </span>
        )}
        <ArrowRight className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1" />
      </Link>
    </div>
  );
}
