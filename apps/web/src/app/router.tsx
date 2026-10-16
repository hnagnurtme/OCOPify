import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import { ErrorBoundary } from './components/error-boundary';
import { PageLoader } from './components/page-loader';
import { RouteGuard } from './components/route-guard';

const HomePage = lazy(() =>
  import('@/features/home').then((module) => ({ default: module.HomePage })),
);

const LoginPage = lazy(() =>
  import('@/features/auth').then((module) => ({ default: module.LoginPage })),
);

const RegisterPage = lazy(() =>
  import('@/features/auth').then((module) => ({ default: module.RegisterPage })),
);

const StatusPage = lazy(() =>
  import('@/features/status').then((module) => ({ default: module.StatusPage })),
);

const ProductDetailPage = lazy(() =>
  import('@/features/products').then((module) => ({ default: module.ProductDetailPage })),
);

const VendorDetailPage = lazy(() =>
  import('@/features/vendors').then((module) => ({ default: module.VendorDetailPage })),
);

const VendorCollectionDetailPage = lazy(() =>
  import('@/features/vendors').then((module) => ({ default: module.VendorCollectionDetailPage })),
);

export function AppRouter() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/products/:slug" element={<ProductDetailPage />} />
          <Route path="/vendors/:slug" element={<VendorDetailPage />} />
          <Route
            path="/vendors/:slug/collections/:collectionSlug"
            element={<VendorCollectionDetailPage />}
          />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/status" element={<StatusPage />} />
          <Route
            path="/vendor/*"
            element={
              <RouteGuard allowedRoles={['VENDOR_ADMIN', 'VENDOR_STAFF']}>
                <div className="p-8 text-center text-xl font-bold">
                  Dashboard Quản Trị HTX (Coming Soon)
                </div>
              </RouteGuard>
            }
          />
          <Route
            path="/admin/*"
            element={
              <RouteGuard allowedRoles={['PLATFORM_ADMIN']}>
                <div className="p-8 text-center text-xl font-bold">
                  Dashboard Quản Trị Toàn Sàn (Coming Soon)
                </div>
              </RouteGuard>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
