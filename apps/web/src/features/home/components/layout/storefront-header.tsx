import {
  Award,
  ChevronDown,
  Compass,
  LogOut,
  QrCode,
  Search,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { broadcastLogout, useAuthStore } from '@/entities/session';
import { AUTH_ENDPOINTS } from '@/features/auth';
import { useCartCount } from '@/features/cart';
import { useCategories, useRegions } from '@/features/home/api';
import { apiClient } from '@/lib/http/client';
import { cn } from '@/lib/utils';
import { OcopifyLogo } from '@/shared/ui';

export function StorefrontHeader() {
  const { t } = useTranslation('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);
  const [isOcopMenuOpen, setIsOcopMenuOpen] = useState(false);
  const [isRegionMenuOpen, setIsRegionMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);

  const { data: categories = [] } = useCategories();
  const { data: regions = [] } = useRegions();
  const { data: cartCount } = useCartCount();
  const totalCartItems = cartCount?.totalDistinctItems ?? 0;

  const handleSearch = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setIsSearchOpen(false);
      void navigate(`/catalog?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const handleLogout = () => {
    void apiClient.post(AUTH_ENDPOINTS.LOGOUT).catch(() => undefined);
    clearAuth();
    broadcastLogout();
    setIsUserMenuOpen(false);
    void navigate('/');
  };

  return (
    <header className="border-border sticky top-0 z-50 border-b bg-white/95 backdrop-blur-md">
      <div className="h-18 max-w-storefront mx-auto flex items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* 1. Left: Brand Logo matching Figma logo_OCOPify_3 */}
        <OcopifyLogo variant="full" size="md" className="shrink-0" />

        {/* 2. Center: Navigation Links matching Figma Nav */}
        <nav className="hidden items-center gap-7 lg:flex">
          <Link
            to="/"
            className="text-primary hover:text-primary-hover text-body font-bold transition-colors"
          >
            {t('header.home')}
          </Link>

          {/* Danh mục Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => {
              setIsCategoryMenuOpen(true);
            }}
            onMouseLeave={() => {
              setIsCategoryMenuOpen(false);
            }}
          >
            <button
              type="button"
              className={cn(
                'text-body flex cursor-pointer items-center gap-1 py-2 font-semibold transition-colors',
                isCategoryMenuOpen ? 'text-primary' : 'text-foreground hover:text-primary',
              )}
            >
              <span>{t('header.categories')}</span>
              <ChevronDown className="size-4 opacity-70" />
            </button>

            {isCategoryMenuOpen && (
              <div className="border-border rounded-overlay shadow-floating absolute left-0 top-full z-50 w-64 border bg-white p-2">
                <div className="border-border/60 text-caption text-muted-foreground border-b px-3 py-1.5 font-bold uppercase tracking-wider">
                  {t('header.categoriesTitle')}
                </div>
                <div className="mt-1 flex max-h-72 flex-col gap-0.5 overflow-y-auto">
                  {categories.map((cat) => (
                    <Link
                      key={cat.id}
                      to={`/catalog?category=${cat.slug}`}
                      onClick={() => {
                        setIsCategoryMenuOpen(false);
                      }}
                      className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label flex items-center justify-between px-3 py-2 font-medium transition-colors"
                    >
                      <span>{cat.name}</span>
                    </Link>
                  ))}
                  <Link
                    to="/catalog"
                    onClick={() => {
                      setIsCategoryMenuOpen(false);
                    }}
                    className="bg-background text-primary hover:bg-primary-light rounded-overlay text-label mt-1 px-3 py-2 text-center font-bold transition-colors"
                  >
                    {t('header.viewAllCategories')}
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* OCOP Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => {
              setIsOcopMenuOpen(true);
            }}
            onMouseLeave={() => {
              setIsOcopMenuOpen(false);
            }}
          >
            <button
              type="button"
              className={cn(
                'text-body flex cursor-pointer items-center gap-1 py-2 font-semibold transition-colors',
                isOcopMenuOpen ? 'text-primary' : 'text-foreground hover:text-primary',
              )}
            >
              <span>{t('header.ocop')}</span>
              <ChevronDown className="size-4 opacity-70" />
            </button>

            {isOcopMenuOpen && (
              <div className="border-border rounded-overlay shadow-floating absolute left-0 top-full z-50 w-56 border bg-white p-2">
                <div className="border-border/60 text-caption text-muted-foreground border-b px-3 py-1.5 font-bold uppercase tracking-wider">
                  Phân Hạng Sao OCOP
                </div>
                <div className="mt-1 flex flex-col gap-0.5">
                  <Link
                    to="/catalog?star=5"
                    onClick={() => {
                      setIsOcopMenuOpen(false);
                    }}
                    className="rounded-overlay text-label text-ocop-star-foreground hover:bg-ocop-star-light flex items-center justify-between px-3 py-2 font-bold transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <Award aria-hidden="true" className="text-ocop-star size-4" />
                      OCOP 5 Sao Quốc Gia
                    </span>
                  </Link>
                  <Link
                    to="/catalog?star=4"
                    onClick={() => {
                      setIsOcopMenuOpen(false);
                    }}
                    className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label flex items-center justify-between px-3 py-2 font-semibold transition-colors"
                  >
                    <span>OCOP 4 Sao Cấp Tỉnh</span>
                  </Link>
                  <Link
                    to="/catalog?star=3"
                    onClick={() => {
                      setIsOcopMenuOpen(false);
                    }}
                    className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label flex items-center justify-between px-3 py-2 font-medium transition-colors"
                  >
                    <span>OCOP 3 Sao Địa Phương</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Đặc sản vùng miền Dropdown */}
          <div
            className="relative"
            onMouseEnter={() => {
              setIsRegionMenuOpen(true);
            }}
            onMouseLeave={() => {
              setIsRegionMenuOpen(false);
            }}
          >
            <button
              type="button"
              className={cn(
                'text-body flex cursor-pointer items-center gap-1 py-2 font-semibold transition-colors',
                isRegionMenuOpen ? 'text-primary' : 'text-foreground hover:text-primary',
              )}
            >
              <span>{t('header.regions')}</span>
              <ChevronDown className="size-4 opacity-70" />
            </button>

            {isRegionMenuOpen && (
              <div className="border-border rounded-overlay shadow-floating absolute left-0 top-full z-50 w-64 border bg-white p-2">
                <div className="border-border/60 text-caption text-muted-foreground border-b px-3 py-1.5 font-bold uppercase tracking-wider">
                  {t('header.regionsTitle')}
                </div>
                <div className="mt-1 flex flex-col gap-0.5">
                  {regions.map((reg) => (
                    <Link
                      key={reg.code}
                      to={`/catalog?region=${reg.code}`}
                      onClick={() => {
                        setIsRegionMenuOpen(false);
                      }}
                      className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label flex items-center justify-between px-3 py-2 font-medium transition-colors"
                    >
                      <span>{reg.name}</span>
                    </Link>
                  ))}
                  <Link
                    to="/catalog"
                    onClick={() => {
                      setIsRegionMenuOpen(false);
                    }}
                    className="bg-background text-primary hover:bg-primary-light rounded-overlay text-label mt-1 px-3 py-2 text-center font-bold transition-colors"
                  >
                    {t('header.viewAllRegions')}
                  </Link>
                </div>
              </div>
            )}
          </div>

          <Link
            to="/catalog?flashSale=true"
            className="text-foreground hover:text-terracotta text-body font-semibold transition-colors"
          >
            {t('header.deals')}
          </Link>

          <Link
            to="/stories"
            className="text-foreground hover:text-primary text-body font-semibold transition-colors"
          >
            {t('header.stories')}
          </Link>
        </nav>

        {/* 3. Right: Utility matching Figma Button_Search, QR, Cart, User */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Search Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setIsSearchOpen(!isSearchOpen);
              }}
              className="text-foreground rounded-overlay hover:bg-muted flex size-10 items-center justify-center transition-colors"
              title={t('header.searchPlaceholder')}
            >
              {isSearchOpen ? <X className="size-5" /> : <Search className="size-5" />}
            </button>

            {/* Expandable Search Input */}
            {isSearchOpen && (
              <div className="border-border rounded-overlay shadow-overlay absolute right-0 top-full z-50 mt-2 w-80 border bg-white p-3 sm:w-96">
                <form onSubmit={handleSearch} className="relative flex items-center">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                    }}
                    placeholder={t('header.searchPlaceholder')}
                    className="border-border bg-background focus:border-primary focus:ring-primary/20 rounded-overlay text-label sm:text-body w-full border py-2.5 pl-4 pr-20 outline-none focus:bg-white focus:ring-2"
                  />
                  <button
                    type="submit"
                    className="bg-primary hover:bg-primary-hover rounded-surface text-label absolute right-1.5 px-3 py-1.5 font-bold text-white transition-colors"
                  >
                    Tìm
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* QR Code Scanner (OCOP Traceability) */}
          <Link
            to="/catalog?verify=qr"
            className="text-foreground rounded-overlay hover:bg-muted flex size-10 items-center justify-center transition-colors"
            title={t('header.traceQr')}
          >
            <QrCode className="size-5" />
          </Link>

          {/* Cart Icon with badge matching Figma Button_Cart */}
          <Link
            to="/cart"
            className="text-foreground rounded-overlay hover:bg-muted relative flex size-10 items-center justify-center transition-colors"
            title={t('header.cart')}
          >
            <ShoppingCart className="size-5" />
            {/* The count comes from the cart store (origin/main); the classes
                are the token ones, because the raw Tailwind size, radius and
                type-step utilities are three lint-ui violations in one line. */}
            {totalCartItems > 0 ? (
              <span className="bg-primary rounded-pill text-caption absolute right-1.5 top-1.5 flex size-4 min-w-4 items-center justify-center px-1 font-bold text-white">
                {totalCartItems > 99 ? '99+' : totalCartItems}
              </span>
            ) : null}
          </Link>

          {/* User Profile / Login & Register */}
          {isAuthenticated && user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsUserMenuOpen(!isUserMenuOpen);
                }}
                className="text-foreground rounded-overlay hover:bg-muted flex cursor-pointer items-center gap-2 p-1.5 transition-colors"
              >
                <div className="shadow-2xs rounded-surface text-body bg-primary-50 text-primary-900 flex size-8 items-center justify-center font-bold">
                  {user.fullName ? user.fullName.charAt(0).toUpperCase() : 'U'}
                </div>
                <div className="hidden text-left sm:block">
                  <p className="text-label text-foreground max-w-30 truncate font-bold leading-tight">
                    {user.fullName}
                  </p>
                </div>
                <ChevronDown className="size-3.5 opacity-60" />
              </button>

              {isUserMenuOpen && (
                <div
                  className="border-border rounded-overlay shadow-floating absolute right-0 top-full z-50 mt-2 w-60 border bg-white p-2"
                  onMouseLeave={() => {
                    setIsUserMenuOpen(false);
                  }}
                >
                  <div className="border-border/60 text-label border-b px-3 py-2">
                    <p className="text-foreground font-bold">{user.fullName}</p>
                    <p className="text-caption text-muted-foreground truncate">{user.email}</p>
                    <span className="rounded-xs bg-muted text-foreground-secondary text-caption mt-1 inline-block px-1.5 py-0.5 font-semibold">
                      {user.role === 'PLATFORM_ADMIN'
                        ? 'Quản trị viên sàn'
                        : user.role === 'VENDOR_ADMIN' || user.role === 'VENDOR_STAFF'
                          ? 'Đối tác HTX'
                          : 'Khách hàng'}
                    </span>
                  </div>

                  <Link
                    to="/profile"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                    }}
                    className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label flex items-center gap-2 px-3 py-2 font-medium transition-colors"
                  >
                    <User className="size-4" />
                    <span>{t('header.profile')}</span>
                  </Link>

                  {user.role === 'PLATFORM_ADMIN' && (
                    <Link
                      to="/admin"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                      }}
                      className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label flex items-center gap-2 px-3 py-2 font-medium transition-colors"
                    >
                      <Compass className="size-4" />
                      <span>{t('header.adminPortal')}</span>
                    </Link>
                  )}

                  {(user.role === 'VENDOR_ADMIN' || user.role === 'VENDOR_STAFF') && (
                    <Link
                      to="/vendor"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                      }}
                      className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label flex items-center gap-2 px-3 py-2 font-medium transition-colors"
                    >
                      <Compass className="size-4" />
                      <span>{t('header.vendorPortal')}</span>
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-destructive hover:bg-destructive-light rounded-overlay text-label flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left font-semibold transition-colors"
                  >
                    <LogOut className="size-4" />
                    <span>{t('header.logout')}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link
              to="/login"
              className="bg-primary hover:bg-primary-hover text-primary-foreground shadow-2xs rounded-overlay text-label sm:text-body flex items-center gap-1.5 px-3.5 py-2 font-semibold transition-colors"
            >
              <User className="size-4" />
              <span>{t('header.login')}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
