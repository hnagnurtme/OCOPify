import {
  ArrowUpRight,
  Clock,
  Coffee,
  Flame,
  FlaskConical,
  Gift,
  LayoutGrid,
  Lightbulb,
  QrCode,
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
    bgClass: 'bg-[#E8F5E9] border-[#C8E6C9] text-[#1E4D2B]',
    iconBg: 'bg-white text-[#1E4D2B]',
  },
  {
    icon: FlaskConical,
    bgClass: 'bg-[#FFF8E1] border-[#FFECB3] text-[#B78103]',
    iconBg: 'bg-white text-[#B78103]',
  },
  {
    icon: Sparkles,
    bgClass: 'bg-[#E0F2F1] border-[#B2DFDB] text-[#00695C]',
    iconBg: 'bg-white text-[#00695C]',
  },
  {
    icon: Utensils,
    bgClass: 'bg-[#FFF3E0] border-[#FFE0B2] text-[#E65100]',
    iconBg: 'bg-white text-[#E65100]',
  },
  {
    icon: Gift,
    bgClass: 'bg-[#FCE4EC] border-[#F8BBD0] text-[#C2185B]',
    iconBg: 'bg-white text-[#C2185B]',
  },
];

function getCategoryPalette(index: number) {
  const mod = index % CATEGORY_PALETTES.length;
  const match = CATEGORY_PALETTES[mod];
  return (
    match ?? {
      icon: Coffee,
      bgClass: 'bg-[#E8F5E9] border-[#C8E6C9] text-[#1E4D2B]',
      iconBg: 'bg-white text-[#1E4D2B]',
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
      <div className="animate-in fade-in zoom-in-95 relative z-10 w-full max-w-4xl overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl duration-150">
        {/* 1. Header Search Bar matching Figma Frame 424:22268 */}
        <div className="border-b border-gray-100 p-4 sm:p-5">
          <form onSubmit={handleSubmit} className="flex items-center gap-3">
            <div className="shadow-2xs flex flex-1 items-center rounded-xl border-2 border-[#1E4D2B] bg-white px-3.5 py-2.5 transition-all focus-within:ring-2 focus-within:ring-[#1E4D2B]/20">
              <Search className="mr-3 h-5 w-5 shrink-0 text-gray-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                placeholder={t('searchModal.placeholder')}
                className="w-full text-xs text-gray-900 outline-none placeholder:text-gray-400 sm:text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                  }}
                  className="mr-2 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {/* Integrated OCOP QR Scanner button inside input */}
              <Link
                to="/catalog?verify=qr"
                onClick={onClose}
                className="flex items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700 transition-colors hover:border-[#1E4D2B] hover:text-[#1E4D2B]"
                title="Quét mã QR OCOP"
              >
                <QrCode className="h-4 w-4" />
                <span className="hidden sm:inline">Quét QR</span>
              </Link>
            </div>

            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
              aria-label="Đóng tìm kiếm"
            >
              <X className="h-6 w-6" />
            </button>
          </form>
        </div>

        {/* 2. Modal Body matching Figma Frame 424:22008 */}
        <div className="max-h-[70vh] overflow-y-auto p-4 sm:p-6">
          {query.trim().length > 0 ? (
            /* Live suggestions view */
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                  {t('searchModal.suggestionsTitle')}
                </span>
                <span className="text-xs text-gray-400">{searchResults.length} kết quả</span>
              </div>

              {isLoading ? (
                <div className="flex h-36 items-center justify-center">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#1E4D2B] border-t-transparent" />
                </div>
              ) : searchResults.length === 0 ? (
                <div className="py-10 text-center">
                  <Search className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                  <p className="text-sm text-gray-500">{t('searchModal.noResults')}</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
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
                        className="group flex items-center justify-between gap-4 py-3 transition-colors hover:bg-emerald-50/30"
                      >
                        <div className="flex items-center gap-3">
                          <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border border-gray-200 bg-slate-50">
                            {thumbObj?.url ? (
                              <img
                                src={thumbObj.url}
                                alt={thumbObj.altText ?? item.name}
                                className="h-full w-full object-cover transition-transform group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-xs text-gray-400">
                                OCOP
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="line-clamp-1 text-sm font-semibold text-gray-900 group-hover:text-[#1E4D2B]">
                              {item.name}
                            </p>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">
                              <span className="py-0.2 rounded border border-amber-200 bg-amber-50 px-1.5 text-[10px] font-bold text-amber-700">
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
                          <p className="text-sm font-bold text-[#1E4D2B]">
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
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1E4D2B] hover:underline"
                    >
                      <span>
                        {t('searchModal.viewAllResults')} &ldquo;{query}&rdquo;
                      </span>
                      <ArrowUpRight className="h-4 w-4" />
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
                      <Clock className="h-4 w-4 text-gray-500" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
                        {t('searchModal.recentTitle')}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={clearSearches}
                      className="text-xs font-medium text-gray-400 transition-colors hover:text-gray-700"
                    >
                      {t('searchModal.clearAll')}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((term) => (
                      <div
                        key={term}
                        className="group inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-700 transition-all hover:border-gray-300 hover:bg-gray-50"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectKeyword(term);
                          }}
                          className="font-medium hover:text-[#1E4D2B]"
                        >
                          {term}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeSearch(term);
                          }}
                          className="rounded-full p-0.5 text-gray-400 transition-colors hover:bg-gray-200 hover:text-gray-600"
                          aria-label={`Xóa ${term}`}
                        >
                          <X className="h-3 w-3" />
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
                    <Flame className="h-4 w-4 text-orange-500" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
                      {t('searchModal.trendingTitle')}
                    </h3>
                  </div>
                  <span className="rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    {t('searchModal.updatedBadge')}
                  </span>
                </div>

                {isTrendingLoading ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {SKELETON_TRENDING_KEYS.map((key) => (
                      <div key={key} className="h-12 animate-pulse rounded-xl bg-gray-100" />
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
                          className="group flex items-center justify-between rounded-xl border border-gray-100 bg-white p-3 text-left transition-all hover:border-[#1E4D2B] hover:bg-emerald-50/20"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <span
                              className={cn(
                                'flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold',
                                isTop1
                                  ? 'bg-orange-500 text-white'
                                  : 'bg-gray-100 text-gray-700 group-hover:bg-[#1E4D2B] group-hover:text-white',
                              )}
                            >
                              {item.rank}
                            </span>
                            <span className="truncate text-xs font-semibold text-gray-900 group-hover:text-[#1E4D2B]">
                              {item.keyword}
                            </span>
                          </div>

                          {item.growth ? (
                            <span className="ml-2 shrink-0 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              {item.growth}
                            </span>
                          ) : (
                            <ArrowUpRight className="ml-2 h-4 w-4 shrink-0 text-gray-400 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#1E4D2B]" />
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
                  <LayoutGrid className="h-4 w-4 text-[#1E4D2B]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-800">
                    {t('searchModal.categoriesTitle')}
                  </h3>
                </div>

                {isCategoriesLoading ? (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
                    {SKELETON_CATEGORY_KEYS.map((key) => (
                      <div key={key} className="h-24 animate-pulse rounded-xl bg-gray-100" />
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
                            'group flex flex-col items-center justify-center gap-2.5 rounded-xl border p-4 text-center transition-all hover:scale-[1.02] active:scale-[0.98]',
                            palette.bgClass,
                          )}
                        >
                          <div
                            className={cn(
                              'shadow-2xs flex h-10 w-10 items-center justify-center rounded-full transition-transform group-hover:scale-110',
                              palette.iconBg,
                            )}
                          >
                            <IconComponent className="h-5 w-5" />
                          </div>
                          <span className="text-xs font-bold tracking-tight">{cat.name}</span>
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-gray-50/70 px-4 py-3 text-xs sm:px-6">
          <div className="flex items-center gap-2 text-gray-600">
            <Lightbulb className="h-4 w-4 shrink-0 text-[#1E4D2B]" />
            <span className="text-[11px] sm:text-xs">
              <strong className="font-semibold text-[#1E4D2B]">
                {t('searchModal.tipPrefix')}{' '}
              </strong>
              {t('searchModal.tipContent')}
            </span>
          </div>

          <div className="hidden items-center gap-2 text-[11px] text-gray-500 md:flex">
            <span>{t('searchModal.hotkeyTab')}</span>
            <span>•</span>
            <span>{t('searchModal.hotkeyEnter')}</span>
            <span>•</span>
            <kbd className="shadow-2xs rounded border border-gray-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-gray-700">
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
