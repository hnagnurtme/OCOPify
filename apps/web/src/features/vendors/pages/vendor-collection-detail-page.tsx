import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { ProductCard, StorefrontFooter, StorefrontHeader } from '@/features/home';
import { useVendorCollectionDetail, useVendorDetail } from '@/features/vendors/api';
import { VendorCollectionHero } from '@/features/vendors/components/collections/vendor-collection-hero';
import { VendorRelatedCollections } from '@/features/vendors/components/collections/vendor-related-collections';
import { VendorHeaderCard } from '@/features/vendors/components/header/vendor-header-card';
import { VendorTabNav } from '@/features/vendors/components/header/vendor-tab-nav';
import { VendorPagination } from '@/features/vendors/components/shared/vendor-pagination';
import type { VendorTabType } from '@/features/vendors/types';
import { PageLoader } from '@/shared/ui/page-loader';

export function VendorCollectionDetailPage() {
  const { slug, collectionSlug } = useParams<{ slug: string; collectionSlug: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation('vendor');
  const [page, setPage] = useState<number>(1);

  const { data: vendor, isLoading: isVendorLoading } = useVendorDetail(slug);
  const {
    data: collectionDetail,
    isLoading: isCollectionLoading,
    isError,
    error,
  } = useVendorCollectionDetail(slug, collectionSlug, page, 8);

  const handleTabChange = (tab: VendorTabType) => {
    if (!slug) return;
    if (tab === 'storefront') {
      void navigate(`/vendors/${slug}`);
    } else {
      void navigate(`/vendors/${slug}?tab=${tab}`);
    }
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [collectionSlug, page]);

  if (isVendorLoading || isCollectionLoading) {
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

  if (isError || !collectionDetail || !vendor) {
    return (
      <div className="bg-background flex min-h-screen flex-col">
        <StorefrontHeader />
        <main className="flex flex-1 flex-col items-center justify-center py-20 text-center">
          <h2 className="text-foreground text-heading font-bold">Không tìm thấy bộ sưu tập</h2>
          <p className="text-muted-foreground text-body mt-2">
            {error?.message ?? 'Bộ sưu tập không tồn tại hoặc đã bị xóa.'}
          </p>
          <Link
            to={slug ? `/vendors/${slug}?tab=collections` : '/'}
            className="rounded-overlay text-body bg-primary hover:bg-primary-800 mt-6 px-6 py-2.5 font-semibold text-white transition-colors"
          >
            Quay lại danh sách bộ sưu tập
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

          {/* 2. Tab Navigation (Collections tab is active) */}
          <VendorTabNav activeTab="collections" onTabChange={handleTabChange} />

          {/* 3. Hero Banner with Breadcrumb matching Figma */}
          <VendorCollectionHero collection={collectionDetail} vendorSlug={vendor.slug} />

          {/* 4. Products in Collection Grid */}
          <section className="my-10">
            <h2 className="text-foreground text-heading sm:text-title mb-6 font-bold">
              {t('collections.productsInCollection')}
            </h2>

            {collectionDetail.products.length === 0 ? (
              <div className="text-muted-foreground py-16 text-center">
                <p className="text-body font-medium">{t('collections.emptyProducts')}</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4">
                  {collectionDetail.products.map((prod) => (
                    <ProductCard
                      key={prod.id}
                      product={{
                        id: prod.id,
                        slug: prod.slug,
                        name: prod.name,
                        summary: '',
                        thumbnail: prod.thumbnail,
                        origin: prod.provinceName
                          ? {
                              provinceName: prod.provinceName,
                              provinceCode: '',
                              regionCode: '',
                              regionName: '',
                            }
                          : null,
                        vendor: {
                          id: collectionDetail.vendor.id,
                          slug: collectionDetail.vendor.slug,
                          displayName: collectionDetail.vendor.displayName,
                        },
                        ocopStarRating: prod.ocopStarRating,
                        defaultVariantId: '',
                        defaultVariantName: '',
                        priceMinor: prod.priceMinor,
                        currencyCode: 'VND',
                        soldCount: prod.soldCount,
                        ratingAverage: prod.ratingAverage,
                        ratingCount: prod.ratingCount,
                      }}
                    />
                  ))}
                </div>

                <VendorPagination
                  currentPage={page}
                  totalPages={collectionDetail.productsMeta.totalPages}
                  onPageChange={setPage}
                />
              </>
            )}
          </section>

          {/* 5. Related Collections Section */}
          <VendorRelatedCollections
            collections={collectionDetail.otherCollections}
            vendorSlug={vendor.slug}
          />
        </div>
      </main>

      <StorefrontFooter />
    </div>
  );
}
