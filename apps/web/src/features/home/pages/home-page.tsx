import { useInitBrowsingSession } from '@/features/home/api';
import {
  FeaturedProductsSection,
  FlashSaleSection,
  HeroSection,
  HomeBannersSection,
  HomeSectionsBlock,
  RecommendationsSection,
  StorefrontFooter,
  StorefrontHeader,
  StoriesSection,
  VendorsSection,
} from '@/features/home/components';

export function HomePage() {
  // Tự động khởi tạo phiên duyệt web ẩn danh an toàn cho khách vãng lai
  useInitBrowsingSession();

  return (
    <div className="text-foreground selection:bg-primary-light selection:text-primary flex min-h-screen flex-col bg-white font-sans antialiased">
      {/* 1. Header & Navigation Bar matching Figma 2:1098 / 179:800 */}
      <StorefrontHeader />

      {/* 2. Main Content Sections matching Figma Container 53:398 */}
      <main className="flex-1 pb-12">
        {/* SECTION 1: Banner Hero tĩnh sát lề matching Figma 53:399 */}
        <HeroSection />

        {/* SECTION 3: Flash Sale Mùa Vụ matching Figma 53:529 */}
        <FlashSaleSection />

        {/* SECTION 4: Gợi Ý Cho Bạn (10 Products Grid) matching Figma 53:558 */}
        <RecommendationsSection />

        {/* Phân khu Nổi bật do quản trị sàn sắp xếp (plan/09 Q39), theo thứ tự đã đặt */}
        <HomeSectionsBlock />

        {/* SECTION 5: Sản Phẩm OCOP 5 Sao Tiêu Biểu matching Figma 53:595 */}
        <FeaturedProductsSection />

        {/* SECTION 7: Cửa Hàng Hợp Tác Xã Nổi Bật matching Figma 53:793 */}
        <VendorsSection />

        {/* SECTION 8: Câu Chuyện OCOP Bản Sắc matching Figma 53:922 */}
        <StoriesSection />

        {/* Banner quảng bá do quản trị sàn đăng tại /admin/storefront; ẩn khi chưa có banner */}
        <HomeBannersSection />
      </main>

      {/* 3. Footer matching Figma 185:3608 / 181:1051 */}
      <StorefrontFooter />
    </div>
  );
}
