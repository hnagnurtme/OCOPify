import {
  ArrowUpRight,
  Clock,
  Coffee,
  Flame,
  FlaskConical,
  Gift,
  LayoutGrid,
  Lightbulb,
  Search,
  Sparkles,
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
    bgClass: 'bg-primary/5 border-primary/20 text-primary hover:border-primary/40',
    iconBg: 'bg-background shadow-2xs text-primary',
  },
  {
    icon: FlaskConical,
    bgClass:
      'bg-ocop-star-light/60 border-ocop-star/20 text-ocop-star-foreground hover:border-ocop-star/40',
    iconBg: 'bg-background shadow-2xs text-ocop-star-foreground',
  },
  {
    icon: Sparkles,
    bgClass: 'bg-primary/10 border-primary/30 text-primary hover:border-primary/50',
    iconBg: 'bg-background shadow-2xs text-primary',
  },
  {
    icon: Utensils,
    bgClass:
      'bg-terracotta-light/60 border-terracotta/20 text-terracotta hover:border-terracotta/40',
    iconBg: 'bg-background shadow-2xs text-terracotta',
  },
  {
    icon: Gift,
    bgClass: 'bg-muted/60 border-border/60 text-foreground hover:border-primary/30',
    iconBg: 'bg-background shadow-2xs text-primary',
  },
];

function getCategoryPalette(index: number) {
  const mod = index % CATEGORY_PALETTES.length;
  const match = CATEGORY_PALETTES[mod];
  return (
    match ?? {
      icon: Coffee,
      bgClass: 'bg-primary/5 border-primary/20 text-primary hover:border-primary/40',
      iconBg: 'bg-background shadow-2xs text-primary',
    }
  );
}

