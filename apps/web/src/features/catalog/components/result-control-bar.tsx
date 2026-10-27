import { Filter, LayoutGrid, List } from 'lucide-react';

import type { CatalogSortOption } from '@/features/catalog/types';
import { cn } from '@/lib/utils';
import { Button } from '@/shared/ui';

export interface ResultControlBarProps {
  total: number;
  query?: string | undefined;
  sort: CatalogSortOption;
  order: 'asc' | 'desc';
  view: 'grid' | 'list';
  onSortChange: (sort: CatalogSortOption, order: 'asc' | 'desc') => void;
  onViewChange: (view: 'grid' | 'list') => void;
  onOpenMobileFilters: () => void;
  className?: string | undefined;
}

export function ResultControlBar({
  total,
  query,
  sort,
  order,
  view,
  onSortChange,
  onViewChange,
  onOpenMobileFilters,
  className,
}: ResultControlBarProps) {
  // Combine sort and order into composite key for select dropdown
  const sortKey = `${sort}_${order}`;

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    const parts = val.split('_');
    const selectedSort = (parts[0] ?? 'publishedAt') as CatalogSortOption;
    const selectedOrder = (parts[1] ?? 'desc') as 'asc' | 'desc';
    onSortChange(selectedSort, selectedOrder);
  };

  return (
    <div
      className={cn(
        'border-border/40 flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      {/* 1. Result count & query display */}
      <div>
        <h1 className="text-heading text-foreground flex flex-wrap items-baseline gap-1.5 font-bold">
          <span>Kết quả:</span>
          <span className="text-primary">{total} sản phẩm</span>
          {query ? (
            <span className="text-muted-foreground text-body font-normal">
              phù hợp với từ khóa &ldquo;{query}&rdquo;
            </span>
          ) : (
            <span className="text-muted-foreground text-body font-normal">OCOP toàn quốc</span>
          )}
        </h1>
      </div>

      {/* 2. Controls: Filter button (mobile), Sort Dropdown & Layout Toggles */}
      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
        {/* Mobile filter button (< lg screens) */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onOpenMobileFilters}
          className="text-caption flex items-center gap-1.5 font-semibold lg:hidden"
        >
          <Filter className="text-primary size-4" />
          <span>Bộ lọc</span>
        </Button>

        {/* Sorter Dropdown */}
        <div className="bg-background border-border/60 rounded-control shadow-xs flex items-center border px-3 py-1.5">
          <label
            htmlFor="catalog-sort"
            className="text-muted-foreground text-caption mr-2 shrink-0 font-medium"
          >
            Sắp xếp theo:
          </label>
          <select
            id="catalog-sort"
            value={sortKey}
            onChange={handleSelectChange}
            className="text-foreground text-caption outline-hidden cursor-pointer bg-transparent font-semibold"
          >
            <option value="ocopRating_desc">⭐ Hạng sao OCOP cao nhất</option>
            <option value="publishedAt_desc">Mới nhất</option>
            <option value="price_asc">Giá: Thấp đến cao</option>
            <option value="price_desc">Giá: Cao đến thấp</option>
            <option value="soldCount_desc">Bán chạy nhất</option>
            <option value="ratingAverage_desc">Đánh giá cao nhất</option>
          </select>
        </div>

        {/* Grid / List View Toggle */}
        <div className="bg-muted/60 border-border/40 rounded-control hidden items-center border p-0.5 sm:flex">
          <button
            type="button"
            onClick={() => {
              onViewChange('grid');
            }}
            className={cn(
              'rounded-inner cursor-pointer p-1.5 transition-colors',
              view === 'grid'
                ? 'bg-background text-primary shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
            title="Dạng lưới"
          >
            <LayoutGrid className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              onViewChange('list');
            }}
            className={cn(
              'rounded-inner cursor-pointer p-1.5 transition-colors',
              view === 'list'
                ? 'bg-background text-primary shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
            title="Dạng danh sách"
          >
            <List className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
