import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from '@/features/auth';
import { StatusPage } from '@/features/status';
import { RouteGuard } from './components/route-guard';
import { useAuthStore } from '@/entities/session/store';

// Component trang chủ tạm thời
function HomePage(): React.JSX.Element {
  const { isAuthenticated, user, clearAuth } = useAuthStore();

  return (
    <div className="bg-background flex min-h-screen flex-col items-center justify-center p-6 text-center">
      <div className="border-border bg-card max-w-md rounded-2xl border p-8 shadow-sm">
        <h1 className="text-foreground text-2xl font-bold">Sàn Thương Mại Điện Tử OCOPify</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          Chào mừng bạn đến với nền tảng nông sản đặc sản OCOP Việt Nam.
        </p>

        {isAuthenticated && user ? (
          <div className="bg-primary-subtle mt-6 rounded-xl p-4 text-left text-xs">
            <p className="text-primary font-semibold">Đã đăng nhập:</p>
            <p className="text-foreground mt-1">Họ tên: {user.fullName}</p>
            <p className="text-foreground">Email: {user.email}</p>
            <p className="text-foreground">
              Vai trò: <span className="font-bold">{user.role}</span>
            </p>
            <button
              type="button"
              onClick={clearAuth}
              className="bg-destructive text-destructive-foreground mt-4 w-full rounded-lg py-2 text-xs font-semibold hover:opacity-90"
            >
              Đăng xuất
            </button>
          </div>
        ) : (
          <div className="mt-6">
            <a
              href="/login"
              className="bg-primary text-primary-foreground hover:bg-primary-hover inline-flex w-full justify-center rounded-xl py-3 text-sm font-semibold shadow-sm"
            >
              Đi đến trang Đăng nhập
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

export function AppRouter(): React.JSX.Element {
  return (
    <Routes>
      {/* 1. Trang chủ mặc định */}
      <Route path="/" element={<HomePage />} />

      {/* 2. Trang Đăng nhập (Công khai) */}
      <Route path="/login" element={<LoginPage />} />

      {/* 3. Trang kiểm tra server */}
      <Route path="/status" element={<StatusPage />} />

      {/* 4. Ví dụ Route nội bộ Kênh Người Bán HTX (Bảo vệ bằng RouteGuard) */}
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

      {/* 5. Ví dụ Route Quản trị sàn Admin (Chỉ PLATFORM_ADMIN) */}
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

      {/* 6. Route 404 - Không tìm thấy trang thì tự động chuyển về trang chủ */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