function formatTrendingKeyword(name: string): string {
  return name
    .replace(/^OCOP\s*[-_:]\s*/i, '')
    .replace(/^[-_]\s*/, '')
    .trim();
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
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const { recentSearches, addSearch, removeSearch, clearSearches } = useRecentSearches();

  // Fast 150ms debounce for responsive auto-suggestions without query spam
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 150);
    return () => {
      clearTimeout(timer);
    };
  }, [query]);

  // Dynamic live search suggestions from database
  const { data: searchResults = [], isLoading } = useProductSearch(debouncedQuery, 6);
  const isSearching = isLoading || (query.trim().length > 0 && query !== debouncedQuery);

  // Dynamic trending searches from database
  const { data: rawTrendingSearches, isLoading: isTrendingLoading } = useTrendingSearches();
  const trendingSearches = rawTrendingSearches ?? [];

  // Dynamic categories from database
  const { data: rawCategories, isLoading: isCategoriesLoading } = useCategories();
  const dbCategories = rawCategories ?? [];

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
    <div className="backdrop-blur-xs fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-3 pt-12 transition-all duration-200 sm:p-4 sm:pt-16">
      {/* Backdrop click dismiss */}
      <div className="fixed inset-0 bg-transparent" onClick={onClose} aria-hidden="true" />

      {/* Main Search Modal Box */}
      <div className="border-border/80 bg-background rounded-overlay shadow-raised animate-in fade-in zoom-in-95 relative z-10 w-full max-w-4xl overflow-hidden border duration-150">
        {/* 1. Header Search Bar */}
        <div className="border-border/50 border-b p-4 sm:p-5">
          <form onSubmit={handleSubmit} className="flex items-center gap-3">
            <div className="border-border/80 focus-within:border-primary focus-within:ring-primary/15 bg-background rounded-control shadow-2xs flex flex-1 items-center border px-3.5 py-2 transition-all focus-within:ring-2">
              <Search className="text-muted-foreground mr-3 size-5 shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                placeholder={t('searchModal.placeholder')}
                className="text-foreground placeholder:text-muted-foreground text-caption sm:text-body outline-hidden w-full font-medium"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                  }}
                  className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-pill mr-2 p-1 transition-colors"
                  title="Xóa từ khóa"
                >
                  <X className="size-4" />
                </button>
              )}
              {/* Integrated OCOP QR Scanner button inside input
              <Link
                to="/catalog?verify=qr"
                onClick={onClose}
                className="border-border/60 bg-muted/40 hover:bg-primary/10 hover:border-primary/40 hover:text-primary text-foreground rounded-control text-caption flex items-center gap-1.5 border px-2.5 py-1 font-semibold transition-colors"
                title="Quét mã QR OCOP"
              >
                <QrCode className="text-primary size-4" />
                <span className="hidden sm:inline">Quét QR</span>
              </Link> */}
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              className="text-muted-foreground hover:bg-muted hover:text-foreground rounded-control p-2 transition-colors"
              aria-label="Đóng tìm kiếm"
            >
              <X className="size-5.5" />
            </button>
          </form>
        </div>

        {/* 2. Modal Body */}
        <div className="max-h-[70vh] overflow-y-auto p-4 sm:p-6">
          {query.trim().length > 0 ? (
            /* Live suggestions view */
            <div className="space-y-4">
              <div className="border-border/50 flex items-center justify-between border-b pb-2">
                <span className="text-foreground text-caption font-bold uppercase tracking-wider">
                  {t('searchModal.suggestionsTitle')}
                </span>
                <span className="text-muted-foreground text-caption">
                  {searchResults.length} sản phẩm phù hợp
                </span>
              </div>

              {isSearching ? (
                <div className="flex h-36 items-center justify-center">
                  <div className="border-primary size-6 animate-spin rounded-full border-2 border-t-transparent" />
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-10 text-center">
                  <Search className="text-muted-foreground/40 mx-auto mb-2 size-8" />
                  <p className="text-muted-foreground text-body">{t('searchModal.noResults')}</p>
                </div>
              ) : (
                <div className="divide-border/40 divide-y">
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
                        className="hover:bg-primary/5 rounded-control group flex items-center justify-between gap-4 px-2 py-3 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div className="border-border/60 bg-muted/30 rounded-control relative size-12 shrink-0 overflow-hidden border">
                            {thumbObj?.url ? (
                              <img
                                src={thumbObj.url}
                                alt={thumbObj.altText ?? item.name}
                                className="h-full w-full object-cover transition-transform group-hover:scale-105"
                              />
                            ) : (
                              <div className="text-muted-foreground text-caption flex h-full w-full items-center justify-center">
                                OCOP
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="text-foreground group-hover:text-primary text-body line-clamp-1 font-semibold transition-colors">
                              {item.name}
                            </p>
                            <div className="text-muted-foreground text-caption mt-0.5 flex items-center gap-2">
                              <span className="bg-ocop-star-light border-ocop-star/40 text-ocop-star-foreground rounded-pill text-caption py-0.2 border px-1.5 font-bold">
                                ★ {item.ocopStarRating} Sao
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
                          <p className="text-terracotta text-body font-bold">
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
                      className="text-primary hover:text-primary-hover text-caption inline-flex items-center gap-1.5 font-bold hover:underline"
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
              {/* Section 1: Lịch sử tìm kiếm gần đây */}
              {recentSearches.length > 0 && (
                <section>
                  <div className="flex items-center justify-between pb-3">
                    <div className="flex items-center gap-2">
                      <Clock className="text-muted-foreground size-4" />
                      <h3 className="text-caption text-foreground font-bold uppercase tracking-wider">
                        {t('searchModal.recentTitle')}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={clearSearches}
                      className="text-muted-foreground hover:text-foreground text-caption cursor-pointer font-medium transition-colors"
                    >
                      {t('searchModal.clearAll')}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {recentSearches.slice(0, 8).map((term) => (
                      <div
                        key={term}
                        className="border-border/60 bg-muted/40 hover:bg-muted hover:border-border text-foreground rounded-pill text-caption flex max-w-[200px] items-center gap-1.5 border px-3 py-1 transition-all sm:max-w-[240px]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectKeyword(term);
                          }}
                          className="hover:text-primary truncate font-medium"
                          title={term}
                        >
                          {term}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeSearch(term);
                          }}
                          className="text-muted-foreground hover:bg-muted-foreground/15 hover:text-foreground rounded-pill shrink-0 cursor-pointer p-0.5 transition-colors"
                          aria-label={`Xóa ${term}`}
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Section 2: Xu hướng tìm kiếm OCOP hôm nay */}
              <section>
                <div className="flex items-center justify-between pb-3">
                  <div className="flex items-center gap-2">
                    <Flame className="text-terracotta size-4" />
                    <h3 className="text-caption text-foreground font-bold uppercase tracking-wider">
                      {t('searchModal.trendingTitle')}
                    </h3>
                  </div>
                  <span className="border-primary/20 bg-primary/10 text-primary rounded-pill text-caption px-2.5 py-0.5 font-medium">
                    {t('searchModal.updatedBadge')}
                  </span>
                </div>

                {isTrendingLoading ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {SKELETON_TRENDING_KEYS.map((key) => (
                      <div key={key} className="bg-muted/40 rounded-surface h-12 animate-pulse" />
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {trendingSearches.map((item) => (
                      <button
                        key={item.rank}
                        type="button"
                        onClick={() => {
                          handleSelectKeyword(item.keyword);
                        }}
                        className="border-border/60 hover:border-primary/50 hover:bg-muted/30 rounded-surface bg-background group flex h-12 cursor-pointer items-center justify-between border px-3 text-left transition-all"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            className={cn(
                              'rounded-inner text-caption size-5.5 flex shrink-0 items-center justify-center font-bold',
                              item.rank === 1
                                ? 'bg-ocop-star shadow-2xs text-white'
                                : item.rank === 2
                                  ? 'bg-primary shadow-2xs text-white'
                                  : item.rank === 3
                                    ? 'bg-terracotta shadow-2xs text-white'
                                    : 'bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-primary',
                            )}
                          >
                            {item.rank}
                          </span>
                          <span className="text-caption text-foreground group-hover:text-primary truncate font-semibold">
                            {formatTrendingKeyword(item.keyword)}
                          </span>
                        </div>

                        <ArrowUpRight className="text-muted-foreground/50 group-hover:text-primary ml-2 size-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Section 3: Khám phá theo danh mục OCOP */}
              <section>
                <div className="flex items-center gap-2 pb-3">
                  <LayoutGrid className="text-primary size-4" />
                  <h3 className="text-caption text-foreground font-bold uppercase tracking-wider">
                    {t('searchModal.categoriesTitle')}
                  </h3>
                </div>

                {isCategoriesLoading ? (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                    {SKELETON_CATEGORY_KEYS.map((key) => (
                      <div key={key} className="bg-muted/40 rounded-surface h-24 animate-pulse" />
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
                            'rounded-surface group flex cursor-pointer flex-col items-center justify-center gap-2.5 border p-3.5 text-center transition-all hover:scale-[1.02] active:scale-[0.98]',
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
                          <span className="text-caption font-bold tracking-tight">{cat.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {/* 3. Footer */}
        <div className="border-border/40 bg-muted/20 text-caption flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5 sm:px-6">
          <div className="text-muted-foreground flex items-center gap-2">
            <Lightbulb className="text-primary size-4 shrink-0" />
            <span className="text-caption">
              <strong className="text-primary font-semibold">{t('searchModal.tipPrefix')} </strong>
              {t('searchModal.tipContent')}
            </span>
          </div>

          <div className="text-muted-foreground text-caption hidden items-center gap-2 md:flex">
            <span>{t('searchModal.hotkeyTab')}</span>
            <span>•</span>
            <span>{t('searchModal.hotkeyEnter')}</span>
            <span>•</span>
            <kbd className="border-border/60 bg-background text-foreground shadow-2xs rounded-inner text-caption border px-1.5 py-0.5 font-mono">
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
