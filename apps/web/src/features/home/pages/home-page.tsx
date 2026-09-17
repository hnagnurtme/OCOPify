import { Link } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';

export function HomePage() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);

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
              className="bg-destructive text-destructive-foreground mt-4 w-full cursor-pointer rounded-lg py-2 text-xs font-semibold hover:opacity-90"
            >
              Đăng xuất
            </button>
          </div>
        ) : (
          <div className="mt-6">
            <Link
              to="/login"
              className="bg-primary text-primary-foreground hover:bg-primary-hover inline-flex w-full justify-center rounded-xl py-3 text-sm font-semibold shadow-sm"
            >
              Đi đến trang Đăng nhập
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
