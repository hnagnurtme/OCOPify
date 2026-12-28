import { useQueryClient } from '@tanstack/react-query';
import {
  Award,
  ChevronDown,
  Compass,
  LogOut,
  Map,
  Menu,
  MessageCircle,
  Search,
  ShoppingCart,
  Store,
  User,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { broadcastLogout, selectHasActiveVendor, useAuthStore } from '@/entities/session';
import { AUTH_ENDPOINTS } from '@/features/auth';
import { useCartCount } from '@/features/cart';
import { useCustomerConversations, useChatDockStore } from '@/features/chat';
import { useCategories, useRegions } from '@/features/home/api';
import { HeaderNotificationDropdown } from '@/features/home/components/layout/header-notification-dropdown';
import { StorefrontMobileMenu } from '@/features/home/components/layout/storefront-mobile-menu';
import { StorefrontSearchModal } from '@/features/home/components/search';
import { useUserProfile } from '@/features/profile';
import { useAbility } from '@/lib/auth';
import { apiClient } from '@/lib/http/client';
import { cn } from '@/lib/utils';
import { OcopifyLogo } from '@/shared/ui';

export function StorefrontHeader() {
  const { t } = useTranslation('home');
  const ability = useAbility();
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCategoryMenuOpen, setIsCategoryMenuOpen] = useState(false);
  const [isOcopMenuOpen, setIsOcopMenuOpen] = useState(false);
  const [isRegionMenuOpen, setIsRegionMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const { data: profile } = useUserProfile();
  const avatarUrl = profile?.avatarUrl ?? user?.avatarUrl;

  const { data: categories = [] } = useCategories();
  const { data: regions = [] } = useRegions();
  const { data: cartCount } = useCartCount();
  const totalCartItems = cartCount?.totalDistinctItems ?? 0;
  const { data: chatData } = useCustomerConversations();
  const totalChatUnread = isAuthenticated ? (chatData?.totalUnreadCount ?? 0) : 0;

  /*
   * The same question `RouteGuard` asks before `/vendor`. Asking
   * `can('manage', 'Product')` instead is the type-level trap in rule 07 §B2,
   * and asking the role column shows the link to people the guard bounces.
   */
  const queryClient = useQueryClient();
  const isVendor = useAuthStore(selectHasActiveVendor);

  const handleLogout = () => {
    void apiClient.post(AUTH_ENDPOINTS.LOGOUT).catch(() => undefined);
    clearAuth();
    queryClient.clear();
    useChatDockStore.getState().resetDock();
    broadcastLogout();
    setIsUserMenuOpen(false);
    void navigate('/');
  };

  return (
    <header className="border-border sticky top-0 z-40 border-b bg-white/95 backdrop-blur-md">
      <div className="h-18 max-w-storefront mx-auto flex items-center justify-between gap-2 px-4 sm:gap-4 sm:px-6 lg:px-8 2xl:gap-8">
        {/* 1. Left: Brand Logo matching Figma logo_OCOPify_3 */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              setIsMobileMenuOpen((isOpen) => !isOpen);
            }}
            className="text-foreground hover:bg-muted rounded-overlay flex size-9 shrink-0 cursor-pointer items-center justify-center transition-colors xl:hidden"
            aria-expanded={isMobileMenuOpen}
            aria-label={t(isMobileMenuOpen ? 'header.closeMenu' : 'header.openMenu')}
          >
            {isMobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <OcopifyLogo variant="emblem" size="md" className="shrink-0 sm:hidden" />
          <OcopifyLogo variant="full" size="md" className="hidden shrink-0 sm:flex" />
        </div>

        {/* 2. Center: Navigation Links matching Figma Nav */}
        <nav className="hidden shrink-0 items-center gap-3.5 xl:flex 2xl:gap-5">
          <Link
            to="/"
            className="text-primary hover:text-primary-hover 2xl:text-body shrink-0 whitespace-nowrap text-[13.5px] font-bold transition-colors"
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
                '2xl:text-body flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap py-2 text-[13.5px] font-semibold transition-colors',
                isCategoryMenuOpen ? 'text-primary' : 'text-foreground hover:text-primary',
              )}
            >
              <span>{t('header.categories')}</span>
              <ChevronDown className="size-3.5 opacity-70 2xl:size-4" />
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
                '2xl:text-body flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap py-2 text-[13.5px] font-semibold transition-colors',
                isOcopMenuOpen ? 'text-primary' : 'text-foreground hover:text-primary',
              )}
            >
              <span>{t('header.ocop')}</span>
              <ChevronDown className="size-3.5 opacity-70 2xl:size-4" />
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
                '2xl:text-body flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap py-2 text-[13.5px] font-semibold transition-colors',
                isRegionMenuOpen ? 'text-primary' : 'text-foreground hover:text-primary',
              )}
            >
              <span>{t('header.regions')}</span>
              <ChevronDown className="size-3.5 opacity-70 2xl:size-4" />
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
                    to="/map"
                    onClick={() => {
                      setIsRegionMenuOpen(false);
                    }}
                    className="bg-primary/10 text-primary hover:bg-primary/20 rounded-overlay text-label mt-1 flex items-center justify-center gap-1.5 px-3 py-2 text-center font-bold transition-colors"
                  >
                    <Map className="size-3.5" />
                    <span>{t('header.viewAllRegions')}</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          <Link
            to="/map"
            className="text-foreground hover:text-primary 2xl:text-body flex shrink-0 items-center gap-1 whitespace-nowrap text-[13.5px] font-semibold transition-colors"
          >
            <span>{t('header.map')}</span>
          </Link>

          <Link
            to="/catalog?flashSale=true"
            className="text-foreground hover:text-terracotta 2xl:text-body shrink-0 whitespace-nowrap text-[13.5px] font-semibold transition-colors"
          >
            {t('header.deals')}
          </Link>

          <Link
            to="/stories"
            className="text-foreground hover:text-primary 2xl:text-body shrink-0 whitespace-nowrap text-[13.5px] font-semibold transition-colors"
          >
            {t('header.stories')}
          </Link>
        </nav>

        {/* 3. Right: Utility matching Figma Button_Search, QR, Cart, User */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5 xl:gap-2">
          {/* Search Trigger matching Figma Button_Search */}
          <button
            type="button"
            onClick={() => {
              setIsSearchOpen(true);
            }}
            className="text-foreground hover:bg-muted rounded-overlay flex size-9 shrink-0 cursor-pointer items-center justify-center transition-colors xl:size-10"
            title={t('header.searchPlaceholder')}
            aria-label={t('header.searchPlaceholder')}
          >
            <Search className="size-4.5 xl:size-5" />
          </button>

          {/* Messages Link with unread count */}
          <Link
            to={isAuthenticated ? '/chat' : '/login?redirect=/chat'}
            className="text-foreground rounded-overlay hover:bg-muted relative flex size-9 shrink-0 items-center justify-center transition-colors xl:size-10"
            title="Tin nhắn tư vấn"
            aria-label="Tin nhắn tư vấn"
          >
            <MessageCircle className="size-4.5 xl:size-5" />
            {totalChatUnread > 0 ? (
              <span className="bg-primary rounded-pill xl:text-caption text-primary-foreground absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center px-1 text-[10px] font-bold">
                {totalChatUnread > 99 ? '99+' : totalChatUnread}
              </span>
            ) : null}
          </Link>

          {/* Cart Icon with badge matching Figma Button_Cart */}
          <Link
            to="/cart"
            className="text-foreground rounded-overlay hover:bg-muted relative flex size-9 shrink-0 items-center justify-center transition-colors xl:size-10"
            title={t('header.cart')}
          >
            <ShoppingCart className="size-4.5 xl:size-5" />
            {totalCartItems > 0 ? (
              <span className="bg-primary rounded-pill xl:text-caption text-primary-foreground absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center px-1 text-[10px] font-bold">
                {totalCartItems > 99 ? '99+' : totalCartItems}
              </span>
            ) : null}
          </Link>

          {/* Notification Bell with Unread Badge & Quick-View Dropdown */}
          <HeaderNotificationDropdown />

          {isVendor ? (
            <Link
              to="/vendor"
              className="text-primary hover:bg-primary-light border-primary/20 rounded-pill text-label hidden shrink-0 items-center gap-1.5 whitespace-nowrap border px-2.5 py-1.5 font-bold transition-colors 2xl:flex"
            >
              <Store className="size-4" />
              <span>{t('header.vendorPortal')}</span>
            </Link>
          ) : null}

          {/* User Profile / Login & Register */}
          {isAuthenticated && user ? (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsUserMenuOpen(!isUserMenuOpen);
                }}
                aria-label={user.fullName}
                aria-expanded={isUserMenuOpen}
                className="text-foreground rounded-overlay hover:bg-muted flex shrink-0 cursor-pointer items-center gap-1.5 p-1 transition-colors sm:gap-2 sm:p-1.5"
              >
                <div className="shadow-2xs rounded-pill border-border bg-primary-subtle text-body text-primary flex size-8 shrink-0 items-center justify-center overflow-hidden border font-bold">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={user.fullName}
                      className="h-full w-full object-cover"
                    />
                  ) : user.fullName ? (
                    user.fullName.charAt(0).toUpperCase()
                  ) : (
                    'U'
                  )}
                </div>
                {/* Beside the full nav, a shop's extra button takes the room the name needs. */}
                <div
                  className={cn('hidden text-left md:block xl:hidden', !isVendor && '2xl:block')}
                >
                  <p className="text-label text-foreground max-w-24 truncate font-bold leading-tight sm:max-w-28 xl:max-w-36">
                    {user.fullName}
                  </p>
                </div>
                <ChevronDown className="hidden size-3.5 shrink-0 opacity-60 sm:block" />
              </button>

              {isUserMenuOpen && (
                <div
                  className="border-border rounded-overlay shadow-floating absolute right-0 top-full z-50 mt-2 w-60 border bg-white p-2"
                  onMouseLeave={() => {
                    setIsUserMenuOpen(false);
                  }}
                >
                  <div className="border-border/60 text-label flex items-center gap-3 border-b px-3 py-2">
                    <div className="shadow-2xs rounded-pill border-border bg-primary-subtle text-body text-primary flex size-10 shrink-0 items-center justify-center overflow-hidden border font-bold">
                      {avatarUrl ? (
                        <img
                          src={avatarUrl}
                          alt={user.fullName}
                          className="h-full w-full object-cover"
                        />
                      ) : user.fullName ? (
                        user.fullName.charAt(0).toUpperCase()
                      ) : (
                        'U'
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-foreground truncate font-bold">{user.fullName}</p>
                      <p className="text-2xs text-muted-foreground truncate">{user.email}</p>
                    </div>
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

                  {ability.can('manage', 'all') && (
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

                  {isVendor && (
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

                  {!isVendor && !ability.can('manage', 'all') && (
                    <Link
                      to="/vendor/apply"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                      }}
                      className="text-foreground hover:bg-primary-light hover:text-primary rounded-overlay text-label flex items-center gap-2 px-3 py-2 font-medium transition-colors"
                    >
                      <Store className="size-4" />
                      <span>{t('header.becomeVendor')}</span>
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
              aria-label={t('header.login')}
              className="bg-primary hover:bg-primary-hover text-primary-foreground shadow-2xs rounded-overlay text-label sm:text-body flex items-center gap-1.5 px-3.5 py-2 font-semibold transition-colors"
            >
              <User className="size-4" />
              <span className="hidden sm:inline">{t('header.login')}</span>
            </Link>
          )}
        </div>
      </div>

      {isMobileMenuOpen ? (
        <StorefrontMobileMenu
          categories={categories}
          regions={regions}
          isVendor={isVendor}
          onClose={() => {
            setIsMobileMenuOpen(false);
          }}
        />
      ) : null}

      {/* Global Search Modal matching Figma 424:22007 */}
      <StorefrontSearchModal
        isOpen={isSearchOpen}
        onClose={() => {
          setIsSearchOpen(false);
        }}
      />
    </header>
  );
}
