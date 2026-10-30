import { ArrowRight, Loader2, PackagePlus, Plus, Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { useAddToCart } from '@/features/cart/api';
import { formatVnd, type ProductCardItem } from '@/features/home';
import { useVendorProducts } from '@/features/vendors';
import { useToast } from '@/shared/ui';

export interface VendorQuickBundleDrawerProps {
  isOpen: boolean;
  vendorId: string;
  vendorSlug: string;
  vendorName?: string;
  existingProductIds?: string[];
}

export function VendorQuickBundleDrawer({
  isOpen,
  vendorId,
  vendorSlug,
  existingProductIds = [],
}: VendorQuickBundleDrawerProps) {
  const { t } = useTranslation('cart');
  const { showToast } = useToast();
  const addToCartMutation = useAddToCart();

  const { data: vendorProductsData, isLoading } = useVendorProducts({
    slug: vendorSlug,
    limit: 6,
  });

  if (!isOpen) {
    return null;
  }

  const items = vendorProductsData?.items ?? [];
  const filteredProducts = items.filter((item) => !existingProductIds.includes(item.id));

  const handleQuickAdd = (product: ProductCardItem) => {
    if (!product.defaultVariantId) {
      return;
    }

    addToCartMutation.mutate(
      {
        variantId: product.defaultVariantId,
        quantity: 1,
      },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: t('vendor.addedSuccess', { productName: product.name }),
          });
        },
      },
    );
  };

  return (
    <div
      data-testid={`vendor-quick-bundle-drawer-${vendorId}`}
      className="border-border/80 bg-background/60 mt-3 rounded-xl border p-3.5 transition-all"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="text-foreground flex items-center gap-1.5 text-xs font-bold">
          <PackagePlus className="text-primary size-4" />
          <span>{t('vendor.bundleMore')}</span>
        </div>

        <Link
          to={`/vendors/${vendorSlug}`}
          data-testid={`vendor-storefront-upsell-link-${vendorId}`}
          className="text-primary hover:text-primary-hover flex items-center gap-1 text-xs font-semibold hover:underline"
        >
          <span>{t('vendor.viewStorefront')}</span>
          <ArrowRight className="size-3" />
        </Link>
      </div>

      {/* Body: Loading / Empty / Products Grid */}
      {isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center py-6">
          <Loader2 className="size-5 animate-spin" />
        </div>
      ) : filteredProducts.length === 0 ? (
        <p className="text-muted-foreground py-2 text-center text-xs">
          {t('vendor.noMoreProducts')}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredProducts.map((product) => {
            const isAdding = addToCartMutation.isPending;
            const thumbObj =
              product.thumbnail &&
              typeof product.thumbnail === 'object' &&
              'url' in product.thumbnail
                ? (product.thumbnail as { url: string; altText?: string })
                : null;
            const thumbnailUrl: string = thumbObj?.url ?? '/images/product-placeholder.png';
            const imageAltText: string = thumbObj?.altText ?? product.name;

            return (
              <div
                key={product.id}
                className="border-border hover:border-primary/40 shadow-2xs flex items-center gap-2.5 rounded-lg border bg-white p-2.5 transition-colors"
              >
                {/* Thumbnail */}
                <Link to={`/products/${product.slug}`} className="shrink-0">
                  <img
                    src={thumbnailUrl}
                    alt={imageAltText}
                    className="border-border/50 size-12 rounded-md border object-cover"
                    loading="lazy"
                  />
                </Link>

                {/* Details */}
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/products/${product.slug}`}
                    className="text-foreground hover:text-primary line-clamp-1 text-xs font-semibold transition-colors"
                    title={product.name}
                  >
                    {product.name}
                  </Link>

                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="text-primary text-xs font-bold">
                      {formatVnd(product.priceMinor)}
                    </span>
                    {product.ocopStarRating && product.ocopStarRating > 0 && (
                      <span className="py-0.2 inline-flex items-center gap-0.5 rounded border border-amber-200/60 bg-amber-50 px-1 text-[10px] font-medium text-amber-700">
                        <Star className="size-2.5 fill-amber-500 text-amber-500" />
                        {product.ocopStarRating}★
                      </span>
                    )}
                  </div>
                </div>

                {/* Quick Add Button */}
                <button
                  type="button"
                  data-testid={`quick-bundle-add-btn-${product.id}`}
                  onClick={() => {
                    handleQuickAdd(product);
                  }}
                  disabled={isAdding}
                  className="bg-primary/10 text-primary hover:bg-primary shrink-0 rounded-md p-1.5 transition-colors hover:text-white disabled:opacity-50"
                  title={t('vendor.quickAdd')}
                >
                  <Plus className="size-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
