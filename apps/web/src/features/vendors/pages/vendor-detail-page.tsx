import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import { ProductCard, StorefrontFooter, StorefrontHeader } from '@/features/home';
import {
  useVendorCollections,
  useVendorCategories,
  useVendorDetail,
  useVendorProducts,
  useVendorStory,
  useVendorVouchers,
} from '@/features/vendors/api';
import { VendorCollectionsList } from '@/features/vendors/components/collections/vendor-collections-list';
import { VendorHeaderCard } from '@/features/vendors/components/header/vendor-header-card';
import { VendorTabNav } from '@/features/vendors/components/header/vendor-tab-nav';
import { VendorSortToolbar } from '@/features/vendors/components/products/vendor-sort-toolbar';
import { VendorPagination } from '@/features/vendors/components/shared/vendor-pagination';
import { VendorSidebarFilter } from '@/features/vendors/components/shared/vendor-sidebar-filter';
import { VendorStorySection } from '@/features/vendors/components/storefront/vendor-story-section';
import { VendorVouchersCarousel } from '@/features/vendors/components/storefront/vendor-vouchers-carousel';
import type { ProductSortOption, VendorTabType } from '@/features/vendors/types';
import { PageLoader } from '@/shared/ui/page-loader';

export function VendorDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useTranslation('vendor');

  // Active Tab from URL query or default to storefront
  const tabParam = searchParams.get('tab') as VendorTabType | null;
  const activeTab: VendorTabType =
    tabParam === 'products' || tabParam === 'collections' ? tabParam : 'storefront';

  const handleTabChange = (newTab: VendorTabType) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (newTab === 'storefront') {
          next.delete('tab');
        } else {
          next.set('tab', newTab);
        }
        return next;
      },
      { replace: true },
    );
  };

  // Filters state
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | undefined>(undefined);
  const [minPrice, setMinPrice] = useState<number | undefined>(undefined);
  const [maxPrice, setMaxPrice] = useState<number | undefined>(undefined);
  const [sortOption, setSortOption] = useState<ProductSortOption>('popular');
  const [page, setPage] = useState<number>(1);
  const [collectionPage, setCollectionPage] = useState<number>(1);

  // Reset page when category or price changes
  const handleSelectCategory = (catSlug: string | undefined) => {
    setSelectedCategorySlug(catSlug);
    setPage(1);
  };

  const handleApplyPriceFilter = (min: number | undefined, max: number | undefined) => {
    setMinPrice(min);
    setMaxPrice(max);
    setPage(1);
  };

  // Map sort options to API parameters
  const getSortParams = (): {
    sortBy?: 'publishedAt' | 'price' | 'featuredOrder';
    sortOrder?: 'asc' | 'desc';
  } => {
    switch (sortOption) {
      case 'newest':
        return { sortBy: 'publishedAt', sortOrder: 'desc' };
      case 'bestselling':
        return { sortBy: 'featuredOrder', sortOrder: 'asc' };
      case 'price_asc':
        return { sortBy: 'price', sortOrder: 'asc' };
      case 'price_desc':
        return { sortBy: 'price', sortOrder: 'desc' };
      case 'popular':
      default:
        return { sortBy: 'featuredOrder', sortOrder: 'desc' };
    }
  };

  // Queries
  const { data: vendor, isLoading: isVendorLoading, isError, error } = useVendorDetail(slug);
  const { data: vouchers, isLoading: isVouchersLoading } = useVendorVouchers(slug);
  const { data: story } = useVendorStory(slug);
  const { data: vendorCategories = [], isLoading: isVendorCategoriesLoading } =
    useVendorCategories(slug);

  // Tab 1: Featured Products (limit 8) & Tab 2: All Products (limit 12)
  const sortParams = getSortParams();
  const { data: productsData, isLoading: isProductsLoading } = useVendorProducts({
    slug,
    page,
    limit: activeTab === 'storefront' ? 8 : 12,
    categorySlug: selectedCategorySlug,
    minPriceMinor: minPrice,
    maxPriceMinor: maxPrice,
    ...sortParams,
  });

  // Tab 3: Collections
  const { data: collectionsData, isLoading: isCollectionsLoading } = useVendorCollections(
    slug,
    collectionPage,
    6,
  );

  // Scroll to top on page or tab change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab, page, collectionPage]);

  if (isVendorLoading) {
    return (
      <div className="bg-background flex min-h-screen flex-col">
        <StorefrontHeader />
        <main className="flex flex-1 items-center justify-center py-24">
          <PageLoader />
        </main>
        <StorefrontFooter />
      </div>
    );
  }

  if (isError || !vendor) {
    return (
      <div className="bg-background flex min-h-screen flex-col">
        <StorefrontHeader />
        <main className="flex flex-1 flex-col items-center justify-center py-20 text-center">
          <h2 className="text-foreground text-heading font-bold">Không tìm thấy gian hàng</h2>
          <p className="text-muted-foreground text-body mt-2">
            {error?.message ?? 'Gian hàng không tồn tại hoặc đã ngừng hoạt động.'}
          </p>
          <Link
            to="/"
            className="rounded-overlay text-body mt-6 bg-[#15803D] px-6 py-2.5 font-semibold text-white transition-colors hover:bg-[#166534]"
          >
            Quay lại trang chủ
          </Link>
        </main>
        <StorefrontFooter />
      </div>
    );
  }

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <StorefrontHeader />

      <main className="flex-1 pb-16 pt-6">
        <div className="container mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* 1. Common Vendor Header Card */}
          <VendorHeaderCard vendor={vendor} />

          {/* 2. Navigation Tab Bar */}
          <VendorTabNav activeTab={activeTab} onTabChange={handleTabChange} />

          {/* =============================================================== */}
          {/* TAB 1: GIAN HÀNG (Storefront Home)                              */}
          {/* =============================================================== */}
          {activeTab === 'storefront' && (
            <div className="mt-4">
              {/* Exclusive Vouchers Carousel */}
              <VendorVouchersCarousel vouchers={vouchers} isLoading={isVouchersLoading} />

              {/* Main 2-column Layout */}
              <div className="mt-6 flex flex-col gap-8 lg:flex-row">
                {/* Left Sidebar Filter */}
                <VendorSidebarFilter
                  categories={vendorCategories}
                  isLoadingCategories={isVendorCategoriesLoading}
                  selectedCategorySlug={selectedCategorySlug}
                  onSelectCategory={handleSelectCategory}
                  minPrice={minPrice}
                  maxPrice={maxPrice}
                  onApplyPriceFilter={handleApplyPriceFilter}
                />

                {/* Right Content: Featured Products Grid */}
                <div className="flex-1">
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-foreground text-heading sm:text-heading font-bold">
                      {t('storefront.featuredProducts')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        handleTabChange('products');
                      }}
                      className="text-label sm:text-body font-bold text-[#15803D] hover:underline"
                    >
                      {t('storefront.viewAll')}
                    </button>
                  </div>

                  {isProductsLoading ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                        <div
                          key={i}
                          className="bg-muted/50 rounded-overlay aspect-[3/4] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : !productsData?.items || productsData.items.length === 0 ? (
                    <div className="text-muted-foreground py-16 text-center">
                      <p className="text-body font-medium">{t('storefront.noProducts')}</p>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                        {productsData.items.map((prod) => (
                          <ProductCard key={prod.id} product={prod} />
                        ))}
                      </div>

                      <VendorPagination
                        currentPage={page}
                        totalPages={productsData.totalPages}
                        onPageChange={setPage}
                      />
                    </>
                  )}
                </div>
              </div>

              {/* Cooperative Story Section */}
              <VendorStorySection story={story} vendor={vendor} />
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: TẤT CẢ SẢN PHẨM (All Products)                           */}
          {/* =============================================================== */}
          {activeTab === 'products' && (
            <div className="mt-6 flex flex-col gap-8 lg:flex-row">
              {/* Left Sidebar Filter */}
              <VendorSidebarFilter
                categories={vendorCategories}
                isLoadingCategories={isVendorCategoriesLoading}
                selectedCategorySlug={selectedCategorySlug}
                onSelectCategory={handleSelectCategory}
                minPrice={minPrice}
                maxPrice={maxPrice}
                onApplyPriceFilter={handleApplyPriceFilter}
              />

              {/* Right Content: Sort Bar + 12 Products Grid */}
              <div className="flex-1">
                <VendorSortToolbar currentSort={sortOption} onSortChange={setSortOption} />

                {isProductsLoading ? (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => (
                      <div
                        key={i}
                        className="bg-muted/50 rounded-overlay aspect-[3/4] animate-pulse"
                      />
                    ))}
                  </div>
                ) : !productsData?.items || productsData.items.length === 0 ? (
                  <div className="text-muted-foreground py-16 text-center">
                    <p className="text-body font-medium">{t('storefront.noProducts')}</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
                      {productsData.items.map((prod) => (
                        <ProductCard key={prod.id} product={prod} />
                      ))}
                    </div>

                    <VendorPagination
                      currentPage={page}
                      totalPages={productsData.totalPages}
                      onPageChange={setPage}
                    />
                  </>
                )}
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: BỘ SƯU TẬP (Collections Overview)                        */}
          {/* =============================================================== */}
          {activeTab === 'collections' && (
            <div className="mt-4">
              <VendorCollectionsList
                collections={collectionsData?.items}
                isLoading={isCollectionsLoading}
                vendorSlug={vendor.slug}
                currentPage={collectionPage}
                totalPages={collectionsData?.totalPages ?? 1}
                onPageChange={setCollectionPage}
              />
            </div>
          )}
        </div>
      </main>

      <StorefrontFooter />
    </div>
  );
}
