import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';

import {
  type ProvinceItem,
  type RegionItem,
  useCatalogProvinces,
  useCatalogRegions,
} from '@/features/catalog/api';
import { cn } from '@/lib/utils';

export interface RegionProvinceFilterProps {
  selectedRegion: string;
  selectedProvinces: string[];
  onSelectRegion: (regionCode: string) => void;
  onToggleProvince: (provinceCode: string) => void;
  onProvincesLoaded?: (provinces: ProvinceItem[]) => void;
  onRegionsLoaded?: (regions: RegionItem[]) => void;
  /** Products per province code; undefined while loading, so no number shows. */
  provinceCounts?: Record<string, number> | undefined;
}

export function RegionProvinceFilter({
  selectedRegion,
  selectedProvinces,
  onSelectRegion,
  onToggleProvince,
  provinceCounts,
}: RegionProvinceFilterProps) {
  const [provinceSearch, setProvinceSearch] = useState('');

  const { data: dbRegions = [] } = useCatalogRegions();
  const { data: dbProvinces = [] } = useCatalogProvinces(selectedRegion || undefined);

  const regions = dbRegions;

  const provinces = useMemo(
    () =>
      dbProvinces.map((p) => ({
        code: p.code,
        name: p.name,
        count: provinceCounts ? (provinceCounts[p.code] ?? 0) : undefined,
      })),
    [dbProvinces, provinceCounts],
  );

  // Filter provinces by instant search text
  const filteredProvinces = useMemo(() => {
    const term = provinceSearch.trim().toLowerCase();
    if (!term) return provinces;
    return provinces.filter((p) => p.name.toLowerCase().includes(term));
  }, [provinces, provinceSearch]);

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-body text-foreground font-bold">Vùng Miền & Xuất Xứ</h3>

      {/* Mini Province Search Input */}
      <div className="bg-muted/50 border-border/60 focus-within:border-primary focus-within:ring-primary/20 rounded-control flex items-center border px-2.5 py-1.5 transition-all focus-within:ring-1">
        <Search className="text-muted-foreground mr-2 size-3.5 shrink-0" />
        <input
          type="text"
          value={provinceSearch}
          onChange={(e) => {
            setProvinceSearch(e.target.value);
          }}
          placeholder="Tìm nhanh tỉnh thành..."
          className="placeholder:text-muted-foreground text-foreground text-caption outline-hidden w-full bg-transparent"
        />
      </div>

      {/* Region selector pills */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {regions.slice(0, 5).map((r) => {
          const isSelected = selectedRegion === r.code;
          return (
            <button
              key={r.code}
              type="button"
              onClick={() => {
                onSelectRegion(r.code);
              }}
              className={cn(
                'rounded-control text-caption cursor-pointer border px-2.5 py-1 font-semibold transition-colors',
                isSelected
                  ? 'bg-primary border-primary shadow-2xs text-white'
                  : 'bg-muted/70 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground',
              )}
            >
              {r.name}
            </button>
          );
        })}
      </div>

      {/* Province checkboxes */}
      <div className="flex max-h-52 flex-col gap-1.5 overflow-y-auto pr-1">
        {filteredProvinces.length === 0 ? (
          <div className="text-muted-foreground text-caption py-2 text-center">
            Không tìm thấy tỉnh thành
          </div>
        ) : (
          filteredProvinces.map((prov) => {
            const isChecked = selectedProvinces.includes(prov.code);

            return (
              <label
                key={prov.code}
                className={cn(
                  'rounded-control hover:bg-muted/60 text-caption flex cursor-pointer select-none items-center justify-between p-2 transition-colors',
                  isChecked && 'bg-primary/5 text-primary font-semibold',
                )}
              >
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => {
                      onToggleProvince(prov.code);
                    }}
                    className="border-border text-primary focus:ring-primary rounded-inner size-4 cursor-pointer"
                  />
                  <span className="line-clamp-1">{prov.name}</span>
                </div>

                {prov.count !== undefined && (
                  <span className="text-muted-foreground font-normal tabular-nums">
                    {prov.count}
                  </span>
                )}
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}
