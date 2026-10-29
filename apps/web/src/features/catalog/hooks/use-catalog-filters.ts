import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { CatalogFilterState, CatalogSortOption } from '@/features/catalog/types';

const VALID_SORTS = new Set<CatalogSortOption>([
  'publishedAt',
  'price',
  'featuredOrder',
  'ocopRating',
  'ratingAverage',
  'soldCount',
]);

export interface UseCatalogFiltersResult {
  filters: CatalogFilterState;
  setQuery: (newQ: string) => void;
  setCategory: (catSlug: string) => void;
  setRegion: (regionCode: string) => void;
  toggleProvince: (provinceCode: string) => void;
  toggleStar: (star: 3 | 4 | 5) => void;
  setPriceRange: (minPrice?: number, maxPrice?: number) => void;
  setSort: (newSort: CatalogSortOption, newOrder?: 'asc' | 'desc') => void;
  setPage: (newPage: number) => void;
  setView: (newView: 'grid' | 'list') => void;
  clearAllFilters: () => void;
}

export function useCatalogFilters(): UseCatalogFiltersResult {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters: CatalogFilterState = useMemo(() => {
    const q = searchParams.get('q') ?? searchParams.get('search') ?? '';
    const category = searchParams.get('category') ?? '';
    const region = searchParams.get('region') ?? '';

    const provinceRaw = searchParams.get('province') ?? searchParams.get('provinces');
    const provinces = provinceRaw
      ? provinceRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const starRaw = searchParams.get('star') ?? searchParams.get('stars');
    const stars: (3 | 4 | 5)[] = [];
    if (starRaw) {
      starRaw.split(',').forEach((s) => {
        const num = Number(s.trim());
        if (num === 3 || num === 4 || num === 5) {
          stars.push(num);
        }
      });
    }

    const minPriceRaw = searchParams.get('minPrice');
    const maxPriceRaw = searchParams.get('maxPrice');
    const minPrice = minPriceRaw !== null ? Math.max(0, Number(minPriceRaw)) : undefined;
    const maxPrice = maxPriceRaw !== null ? Math.max(0, Number(maxPriceRaw)) : undefined;

    const sortParam = searchParams.get('sort');
    const sort: CatalogSortOption =
      sortParam && VALID_SORTS.has(sortParam as CatalogSortOption)
        ? (sortParam as CatalogSortOption)
        : 'publishedAt';

    const orderParam = searchParams.get('order');
    const order: 'asc' | 'desc' = orderParam === 'asc' ? 'asc' : 'desc';

    const pageParam = searchParams.get('page');
    const page = pageParam ? Math.max(1, Number(pageParam)) : 1;

    const viewParam = searchParams.get('view');
    const view: 'grid' | 'list' = viewParam === 'list' ? 'list' : 'grid';

    return {
      q,
      category,
      region,
      provinces,
      stars,
      minPrice,
      maxPrice,
      sort,
      order,
      page,
      view,
    };
  }, [searchParams]);

  const updateParams = useCallback(
    (mutator: (params: URLSearchParams) => void, keepPage = false) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (!keepPage) {
            next.delete('page');
          }
          mutator(next);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setQuery = useCallback(
    (newQ: string) => {
      updateParams((p) => {
        const trimmed = newQ.trim();
        if (trimmed) {
          p.set('q', trimmed);
        } else {
          p.delete('q');
        }
      });
    },
    [updateParams],
  );

  const setCategory = useCallback(
    (catSlug: string) => {
      updateParams((p) => {
        if (catSlug) {
          p.set('category', catSlug);
        } else {
          p.delete('category');
        }
      });
    },
    [updateParams],
  );

  const setRegion = useCallback(
    (regionCode: string) => {
      updateParams((p) => {
        if (regionCode && p.get('region') !== regionCode) {
          p.set('region', regionCode);
          // If switching region, clear specific province filters
          p.delete('province');
          p.delete('provinces');
        } else {
          p.delete('region');
        }
      });
    },
    [updateParams],
  );

  const toggleProvince = useCallback(
    (provinceCode: string) => {
      updateParams((p) => {
        const provinceParam = p.get('province') ?? p.get('provinces');
        p.delete('provinces');
        const current = provinceParam ? provinceParam.split(',').filter(Boolean) : [];
        const next = current.includes(provinceCode)
          ? current.filter((c) => c !== provinceCode)
          : [...current, provinceCode];

        if (next.length > 0) {
          p.set('province', next.join(','));
        } else {
          p.delete('province');
        }
      });
    },
    [updateParams],
  );

  const toggleStar = useCallback(
    (star: 3 | 4 | 5) => {
      updateParams((p) => {
        const currentStr = p.get('star') ?? p.get('stars') ?? '';
        p.delete('stars');
        const current = currentStr
          ? currentStr
              .split(',')
              .map(Number)
              .filter((n): n is 3 | 4 | 5 => n === 3 || n === 4 || n === 5)
          : [];

        const next = current.includes(star)
          ? current.filter((s) => s !== star)
          : [...current, star];

        if (next.length > 0) {
          p.set('star', next.sort((a, b) => b - a).join(','));
        } else {
          p.delete('star');
        }
      });
    },
    [updateParams],
  );

  const setPriceRange = useCallback(
    (minPrice?: number, maxPrice?: number) => {
      updateParams((p) => {
        if (minPrice !== undefined && minPrice >= 0) {
          p.set('minPrice', String(minPrice));
        } else {
          p.delete('minPrice');
        }

        if (maxPrice !== undefined && maxPrice >= 0) {
          p.set('maxPrice', String(maxPrice));
        } else {
          p.delete('maxPrice');
        }
      });
    },
    [updateParams],
  );

  const setSort = useCallback(
    (newSort: CatalogSortOption, newOrder: 'asc' | 'desc' = 'desc') => {
      updateParams((p) => {
        p.set('sort', newSort);
        p.set('order', newOrder);
      });
    },
    [updateParams],
  );

  const setPage = useCallback(
    (newPage: number) => {
      updateParams((p) => {
        if (newPage > 1) {
          p.set('page', String(newPage));
        } else {
          p.delete('page');
        }
      }, true);
    },
    [updateParams],
  );

  const setView = useCallback(
    (newView: 'grid' | 'list') => {
      updateParams((p) => {
        if (newView === 'list') {
          p.set('view', 'list');
        } else {
          p.delete('view');
        }
      }, true);
    },
    [updateParams],
  );

  const clearAllFilters = useCallback(() => {
    updateParams((p) => {
      p.delete('category');
      p.delete('region');
      p.delete('province');
      p.delete('provinces');
      p.delete('star');
      p.delete('stars');
      p.delete('minPrice');
      p.delete('maxPrice');
      p.delete('sort');
      p.delete('order');
    });
  }, [updateParams]);

  return {
    filters,
    setQuery,
    setCategory,
    setRegion,
    toggleProvince,
    toggleStar,
    setPriceRange,
    setSort,
    setPage,
    setView,
    clearAllFilters,
  };
}
