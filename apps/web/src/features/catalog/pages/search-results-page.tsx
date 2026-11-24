import { RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useAddToCart } from '@/features/cart';
import { useCatalogProducts, useCatalogProvinces, useCatalogRegions } from '@/features/catalog/api';
import {
  ActiveFilterStrip,
  CatalogProductCard,
  FilterDrawer,
  FilterSidebar,
  ResultControlBar,
  SearchHeroBar,
} from '@/features/catalog/components';
import { useCatalogFilters } from '@/features/catalog/hooks';
import type { ProductCardDto } from '@/features/catalog/types';
import {
  StorefrontFooter,
  StorefrontHeader,
  useCategories,
  useInitBrowsingSession,
} from '@/features/home';
import { Button, EmptyState, ErrorState, Pagination, Skeleton, useToast } from '@/shared/ui';

export function SearchResultsPage() {
  useInitBrowsingSession();
  const { showToast } = useToast();
  const addToCartMutation = useAddToCart();
  const [addingVariantId, setAddingVariantId] = useState<string | null>(null);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  const {
    filters,
    setQuery,
    setCategory,
    setRegion,
    toggleProvince,
    toggleStar,
    setPriceRange,
    setSort,
    setPage,
    setView,
    clearAllFilters,
  } = useCatalogFilters();

  const { data: catalogData, isLoading, isError, refetch } = useCatalogProducts(filters, 12);
  const { data: dbRegions = [] } = useCatalogRegions();
  const { data: dbProvinces = [] } = useCatalogProvinces(filters.region || undefined);
  const { data: categories = [] } = useCategories();

  const regionNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    dbRegions.forEach((r) => {
      map[r.code] = r.name;
    });
    return map;
  }, [dbRegions]);

  const provinceNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    dbProvinces.forEach((p) => {
      map[p.code] = p.name;
    });
    return map;
  }, [dbProvinces]);

  // The URL carries the slug; show the category's name, falling back to the
  // slug while categories load or when the slug matches none.
  const categoryName = filters.category
    ? (categories.find((c) => c.slug === filters.category)?.name ?? filters.category)
    : undefined;

  const items = catalogData?.data ?? [];
  const meta = catalogData?.meta ?? {
    page: filters.page,
    limit: 12,
    total: 0,
    totalPages: 0,
  };

  const paginationSummary = useMemo(() => {
    if (meta.total === 0) return 'Không có kết quả';
    const start = (filters.page - 1) * meta.limit + 1;
    const end = Math.min(filters.page * meta.limit, meta.total);
    return `Hiển thị ${String(start)} - ${String(end)} trên tổng số ${String(meta.total)} nông đặc sản OCOP`;
  }, [filters.page, meta.limit, meta.total]);

  const handleAddToCart = (product: ProductCardDto) => {
    if (!product.defaultVariantId) {
      showToast({
        type: 'error',
        message: 'Sản phẩm này hiện chưa có biến thể khả dụng',
      });
      return;
    }

    if (addToCartMutation.isPending) return;

    setAddingVariantId(product.defaultVariantId);
    addToCartMutation.mutate(
      {
        variantId: product.defaultVariantId,
        quantity: 1,
      },
      {
        onSuccess: () => {
          showToast({
            type: 'success',
            message: `Đã thêm "${product.name}" vào giỏ hàng thành công!`,
          });
          setAddingVariantId(null);
        },
        onError: (err) => {
          showToast({
            type: 'error',
            message: err.message || 'Không thể thêm sản phẩm vào giỏ hàng',
          });
          setAddingVariantId(null);
        },
      },
    );
  };

  return (
    <div className="bg-background flex min-h-screen flex-col">
      {/* 1. Global Storefront Navigation Header */}
      <StorefrontHeader />

      {/* 2. Breadcrumbs & Prominent Search Bar */}
      <SearchHeroBar query={filters.q} onSearch={setQuery} categoryName={categoryName} />

      {/* 3. Main Search Body */}
      <main className="flex-1">
        <div className="container mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {/* Result Bar & Control Strip */}
          <ResultControlBar
            total={meta.total}
            query={filters.q}
            sort={filters.sort}
            order={filters.order}
            view={filters.view}
            onSortChange={setSort}
            onViewChange={setView}
            onOpenMobileFilters={() => {
              setIsMobileFilterOpen(true);
            }}
          />

          {/* Active Filter Chips Strip */}
          <ActiveFilterStrip
            filters={filters}
            onRemoveRegion={() => {
              setRegion('');
            }}
            onRemoveStar={(star) => {
              toggleStar(star);
            }}
            onRemovePrice={() => {
              setPriceRange(undefined, undefined);
            }}
            onRemoveProvince={(code) => {
              toggleProvince(code);
            }}
            onRemoveCategory={() => {
              setCategory('');
            }}
            onClearAll={clearAllFilters}
            regionNameMap={regionNameMap}
            provinceNameMap={provinceNameMap}
            categoryName={categoryName}
            className="mb-6"
          />

          {/* 2-Column Bento Layout */}
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: Filter Sidebar (Desktop only) */}
            <div className="hidden lg:col-span-4 lg:block xl:col-span-3">
              <div className="sticky top-20">
                <FilterSidebar
                  filters={filters}
                  totalResults={meta.total}
                  onToggleStar={toggleStar}
                  onSelectRegion={setRegion}
                  onToggleProvince={toggleProvince}
                  onApplyPriceRange={setPriceRange}
                  onResetAll={clearAllFilters}
                />
              </div>
            </div>

            {/* Right Column: Catalog Grid & Pagination */}
            <div className="col-span-1 flex flex-col gap-8 lg:col-span-8 xl:col-span-9">
              {/* Error State */}
              {isError && (
                <ErrorState
                  title="Không thể tải danh sách sản phẩm"
                  description="Đã xảy ra lỗi trong quá trình kết nối với máy chủ. Vui lòng thử lại sau giây lát."
                  action={
                    <Button
                      type="button"
                      variant="primary"
                      onClick={() => {
                        void refetch();
                      }}
                      className="rounded-surface flex items-center gap-1.5"
                    >
                      <RotateCcw className="size-4" />
                      <span>Thử lại</span>
                    </Button>
                  }
                />
              )}

              {/* Loading Skeletons */}
              {isLoading && (
                <div
                  className={
                    filters.view === 'grid'
                      ? 'grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3'
                      : 'flex flex-col gap-4'
                  }
                >
                  {Array.from({ length: 6 }, (_, idx) => (
                    <div
                      key={`skel-${String(idx)}`}
                      className="bg-background border-border/40 rounded-surface shadow-xs flex flex-col gap-3 overflow-hidden border p-4"
                    >
                      <Skeleton className="rounded-surface aspect-square w-full" />
                      <div className="flex items-center justify-between">
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-4 w-16" />
                      </div>
                      <Skeleton className="h-5 w-full" />
                      <Skeleton className="h-4 w-3/4" />
                      <div className="flex items-baseline justify-between pt-2">
                        <Skeleton className="h-6 w-24" />
                        <Skeleton className="h-4 w-16" />
                      </div>
                      <Skeleton className="rounded-control h-9 w-full" />
                    </div>
                  ))}
                </div>
              )}

              {/* Empty State */}
              {!isLoading && !isError && items.length === 0 && (
                <EmptyState
                  icon={<Search className="text-muted-foreground/60 size-12" />}
                  title="Không tìm thấy nông đặc sản phù hợp"
                  description={
                    filters.q
                      ? `Không có sản phẩm nào phù hợp với từ khóa "${filters.q}" và các bộ lọc bạn đã chọn.`
                      : 'Không có sản phẩm nào phù hợp với bộ lọc hiện tại. Hãy thử mở rộng khoảng giá hoặc chọn vùng miền khác.'
                  }
                  action={
                    <Button
                      type="button"
                      variant="primary"
                      onClick={clearAllFilters}
                      className="rounded-surface"
                    >
                      Xóa tất cả bộ lọc
                    </Button>
                  }
                />
              )}

              {/* Products List/Grid */}
              {!isLoading && !isError && items.length > 0 && (
                <>
                  <div
                    className={
                      filters.view === 'grid'
                        ? 'grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3'
                        : 'flex flex-col gap-4'
                    }
                  >
                    {items.map((prod) => (
                      <CatalogProductCard
                        key={prod.id}
                        product={prod}
                        view={filters.view}
                        isAdding={addingVariantId === prod.defaultVariantId}
                        onAddToCart={handleAddToCart}
                      />
                    ))}
                  </div>

                  {/* Pagination */}
                  {meta.totalPages > 1 && (
                    <div className="border-border/40 border-t pt-6">
                      <Pagination
                        page={filters.page}
                        totalPages={meta.totalPages}
                        summary={paginationSummary}
                        previousLabel="Trang trước"
                        nextLabel="Trang sau"
                        onPageChange={setPage}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* 4. Mobile Filter Drawer (< lg screens) */}
      <FilterDrawer
        isOpen={isMobileFilterOpen}
        onClose={() => {
          setIsMobileFilterOpen(false);
        }}
        filters={filters}
        totalResults={meta.total}
        onToggleStar={toggleStar}
        onSelectRegion={setRegion}
        onToggleProvince={toggleProvince}
        onApplyPriceRange={setPriceRange}
        onResetAll={clearAllFilters}
      />

      {/* 5. Global Storefront Footer */}
      <StorefrontFooter />
    </div>
  );
}
