import { Flame, Sparkles } from 'lucide-react';

import { useTrendingSearches } from '@/features/catalog/api';
import { cn } from '@/lib/utils';

export interface TrendingBadgesStripProps {
  onSelectKeyword: (keyword: string) => void;
  onSelectStar?: ((star: 3 | 4 | 5) => void) | undefined;
  className?: string | undefined;
}

const FALLBACK_TRENDING = [
  'Trà Shan Tuyết Cổ Thụ',
  'Mật ong Bạc hà Mèo Vạc',
  'Gạo ST25 Ông Cua',
  'Hạt điều Bình Phước',
  'Nước mắm Phú Quốc',
  'Hồng treo gió Đà Lạt',
];

export function TrendingBadgesStrip({
  onSelectKeyword,
  onSelectStar,
  className,
}: TrendingBadgesStripProps) {
  const { data: trendingData = [] } = useTrendingSearches();

  const keywords =
    trendingData.length > 0 ? trendingData.map((item) => item.keyword) : FALLBACK_TRENDING;

  return (
    <div className={cn('text-caption flex flex-wrap items-center gap-2 pt-2', className)}>
      <div className="text-muted-foreground flex items-center gap-1.5 font-medium">
        <Flame className="text-terracotta size-4" />
        <span>Xu hướng:</span>
      </div>

      {keywords.map((kw) => (
        <button
          key={kw}
          type="button"
          onClick={() => {
            onSelectKeyword(kw);
          }}
          className="bg-muted/70 text-foreground hover:bg-primary/10 hover:text-primary rounded-pill border-border/50 cursor-pointer border px-3 py-1 font-medium transition-colors"
        >
          {kw}
        </button>
      ))}

      {onSelectStar && (
        <button
          type="button"
          onClick={() => {
            onSelectStar(5);
          }}
          className="bg-ocop-star-light text-ocop-star-foreground border-ocop-star/30 rounded-pill flex cursor-pointer items-center gap-1 border px-3 py-1 font-semibold transition-opacity hover:opacity-85"
        >
          <Sparkles className="size-3.5 fill-current" />
          <span>⭐ OCOP 5 Sao</span>
        </button>
      )}
    </div>
  );
}
