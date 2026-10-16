import { ChevronDown, ChevronRight, Edit2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuthStore } from '@/entities/session';
import { useUserProfile } from '@/features/profile/api';
import { useAbility } from '@/lib/auth';
import { cn } from '@/lib/utils';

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
    // Tạm thời để trống cho team của bạn triển khai flow đăng ký Vendor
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
    <aside className="w-full shrink-0 md:w-56">
      {/* 1. Header user summary */}
      <div className="flex items-center gap-3 pb-5">
        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-gray-200 bg-slate-100">
          {profile?.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={user?.fullName ?? 'Avatar'}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="text-base font-bold text-emerald-800">
              {user?.fullName ? user.fullName.charAt(0).toUpperCase() : 'U'}
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-gray-900">
            {user?.fullName ?? 'Người dùng OCOP'}
          </p>
          <Link
            to="/profile"
            className="mt-0.5 flex items-center gap-1 text-xs text-gray-500 transition-colors hover:text-[#1E4D2B]"
          >
            <Edit2 className="h-3 w-3" />
            <span>{t('sidebar.editProfile')}</span>
          </Link>
        </div>
      </div>

      {/* 2. Menu items */}
      <nav className="space-y-1">
        {/* Tài khoản của tôi */}
        <div>
          <button
            type="button"
            onClick={() => {
              setIsAccountOpen(!isAccountOpen);
            }}
            className={cn(
              'flex w-full cursor-pointer items-center justify-between rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
              isAccountActive ? 'bg-[#E8F5E9] text-[#1E4D2B]' : 'text-gray-800 hover:bg-slate-50',
            )}
          >
            <span>{t('sidebar.myAccount')}</span>
            {isAccountOpen ? (
              <ChevronDown className="h-4 w-4 opacity-70" />
            ) : (
              <ChevronRight className="h-4 w-4 opacity-70" />
            )}
          </button>

          {isAccountOpen && (
            <div className="mt-1 space-y-0.5 pl-4">
              <Link
                to="/profile"
                className={cn(
                  'block rounded-lg px-3.5 py-1.5 text-sm transition-colors',
                  currentPath === '/profile'
                    ? 'bg-[#E8F5E9] font-medium text-[#1E4D2B]'
                    : 'text-gray-600 hover:bg-slate-50 hover:text-gray-900',
                )}
              >
                {t('sidebar.profile')}
              </Link>
              <Link
                to="/profile/banks"
                className={cn(
                  'block rounded-lg px-3.5 py-1.5 text-sm transition-colors',
                  currentPath === '/profile/banks'
                    ? 'bg-[#E8F5E9] font-medium text-[#1E4D2B]'
                    : 'text-gray-600 hover:bg-slate-50 hover:text-gray-900',
                )}
              >
                {t('sidebar.banks')}
              </Link>
              <Link
                to="/profile/addresses"
                className={cn(
                  'block rounded-lg px-3.5 py-1.5 text-sm transition-colors',
                  currentPath === '/profile/addresses'
                    ? 'bg-[#E8F5E9] font-medium text-[#1E4D2B]'
                    : 'text-gray-600 hover:bg-slate-50 hover:text-gray-900',
                )}
              >
                {t('sidebar.addresses')}
              </Link>
              <Link
                to="/profile/password"
                className={cn(
                  'block rounded-lg px-3.5 py-1.5 text-sm transition-colors',
                  currentPath === '/profile/password'
                    ? 'bg-[#E8F5E9] font-medium text-[#1E4D2B]'
                    : 'text-gray-600 hover:bg-slate-50 hover:text-gray-900',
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
              'block rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors',
              item.isActive ? 'bg-[#E8F5E9] text-[#1E4D2B]' : 'text-gray-800 hover:bg-slate-50',
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {/* 3. Bottom CTA: Trở thành HTX */}
      <div className="pt-20">
        <button
          type="button"
          onClick={handleBecomeVendor}
          className="w-full cursor-pointer rounded-xl bg-[#1E4D2B] p-3.5 text-center text-white shadow-md transition-all hover:bg-[#166534] active:scale-[0.99]"
        >
          <p className="text-sm font-bold tracking-tight">{t('sidebar.becomeVendorTitle')}</p>
          <p className="mt-0.5 text-[11px] text-white/80">{t('sidebar.becomeVendorSubtitle')}</p>
        </button>
      </div>
    </aside>
  );
}
