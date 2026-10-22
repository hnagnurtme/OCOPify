import {
  ArrowUpRight,
  Clock,
  Coffee,
  Flame,
  FlaskConical,
  LayoutGrid,
  Lightbulb,
  QrCode,
  Search,
  Sparkles,
  Star,
  Utensils,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';

import { useCategories, useProductSearch, useTrendingSearches } from '@/features/home/api';
import { formatVnd } from '@/features/home/components/shared';
import { useRecentSearches } from '@/features/home/hooks';
import { cn } from '@/lib/utils';

export interface StorefrontSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORY_PALETTES = [
  {
    icon: Coffee,
    bgClass: 'bg-primary-subtle border-primary-light text-primary',
    iconBg: 'bg-card text-primary',
  },
  {
    icon: FlaskConical,
    bgClass: 'bg-ocop-star-light border-ocop-star text-ocop-star-foreground',
    iconBg: 'bg-card text-ocop-star-foreground',
  },
  {
    icon: Sparkles,
    bgClass: 'bg-info-light border-info-border text-info',
    iconBg: 'bg-card text-info',
  },
  {
    icon: Utensils,
    bgClass: 'bg-terracotta-light border-terracotta text-terracotta',
    iconBg: 'bg-card text-terracotta',
  },
];

function getCategoryPalette(index: number) {
  const mod = index % CATEGORY_PALETTES.length;
  const match = CATEGORY_PALETTES[mod];
  return (
    match ?? {
      icon: Coffee,
      bgClass: 'bg-primary-subtle border-primary-light text-primary',
      iconBg: 'bg-white text-primary',
    }
  );
}

const FALLBACK_CATEGORIES = [
  { name: 'Đồ uống', slug: 'do-uong' },
  { name: 'Dược liệu', slug: 'duoc-lieu' },
  { name: 'Hạt & Nông sản', slug: 'hat-nong-san' },
  { name: 'Gia vị', slug: 'gia-vi' },
  { name: 'Trái cây & Mứt sấy', slug: 'trai-cay-mut-say' },
];

const SKELETON_TRENDING_KEYS = [
  'trend-skel-1',
  'trend-skel-2',
  'trend-skel-3',
  'trend-skel-4',
  'trend-skel-5',
  'trend-skel-6',
] as const;

const SKELETON_CATEGORY_KEYS = [
  'cat-skel-1',
  'cat-skel-2',
  'cat-skel-3',
  'cat-skel-4',
  'cat-skel-5',
] as const;

export function StorefrontSearchModal({ isOpen, onClose }: StorefrontSearchModalProps) {
  const { t } = useTranslation('home');
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const [query, setQuery] = useState('');
  const { recentSearches, addSearch, removeSearch, clearSearches } = useRecentSearches();

  // Dynamic live search suggestions from database
  const { data: searchResults = [], isLoading } = useProductSearch(query, 6);

  // Dynamic trending searches from database
  const { data: trendingSearches = [], isLoading: isTrendingLoading } = useTrendingSearches();

  // Dynamic categories from database
  const { data: dbCategories = [], isLoading: isCategoriesLoading } = useCategories();

  const displayCategories =
    dbCategories.length > 0 ? dbCategories.slice(0, 5) : FALLBACK_CATEGORIES;

  // Lock body scroll and auto-focus on open
  useEffect(() => {
    if (!isOpen) {
      document.body.style.overflow = '';
      return undefined;
    }

    document.body.style.overflow = 'hidden';
    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    return () => {
      clearTimeout(timer);
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    addSearch(trimmed);
    onClose();
    void navigate(`/catalog?q=${encodeURIComponent(trimmed)}`);
  };

  const handleSelectKeyword = (keyword: string) => {
    addSearch(keyword);
    onClose();
    void navigate(`/catalog?q=${encodeURIComponent(keyword)}`);
  };

  const handleSelectCategory = (slug: string) => {
    onClose();
    void navigate(`/catalog?category=${encodeURIComponent(slug)}`);
  };

  if (!isOpen) return null;
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-white/70 p-3 pt-12 backdrop-blur-md transition-all duration-200 sm:p-4 sm:pt-16">
      {/* Backdrop click dismiss */}
      <div className="fixed inset-0 bg-transparent" onClick={onClose} aria-hidden="true" />

      {/* Main Search Modal Box */}
      <div className="animate-in fade-in zoom-in-95 rounded-overlay border-border shadow-overlay relative z-10 w-full max-w-4xl overflow-hidden border bg-white duration-150">
        {/* 1. Header Search Bar matching Figma Frame 424:22268 */}
        <div className="border-border border-b p-4 sm:p-5">
          <form onSubmit={handleSubmit} className="flex items-center gap-3">
            <div className="shadow-2xs rounded-overlay border-primary focus-within:ring-ring/20 flex flex-1 items-center border-2 bg-white px-3.5 py-2.5 transition-all focus-within:ring-2">
              <Search className="text-foreground-disabled mr-3 size-5 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                placeholder={t('searchModal.placeholder')}
                className="text-label text-foreground placeholder:text-foreground-disabled sm:text-body w-full outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                  }}
                  className="rounded-pill text-foreground-disabled hover:bg-muted hover:text-muted-foreground mr-2 p-1"
                >
                  <X className="size-4" />
                </button>
              )}
              {/* Integrated OCOP QR Scanner button inside input */}
              <Link
                to="/catalog?verify=qr"
                onClick={onClose}
                className="rounded-surface border-border bg-muted text-label text-foreground-secondary hover:border-primary hover:text-primary flex items-center gap-1 border px-2.5 py-1 font-semibold transition-colors"
                title="Quét mã QR OCOP"
              >
                <QrCode className="size-4" />
                <span className="hidden sm:inline">Quét QR</span>
              </Link>
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              className="rounded-overlay text-foreground-disabled hover:bg-muted hover:text-foreground-secondary p-2 transition-colors"
              aria-label="Đóng tìm kiếm"
            >
              <X className="size-6" />
            </button>
          </form>
        </div>

        {/* 2. Modal Body matching Figma Frame 424:22008 */}
        <div className="max-h-[70vh] overflow-y-auto p-4 sm:p-6">
          {query.trim().length > 0 ? (
            /* Live suggestions view */
            <div className="space-y-4">
              <div className="border-border flex items-center justify-between border-b pb-2">
                <span className="text-label text-foreground-secondary font-bold uppercase tracking-wider">
                  {t('searchModal.suggestionsTitle')}
                </span>
                <span className="text-label text-foreground-disabled">
                  {searchResults.length} kết quả
                </span>
              </div>

              {isLoading ? (
                <div className="flex h-36 items-center justify-center">
                  <div className="rounded-pill border-primary size-6 animate-spin border-2 border-t-transparent" />
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-10 text-center">
                  <Search className="text-foreground-disabled mx-auto mb-2 size-8" />
                  <p className="text-body text-muted-foreground">{t('searchModal.noResults')}</p>
                </div>
              ) : (
                <div className="divide-border divide-y">
                  {searchResults.map((item) => {
                    const thumbObj =
                      item.thumbnail &&
                      typeof item.thumbnail === 'object' &&
                      'url' in item.thumbnail
                        ? (item.thumbnail as { url: string; altText?: string })
                        : null;
                    const originObj =
                      item.origin &&
                      typeof item.origin === 'object' &&
                      'provinceName' in item.origin
                        ? (item.origin as { provinceName: string; regionName?: string })
                        : null;

                    return (
                      <Link
                        key={item.id}
                        to={`/products/${item.slug}`}
                        onClick={() => {
                          addSearch(item.name);
                          onClose();
                        }}
                        className="hover:bg-primary-subtle/30 group flex items-center justify-between gap-4 py-3 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="rounded-control border-border bg-muted relative size-12 shrink-0 overflow-hidden border">
                            {thumbObj?.url ? (
                              <img
                                src={thumbObj.url}
                                alt={thumbObj.altText ?? item.name}
                                className="h-full w-full object-cover transition-transform group-hover:scale-105"
                              />
                            ) : (
                              <div className="text-label text-foreground-disabled flex h-full w-full items-center justify-center">
                                OCOP
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="text-body text-foreground group-hover:text-primary line-clamp-1 font-semibold">
                              {item.name}
                            </p>
                            <div className="text-label text-muted-foreground mt-0.5 flex items-center gap-2">
                              <span className="py-0.2 border-ocop-star bg-ocop-star-light text-caption text-ocop-star-foreground inline-flex items-center gap-1 rounded border px-1.5 font-bold">
                                <Star className="size-3" aria-hidden="true" />
                                {item.ocopStarRating} Sao
                              </span>
                              <span>{item.vendor.displayName}</span>
                              {originObj?.provinceName && (
                                <>
                                  <span>•</span>
                                  <span>{originObj.provinceName}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="text-body text-primary font-bold">
                            {formatVnd(item.priceMinor)}
                          </p>
                        </div>
                      </Link>
                    );
                  })}

                  <div className="pt-3 text-center">
                    <button
                      type="button"
                      onClick={handleSubmit}
                      className="text-label text-primary inline-flex items-center gap-1.5 font-bold hover:underline"
                    >
                      <span>
                        {t('searchModal.viewAllResults')} &ldquo;{query}&rdquo;
                      </span>
                      <ArrowUpRight className="size-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Default View: Recent searches, Trending searches, Explore categories */
            <div className="space-y-6">
              {/* Section 1: Lịch sử tìm kiếm gần đây (chỉ hiển thị khi đã có lịch sử tìm kiếm) */}
              {recentSearches.length > 0 && (
                <section>
                  <div className="flex items-center justify-between pb-3">
                    <div className="flex items-center gap-2">
                      <Clock className="text-muted-foreground size-4" />
                      <h3 className="text-label text-foreground font-bold uppercase tracking-wider">
                        {t('searchModal.recentTitle')}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={clearSearches}
                      className="text-label text-foreground-disabled hover:text-foreground-secondary font-medium transition-colors"
                    >
                      {t('searchModal.clearAll')}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((term) => (
                      <div
                        key={term}
                        className="rounded-pill border-border text-label text-foreground-secondary hover:border-border-strong hover:bg-muted group inline-flex items-center gap-1.5 border bg-white px-3 py-1.5 transition-all"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectKeyword(term);
                          }}
                          className="hover:text-primary font-medium"
                        >
                          {term}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeSearch(term);
                          }}
                          className="rounded-pill text-foreground-disabled hover:bg-sunken hover:text-muted-foreground p-0.5 transition-colors"
                          aria-label={`Xóa ${term}`}
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Section 2: Xu hướng tìm kiếm OCOP hôm nay từ DB matching Figma 424:22048 */}
              <section>
                <div className="flex items-center justify-between pb-3">
                  <div className="flex items-center gap-2">
                    <Flame className="text-terracotta size-4" />
                    <h3 className="text-label text-foreground font-bold uppercase tracking-wider">
                      {t('searchModal.trendingTitle')}
                    </h3>
                  </div>
                  <span className="rounded-pill border-primary-light bg-primary-subtle text-caption text-primary border px-2.5 py-0.5 font-medium">
                    {t('searchModal.updatedBadge')}
                  </span>
                </div>

                {isTrendingLoading ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {SKELETON_TRENDING_KEYS.map((key) => (
                      <div key={key} className="rounded-overlay bg-muted h-12 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {trendingSearches.map((item) => {
                      const isTop1 = item.rank === 1;
                      return (
                        <button
                          key={item.rank}
                          type="button"
                          onClick={() => {
                            handleSelectKeyword(item.keyword);
                          }}
                          className="rounded-overlay border-border hover:border-primary hover:bg-primary-subtle/20 group flex items-center justify-between border bg-white p-3 text-left transition-all"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <span
                              className={cn(
                                'rounded-control text-label flex size-6 shrink-0 items-center justify-center font-bold',
                                isTop1
                                  ? 'bg-terracotta text-white'
                                  : 'bg-muted text-foreground-secondary group-hover:bg-primary group-hover:text-primary-foreground',
                              )}
                            >
                              {item.rank}
                            </span>
                            <span className="text-label text-foreground group-hover:text-primary truncate font-semibold">
                              {item.keyword}
                            </span>
                          </div>

                          {item.growth ? (
                            <span className="bg-primary-subtle text-caption text-primary ml-2 shrink-0 rounded px-1.5 py-0.5 font-bold">
                              {item.growth}
                            </span>
                          ) : (
                            <ArrowUpRight className="text-foreground-disabled group-hover:text-primary ml-2 size-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Section 3: Khám phá theo danh mục OCOP từ DB matching Figma 424:22106 */}
              <section>
                <div className="flex items-center gap-2 pb-3">
                  <LayoutGrid className="text-primary size-4" />
                  <h3 className="text-label text-foreground font-bold uppercase tracking-wider">
                    {t('searchModal.categoriesTitle')}
                  </h3>
                </div>

                {isCategoriesLoading ? (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                    {SKELETON_CATEGORY_KEYS.map((key) => (
                      <div key={key} className="rounded-overlay bg-muted h-24 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                    {displayCategories.map((cat, idx) => {
                      const palette = getCategoryPalette(idx);
                      const IconComponent = palette.icon;
                      return (
                        <button
                          key={cat.slug}
                          type="button"
                          onClick={() => {
                            handleSelectCategory(cat.slug);
                          }}
                          className={cn(
                            'rounded-overlay group flex flex-col items-center justify-center gap-2.5 border p-4 text-center transition-all hover:scale-[1.02] active:scale-[0.98]',
                            palette.bgClass,
                          )}
                        >
                          <div
                            className={cn(
                              'shadow-2xs rounded-pill flex size-10 items-center justify-center transition-transform group-hover:scale-110',
                              palette.iconBg,
                            )}
                          >
                            <IconComponent className="size-5" />
                          </div>
                          <span className="text-label font-bold tracking-tight">{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {/* 3. Footer matching Figma Frame 424:22249 */}
        <div className="border-border bg-muted/70 text-label flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 sm:px-6">
          <div className="text-muted-foreground flex items-center gap-2">
            <Lightbulb className="text-primary size-4 shrink-0" />
            <span className="text-caption sm:text-label">
              <strong className="text-primary font-semibold">{t('searchModal.tipPrefix')} </strong>
              {t('searchModal.tipContent')}
            </span>
          </div>

          <div className="text-caption text-muted-foreground hidden items-center gap-2 md:flex">
            <span>{t('searchModal.hotkeyTab')}</span>
            <span>•</span>
            <span>{t('searchModal.hotkeyEnter')}</span>
            <span>•</span>
            <kbd className="shadow-2xs border-border text-caption text-foreground-secondary rounded border bg-white px-1.5 py-0.5 font-mono">
              ESC
            </kbd>
            <span>{t('searchModal.hotkeyEsc')}</span>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
