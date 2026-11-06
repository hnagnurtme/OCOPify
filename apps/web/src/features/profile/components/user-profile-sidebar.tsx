import { ChevronDown, ChevronRight, Edit2, Store } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import { useUserProfile } from '@/features/profile/api';
import { useAbility } from '@/lib/auth';
import { cn } from '@/lib/utils';
import { Badge, Button } from '@/shared/ui';

export function UserProfileSidebar() {
  const { t } = useTranslation('profile');
  const ability = useAbility();
  const location = useLocation();
  const navigate = useNavigate();
  const authUser = useAuthStore((s) => s.user);
  const { data: profile } = useUserProfile();

  const user = profile ?? authUser;
  const currentPath = location.pathname;

  const isAccountActive =
    currentPath === '/profile' ||
    currentPath === '/profile/banks' ||
    currentPath === '/profile/addresses' ||
    currentPath === '/profile/password';

  const [isAccountOpen, setIsAccountOpen] = useState(true);

  const handleBecomeVendor = () => {
    if (ability.can('manage', 'Product')) {
      void navigate('/vendor');
      return;
    }
    void navigate('/vendor/apply');
  };

  const navItems = [
    {
      label: t('sidebar.orders'),
      path: '/profile/orders',
      isActive: currentPath === '/profile/orders',
    },
    {
      label: t('sidebar.notifications'),
      path: '/profile/notifications',
      isActive: currentPath === '/profile/notifications',
    },
    {
      label: t('sidebar.vouchers'),
      path: '/profile/vouchers',
      isActive: currentPath === '/profile/vouchers',
    },
  ];

  return (
    <aside className="w-full shrink-0 md:w-64">
      <div className="bg-card rounded-surface border-border/60 shadow-xs border p-5">
        {/* 1. Header user summary */}
        <div className="border-border/40 flex items-center gap-3 border-b pb-4">
          <div className="border-border/60 bg-muted/20 rounded-pill relative flex size-12 shrink-0 items-center justify-center overflow-hidden border">
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={user?.fullName ?? 'Avatar'}
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="text-primary text-body font-semibold">
                {user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'U'}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-foreground text-body truncate font-semibold">
              {user?.fullName ?? 'Người dùng OCOP'}
            </p>
            <div className="mt-1 flex items-center gap-1.5">
              <Badge tone="primary" className="text-caption h-5 px-1.5 font-medium">
                {ability.can('manage', 'Product') ? 'Chủ HTX' : 'Khách hàng'}
              </Badge>
              <Link
                to="/profile"
                className="text-muted-foreground hover:text-primary text-caption flex items-center gap-0.5 transition-colors"
                title={t('sidebar.editProfile')}
              >
                <Edit2 className="size-3" />
              </Link>
            </div>
          </div>
        </div>

        {/* 2. Menu items */}
        <nav className="mt-4 space-y-1">
          {/* Tài khoản của tôi */}
          <div>
            <button
              type="button"
              onClick={() => {
                setIsAccountOpen(!isAccountOpen);
              }}
              className={cn(
                'rounded-control text-body flex w-full cursor-pointer items-center justify-between px-3.5 py-2 font-semibold transition-colors',
                isAccountActive
                  ? 'bg-primary-light text-primary'
                  : 'text-foreground hover:bg-muted/30',
              )}
            >
              <span>{t('sidebar.myAccount')}</span>
              {isAccountOpen ? (
                <ChevronDown className="size-4 opacity-70" />
              ) : (
                <ChevronRight className="size-4 opacity-70" />
              )}
            </button>

            {isAccountOpen && (
              <div className="mt-1 space-y-0.5 pl-3">
                <Link
                  to="/profile"
                  className={cn(
                    'rounded-control text-body block px-3 py-1.5 transition-colors',
                    currentPath === '/profile'
                      ? 'bg-primary-light text-primary font-medium'
                      : 'text-muted-foreground hover:bg-muted/30 hover:text-foreground',
                  )}
                >
                  {t('sidebar.profile')}
                </Link>
                <Link
                  to="/profile/banks"
                  className={cn(
                    'rounded-control text-body block px-3 py-1.5 transition-colors',
                    currentPath === '/profile/banks'
                      ? 'bg-primary-light text-primary font-medium'
                      : 'text-muted-foreground hover:bg-muted/30 hover:text-foreground',
                  )}
                >
                  {t('sidebar.banks')}
                </Link>
                <Link
                  to="/profile/addresses"
                  className={cn(
                    'rounded-control text-body block px-3 py-1.5 transition-colors',
                    currentPath === '/profile/addresses'
                      ? 'bg-primary-light text-primary font-medium'
                      : 'text-muted-foreground hover:bg-muted/30 hover:text-foreground',
                  )}
                >
                  {t('sidebar.addresses')}
                </Link>
                <Link
                  to="/profile/password"
                  className={cn(
                    'rounded-control text-body block px-3 py-1.5 transition-colors',
                    currentPath === '/profile/password'
                      ? 'bg-primary-light text-primary font-medium'
                      : 'text-muted-foreground hover:bg-muted/30 hover:text-foreground',
                  )}
                >
                  {t('sidebar.changePassword')}
                </Link>
              </div>
            )}
          </div>

          {/* Đơn mua, Thông báo, Kho ưu đãi */}
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                'rounded-control text-body block px-3.5 py-2 font-semibold transition-colors',
                item.isActive
                  ? 'bg-primary-light text-primary'
                  : 'text-foreground hover:bg-muted/30',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* 3. Bottom CTA: Đăng ký cửa hàng */}
        <div className="border-border/40 mt-6 border-t pt-4">
          <Button
            type="button"
            onClick={handleBecomeVendor}
            className="shadow-xs w-full justify-center gap-2"
          >
            <Store className="size-4" />
            <span>
              {ability.can('manage', 'Product')
                ? 'Quản lý cửa hàng'
                : t('sidebar.becomeVendorTitle', { defaultValue: 'Đăng ký cửa hàng' })}
            </span>
          </Button>
        </div>
      </div>
    </aside>
  );
}
