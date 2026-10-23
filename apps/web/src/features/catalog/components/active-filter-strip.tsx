import { X } from 'lucide-react';

import type { CatalogFilterState } from '@/features/catalog/types';
import { cn } from '@/lib/utils';

export interface ActiveFilterStripProps {
  filters: CatalogFilterState;
  onRemoveRegion: () => void;
  onRemoveStar: (star: 3 | 4 | 5) => void;
  onRemovePrice: () => void;
  onRemoveProvince: (provinceCode: string) => void;
  onRemoveCategory: () => void;
  onClearAll: () => void;
  provinceNameMap?: Record<string, string> | undefined;
  regionNameMap?: Record<string, string> | undefined;
  categoryName?: string | undefined;
  className?: string | undefined;
}

function formatPriceShort(priceMinor: number): string {
  return `${priceMinor.toLocaleString('vi-VN')}đ`;
}

export function ActiveFilterStrip({
  filters,
  onRemoveRegion,
  onRemoveStar,
  onRemovePrice,
  onRemoveProvince,
  onRemoveCategory,
  onClearAll,
  provinceNameMap = {},
  regionNameMap = {},
  categoryName,
  className,
}: ActiveFilterStripProps) {
  const hasRegion = Boolean(filters.region);
  const hasStars = filters.stars.length > 0;
  const hasPrice = filters.minPrice !== undefined || filters.maxPrice !== undefined;
  const hasProvinces = filters.provinces.length > 0;
  const hasCategory = Boolean(filters.category);

  const hasAnyFilter = hasRegion || hasStars || hasPrice || hasProvinces || hasCategory;
  if (!hasAnyFilter) return null;

  return (
    <div className={cn('text-caption flex flex-wrap items-center gap-2 pt-3', className)}>
      <span className="text-muted-foreground font-semibold">Đang lọc:</span>

      {/* Region chip */}
      {hasRegion && (
        <span className="bg-primary/10 text-primary border-primary/30 rounded-surface flex items-center gap-1.5 border px-2.5 py-1 font-medium">
          <span>Vùng: {regionNameMap[filters.region] ?? filters.region}</span>
          <button
            type="button"
            onClick={onRemoveRegion}
            className="hover:text-primary-dark rounded-pill cursor-pointer p-0.5"
            title="Xóa lọc vùng"
          >
            <X className="size-3.5" />
          </button>
        </span>
      )}

      {/* Category chip */}
      {hasCategory && (
        <span className="bg-primary/10 text-primary border-primary/30 rounded-surface flex items-center gap-1.5 border px-2.5 py-1 font-medium">
          <span>Danh mục: {categoryName ?? filters.category}</span>
          <button
            type="button"
            onClick={onRemoveCategory}
            className="hover:text-primary-dark rounded-pill cursor-pointer p-0.5"
            title="Xóa lọc danh mục"
          >
            <X className="size-3.5" />
          </button>
        </span>
      )}

      {/* Star ratings chips */}
      {filters.stars.map((star) => (
        <span
          key={`star-${String(star)}`}
          className="bg-ocop-star-light text-ocop-star-foreground border-ocop-star/30 rounded-surface flex items-center gap-1.5 border px-2.5 py-1 font-medium"
        >
          <span>OCOP {String(star)} Sao</span>
          <button
            type="button"
            onClick={() => {
              onRemoveStar(star);
            }}
            className="rounded-pill cursor-pointer p-0.5 hover:opacity-80"
            title={`Xóa lọc OCOP ${String(star)} Sao`}
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}

      {/* Price range chip */}
      {hasPrice && (
        <span className="bg-muted text-foreground border-border/80 rounded-surface flex items-center gap-1.5 border px-2.5 py-1 font-medium">
          <span>
            {filters.minPrice !== undefined && filters.maxPrice !== undefined
              ? `${formatPriceShort(filters.minPrice)} - ${formatPriceShort(filters.maxPrice)}`
              : filters.minPrice !== undefined
                ? `Từ ${formatPriceShort(filters.minPrice)}`
                : `Đến ${formatPriceShort(filters.maxPrice ?? 0)}`}
          </span>
          <button
            type="button"
            onClick={onRemovePrice}
            className="text-muted-foreground hover:text-foreground rounded-pill cursor-pointer p-0.5"
            title="Xóa khoảng giá"
          >
            <X className="size-3.5" />
          </button>
        </span>
      )}

      {/* Province chips */}
      {filters.provinces.map((pCode) => (
        <span
          key={`prov-${pCode}`}
          className="bg-primary/10 text-primary border-primary/30 rounded-surface flex items-center gap-1.5 border px-2.5 py-1 font-medium"
        >
          <span>{provinceNameMap[pCode] ?? pCode}</span>
          <button
            type="button"
            onClick={() => {
              onRemoveProvince(pCode);
            }}
            className="hover:text-primary-dark rounded-pill cursor-pointer p-0.5"
            title={`Xóa lọc ${provinceNameMap[pCode] ?? pCode}`}
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}

      {/* Clear all button */}
      <button
        type="button"
        onClick={onClearAll}
        className="text-terracotta hover:text-terracotta/80 ml-2 cursor-pointer font-semibold underline underline-offset-4 transition-colors"
      >
        Xóa tất cả
      </button>
    </div>
  );
}
