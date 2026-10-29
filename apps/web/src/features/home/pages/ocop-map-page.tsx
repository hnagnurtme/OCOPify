import { ChevronRight, Home, Map } from 'lucide-react';
import { Link } from 'react-router-dom';

import { useInitBrowsingSession } from '@/features/home/api';
import {
  OcopInteractiveMapSection,
  StorefrontFooter,
  StorefrontHeader,
} from '@/features/home/components';

export function OcopMapPage() {
  // Tự động khởi tạo phiên duyệt web ẩn danh an toàn
  useInitBrowsingSession();

  return (
    <div className="text-foreground selection:bg-primary-light selection:text-primary flex min-h-screen flex-col bg-white font-sans antialiased">
      {/* 1. Header & Navigation Bar */}
      <StorefrontHeader />

      {/* 2. Breadcrumb bar */}
      <div className="border-border/60 bg-muted/30 border-b">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 py-3 text-xs sm:px-6 lg:px-8">
          <Link
            to="/"
            className="text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
          >
            <Home className="size-3.5" />
            <span>Trang chủ</span>
          </Link>
          <ChevronRight className="text-muted-foreground/60 size-3" />
          <div className="text-foreground flex items-center gap-1 font-bold">
            <Map className="text-primary size-3.5" />
            <span>Bản đồ Nông sản OCOP</span>
          </div>
        </div>
      </div>

      {/* 3. Main Interactive Map Section */}
      <main className="flex-1 pb-16">
        <OcopInteractiveMapSection />
      </main>

      {/* 4. Footer */}
      <StorefrontFooter />
    </div>
  );
}
