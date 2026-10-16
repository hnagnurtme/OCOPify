import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

import { ProductCard } from '@/features/home';
import { useVendorProducts } from '@/features/products/api/use-vendor-products';
import type { ProductDetailItem } from '@/features/products/types';

export interface RelatedProductsSectionProps {
  product: ProductDetailItem;
}

export function RelatedProductsSection({ product }: RelatedProductsSectionProps) {
  const { t } = useTranslation('product');

  const vendorSlug = product.vendor.slug;
  const vendorName = product.vendor.displayName;

  // Request up to 12 vendor products so we can fill the 5-column grid cleanly after removing current product
  const { data: vendorProductsResult, isLoading } = useVendorProducts(vendorSlug, 12);
  const relatedProducts = vendorProductsResult?.items ?? [];
  const totalCount = vendorProductsResult?.total ?? relatedProducts.length;

  // Filter out the current product from related items, display up to 5 items to fill the row
  const displayProducts = relatedProducts.filter((p) => p.id !== product.id).slice(0, 5);

  if (!isLoading && displayProducts.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4 pt-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-foreground text-heading sm:text-title font-bold tracking-tight">
          {t('related.title', { vendor: vendorName })}
        </h2>

        <Link
          to={`/vendors/${vendorSlug}`}
          className="text-body flex items-center gap-1 font-semibold text-[#15803D] hover:underline"
        >
          <span>{t('related.viewAll', { count: totalCount })}</span>
          <ArrowRight className="size-4" />
        </Link>
      </div>

      {/* Grid of Product Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
        {displayProducts.map((item) => (
          <ProductCard key={item.id} product={item} trackingSource="HOME_RECOMMENDATIONS" />
        ))}
      </div>
    </section>
  );
}
