import { ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { StorefrontFooter, StorefrontHeader } from '@/features/home';
import { useProductDetail } from '@/features/products/api/use-product-detail';
import { ProductGallery } from '@/features/products/components/gallery/product-gallery';
import { ProductPurchaseBox } from '@/features/products/components/purchase/product-purchase-box';
import { RelatedProductsSection } from '@/features/products/components/related/related-products-section';
import {
  ProductTabsNav,
  type ProductTabType,
} from '@/features/products/components/tabs/product-tabs-nav';
import { TabOcopStory } from '@/features/products/components/tabs/tab-ocop-story';
import { TabProductReviews } from '@/features/products/components/tabs/tab-product-reviews';
import { TabSpecsInspection } from '@/features/products/components/tabs/tab-specs-inspection';
import { CooperativeCard } from '@/features/products/components/vendor/cooperative-card';
import { PageLoader } from '@/shared/ui/page-loader';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [activeTab, setActiveTab] = useState<ProductTabType>('specs');
  const tabsSectionRef = useRef<HTMLDivElement>(null);

  const { data: product, isLoading, isError, error } = useProductDetail(slug);

  const handleReviewsClick = () => {
    setActiveTab('reviews');
    tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (isLoading) {
    return (
      <div className="bg-background flex min-h-screen flex-col">
        <StorefrontHeader />
        <main className="flex flex-1 items-center justify-center py-20">
          <PageLoader />
        </main>
        <StorefrontFooter />
      </div>
    );
  }

  if (isError || !product) {
    return (
      <div className="bg-background flex min-h-screen flex-col">
        <StorefrontHeader />
        <main className="flex flex-1 flex-col items-center justify-center py-20 text-center">
          <h2 className="text-foreground text-heading font-bold">Không tìm thấy sản phẩm</h2>
          <p className="text-muted-foreground text-body mt-2">
            {error?.message ?? 'Sản phẩm không tồn tại hoặc đã ngừng kinh doanh.'}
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
      {/* Storefront Header */}
      <StorefrontHeader />

      {/* Main Container */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="text-muted-foreground text-label mb-6 flex items-center gap-1.5"
        >
          <Link to="/" className="hover:text-foreground transition-colors">
            Trang chủ
          </Link>
          <ChevronRight className="size-3.5" />
          <Link
            to={`/categories/${product.category.slug}`}
            className="hover:text-foreground transition-colors"
          >
            {product.category.name}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="text-foreground max-w-[240px] truncate font-semibold sm:max-w-md">
            {product.name}
          </span>
        </nav>

        {/* 1. Main Hero Section (Gallery on Left, Purchase Box on Right) */}
        <section className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-12">
          {/* Column Left: Image Gallery & Badges */}
          <ProductGallery product={product} />

          {/* Column Right: Information, Variants & Purchase */}
          <ProductPurchaseBox product={product} onReviewsClick={handleReviewsClick} />
        </section>

        {/* 2. Cooperative Profile Card */}
        <div className="mt-10">
          <CooperativeCard product={product} />
        </div>

        {/* 3. Product Tabs Section */}
        <section ref={tabsSectionRef} className="mt-10 scroll-mt-20 space-y-6">
          <ProductTabsNav
            activeTab={activeTab}
            onTabChange={setActiveTab}
            reviewsCount={product.ratingCount}
          />

          {/* Tab 1: Specs & Inspection */}
          {activeTab === 'specs' && <TabSpecsInspection product={product} />}

          {/* Tab 2: Terroir OCOP Story */}
          {activeTab === 'story' && <TabOcopStory product={product} />}

          {/* Tab 3: Customer Reviews */}
          {activeTab === 'reviews' && <TabProductReviews product={product} />}
        </section>

        {/* 4. Related Cooperative Products */}
        <div className="mb-8 mt-14">
          <RelatedProductsSection product={product} />
        </div>
      </main>

      {/* Storefront Footer */}
      <StorefrontFooter />
    </div>
  );
}
