import { Star } from 'lucide-react';

import { cn } from '@/lib/utils';

export interface StarRatingFilterProps {
  selectedStars: (3 | 4 | 5)[];
  onToggleStar: (star: 3 | 4 | 5) => void;
  /** Products per star rating; undefined while loading, so no number shows. */
  facetCounts?: Partial<Record<3 | 4 | 5, number>> | undefined;
}

const STAR_LEVELS: {
  star: 3 | 4 | 5;
  badgeLabel: string;
  levelLabel: string;
  badgeClass: string;
}[] = [
  {
    star: 5,
    badgeLabel: 'OCOP 5 Sao',
    levelLabel: 'Quốc Gia',
    badgeClass: 'bg-ocop-star text-white',
  },
  {
    star: 4,
    badgeLabel: 'OCOP 4 Sao',
    levelLabel: 'Cấp Tỉnh',
    badgeClass: 'bg-primary text-white',
  },
  {
    star: 3,
    badgeLabel: 'OCOP 3 Sao',
    levelLabel: 'Cấp Huyện',
    badgeClass: 'bg-terracotta text-white',
  },
];

export function StarRatingFilter({
  selectedStars,
  onToggleStar,
  facetCounts,
}: StarRatingFilterProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-body text-foreground font-bold">Hạng Sao OCOP</h3>
        <span className="text-primary bg-primary/10 rounded-pill text-caption px-2 py-0.5 font-semibold">
          Tiêu chuẩn
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {STAR_LEVELS.map((item) => {
          const isChecked = selectedStars.includes(item.star);
          const count = facetCounts ? (facetCounts[item.star] ?? 0) : undefined;

          return (
            <label
              key={`star-filter-${String(item.star)}`}
              className={cn(
                'rounded-control border-border/60 hover:border-primary/50 flex min-h-11 cursor-pointer select-none items-center justify-between border px-3 py-2 transition-all',
                isChecked
                  ? 'bg-primary/5 border-primary/60 ring-primary/20 ring-1'
                  : 'bg-background',
              )}
            >
              <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => {
                    onToggleStar(item.star);
                  }}
                  className="border-border text-primary focus:ring-primary rounded-inner size-4 shrink-0 cursor-pointer"
                />
                <span
                  className={cn(
                    'rounded-control text-caption shadow-2xs flex shrink-0 items-center gap-1 px-2 py-0.5 font-bold',
                    item.badgeClass,
                  )}
                >
                  <Star className="size-3 fill-current" />
                  <span>{item.badgeLabel}</span>
                </span>
                <span className="text-muted-foreground text-caption truncate whitespace-nowrap font-medium">
                  {item.levelLabel}
                </span>
              </div>

              {count !== undefined && (
                <span className="text-muted-foreground text-caption shrink-0 pl-2 font-semibold tabular-nums">
                  {count}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}
