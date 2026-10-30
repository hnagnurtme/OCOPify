import {
  Compass,
  Globe2,
  LocateFixed,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import { useProvinceMapStats, useRegions } from '@/features/home/api';
import {
  DEFAULT_PROVINCE_CODE,
  PROVINCE_GEO_METADATA_MAP,
} from '@/features/home/data/province-geo-metadata';
import type { ProvinceMapStatItem } from '@/features/home/types';
import { cn } from '@/lib/utils';

import { ProvinceSpotlightCard } from './province-spotlight-card';
import { VietnamOcopSvgMap } from './vietnam-ocop-svg-map';
import { VietnamOcopTileMap } from './vietnam-ocop-tile-map';

export interface OcopInteractiveMapSectionProps {
  className?: string;
  defaultMapView?: 'tile' | 'svg';
}

export function OcopInteractiveMapSection({
  className,
  defaultMapView = 'tile',
}: OcopInteractiveMapSectionProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  const provinceParam = searchParams.get('province') ?? searchParams.get('provinces');
  const regionParam = searchParams.get('region');
  const starParam = searchParams.get('star') ?? searchParams.get('stars');
  const viewParam = searchParams.get('view');

  const selectedProvinceCode = useMemo(() => {
    if (provinceParam && PROVINCE_GEO_METADATA_MAP[provinceParam]) {
      return provinceParam;
    }
    return DEFAULT_PROVINCE_CODE;
  }, [provinceParam]);

  const selectedRegionCode = useMemo(() => {
    return regionParam ?? null;
  }, [regionParam]);

  const starFilter = useMemo(() => {
    if (starParam) {
      const num = Number(starParam);
      if (num === 3 || num === 4 || num === 5) return num;
    }
    return null;
  }, [starParam]);

  const mapView = useMemo(() => {
    return viewParam === 'svg' ? 'svg' : defaultMapView;
  }, [viewParam, defaultMapView]);

  const [searchQuery, setSearchQuery] = useState<string>('');

  const { data: regions = [] } = useRegions();
  const { data: mapStats } = useProvinceMapStats();

  const provinceStatsList = useMemo(() => mapStats?.provinces ?? [], [mapStats?.provinces]);

  // Map province stats for quick lookup
  const statsMap = useMemo(() => {
    const map = new Map<string, ProvinceMapStatItem>();
    for (const stat of provinceStatsList) {
      map.set(stat.provinceCode, stat);
    }
    return map;
  }, [provinceStatsList]);

  const setSelectedProvinceCode = useCallback(
    (code: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('province', code);
          next.delete('provinces');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setSelectedRegionCode = useCallback(
    (region: string | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (region !== null) {
            next.set('region', region);
          } else {
            next.delete('region');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const setStarFilter = useCallback(
    (star: number | null) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (star !== null) {
            next.set('star', String(star));
            next.delete('stars');

            // If currently selected province does not have products for this star tier,
            // automatically select the first province that DOES have products for this star
            const currentStat = statsMap.get(selectedProvinceCode);
            const countForCurrent =
              star === 5
                ? (currentStat?.fiveStarCount ?? 0)
                : star === 4
                  ? (currentStat?.fourStarCount ?? 0)
                  : (currentStat?.threeStarCount ?? 0);

            if (countForCurrent <= 0) {
              const firstMatching = Object.values(PROVINCE_GEO_METADATA_MAP).find((p) => {
                const s = statsMap.get(p.provinceCode);
                const c =
                  star === 5
                    ? (s?.fiveStarCount ?? 0)
                    : star === 4
                      ? (s?.fourStarCount ?? 0)
                      : (s?.threeStarCount ?? 0);
                return c > 0;
              });
              if (firstMatching) {
                next.set('province', firstMatching.provinceCode);
              }
            }
          } else {
            next.delete('star');
            next.delete('stars');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams, statsMap, selectedProvinceCode],
  );

  const setMapView = useCallback(
    (view: 'tile' | 'svg') => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (view === 'svg') {
            next.set('view', 'svg');
          } else {
            next.delete('view');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Filter provinces for the quick selector pills
  const filteredProvinces = useMemo(() => {
    return Object.values(PROVINCE_GEO_METADATA_MAP).filter((prov) => {
      // 1. Region filter
      if (selectedRegionCode && prov.regionCode !== selectedRegionCode) {
        return false;
      }

      const stat = statsMap.get(prov.provinceCode);

      // 2. Star filter (Real data from DB)
      if (starFilter === 5) {
        const fiveCount = stat?.fiveStarCount ?? 0;
        if (fiveCount <= 0) return false;
      } else if (starFilter === 4) {
        const fourCount = stat?.fourStarCount ?? 0;
        if (fourCount <= 0) return false;
      } else if (starFilter === 3) {
        const threeCount = stat?.threeStarCount ?? 0;
        if (threeCount <= 0) return false;
      }

      // 3. Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = prov.provinceName.toLowerCase().includes(q);
        const matchesHeading = prov.spotlightHeading.toLowerCase().includes(q);
        const matchesVendors =
          stat?.topVendorNames.some((v) => v.toLowerCase().includes(q)) ?? false;
        if (!matchesName && !matchesHeading && !matchesVendors) {
          return false;
        }
      }

      return true;
    });
  }, [selectedRegionCode, starFilter, searchQuery, statsMap]);

  const activeStat = statsMap.get(selectedProvinceCode);

  return (
    <section
      id="ocop-map-section"
      className={cn('mx-auto w-full max-w-7xl space-y-8 px-4 py-12 sm:px-6 lg:px-8', className)}
    >
      {/* 1. Section Header: Title, Search & Star Filters */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1 lg:max-w-md xl:max-w-xl">
          <div className="text-primary inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
            <Compass className="text-primary size-4 shrink-0" />
            <span>BẢN ĐỒ ĐỊA LÝ OCOP QUỐC GIA</span>
          </div>
          <h2 className="text-foreground text-2xl font-black tracking-tight sm:text-3xl lg:text-4xl">
            Bản Đồ Đặc Sản OCOP 34 Tỉnh Thành – OCOPify
          </h2>
          <p className="text-muted-foreground text-xs sm:text-sm">
            Khám phá chuỗi giá trị bản địa, đặc sản OCOP được bảo hộ và các đơn vị cung cấp tiêu
            biểu toàn quốc.
          </p>
        </div>

        {/* Search Box & Star Filter Buttons: Pushed Flush to the Right */}
        <div className="flex flex-wrap items-center justify-end gap-3 sm:ml-auto">
          {/* Search Input Box: Unified White Background */}
          <div className="focus-within:border-primary focus-within:ring-primary/20 border-border/80 shadow-xs flex w-full shrink-0 items-center gap-2 rounded-2xl border bg-white px-3.5 py-2 transition-all focus-within:ring-2 sm:w-64 lg:w-72">
            <Search className="text-muted-foreground size-4 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
              }}
              placeholder="Tìm sản phẩm OCOP, tỉnh thành phố..."
              className="text-foreground placeholder:text-muted-foreground w-full bg-transparent text-xs font-medium outline-none sm:text-sm"
            />
            <LocateFixed className="text-muted-foreground/60 size-4 shrink-0" />
          </div>

          {/* Star Filter Tabs: Unified White Container & Identical Structure */}
          <div className="border-border/80 shadow-xs flex shrink-0 items-center gap-1 rounded-2xl border bg-white p-1">
            {/* Tab 1: Tất cả */}
            <button
              type="button"
              onClick={() => {
                setStarFilter(null);
              }}
              className={cn(
                'shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all sm:text-sm',
                starFilter === null
                  ? 'bg-primary shadow-xs font-bold text-white'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              Tất cả
            </button>

            {/* Tab 2: 5 Sao */}
            <button
              type="button"
              onClick={() => {
                setStarFilter(starFilter === 5 ? null : 5);
              }}
              className={cn(
                'flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all sm:text-sm',
                starFilter === 5
                  ? 'bg-primary shadow-xs font-bold text-white'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <Star
                className={cn(
                  'size-3.5 shrink-0 fill-current',
                  starFilter === 5 ? 'text-white' : 'text-[#F59E0B]',
                )}
              />
              <span>5 Sao</span>
            </button>

            {/* Tab 3: 4 Sao */}
            <button
              type="button"
              onClick={() => {
                setStarFilter(starFilter === 4 ? null : 4);
              }}
              className={cn(
                'flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all sm:text-sm',
                starFilter === 4
                  ? 'bg-primary shadow-xs font-bold text-white'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <Star
                className={cn(
                  'size-3.5 shrink-0 fill-current',
                  starFilter === 4 ? 'text-white' : 'text-[#2563EB]',
                )}
              />
              <span>4 Sao</span>
            </button>

            {/* Tab 4: 3 Sao */}
            <button
              type="button"
              onClick={() => {
                setStarFilter(starFilter === 3 ? null : 3);
              }}
              className={cn(
                'flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-semibold transition-all sm:text-sm',
                starFilter === 3
                  ? 'bg-primary shadow-xs font-bold text-white'
                  : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
              )}
            >
              <Star
                className={cn(
                  'size-3.5 shrink-0 fill-current',
                  starFilter === 3 ? 'text-white' : 'text-[#D97706]',
                )}
              />
              <span>3 Sao</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Ecological Regional Filter Tabs */}
      <div className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => {
            setSelectedRegionCode(null);
          }}
          className={cn(
            'shadow-xs shrink-0 rounded-2xl border px-4 py-2 text-xs font-bold transition-all',
            selectedRegionCode === null
              ? 'bg-primary border-primary text-white shadow-sm'
              : 'bg-card text-muted-foreground hover:text-foreground border-border/80 hover:border-primary/40',
          )}
        >
          Toàn quốc (34 Tỉnh)
        </button>
        {regions.map((region) => {
          const isActive = selectedRegionCode === region.code;
          return (
            <button
              key={region.code}
              type="button"
              onClick={() => {
                setSelectedRegionCode(isActive ? null : region.code);
              }}
              className={cn(
                'shadow-xs shrink-0 rounded-2xl border px-4 py-2 text-xs font-bold transition-all',
                isActive
                  ? 'bg-primary border-primary text-white shadow-sm'
                  : 'bg-card text-muted-foreground hover:text-foreground border-border/80 hover:border-primary/40',
              )}
            >
              {region.name}
            </button>
          );
        })}
      </div>

      {/* 3. Quick-Select Province Pills */}
      <div className="scrollbar-none flex items-center gap-2 overflow-x-auto pb-1">
        <span className="text-muted-foreground flex shrink-0 items-center gap-1 pr-1 text-xs font-semibold">
          <MapPin className="text-primary size-3" />
          <span>Tỉnh thành:</span>
        </span>
        {filteredProvinces.map((prov) => {
          const isSelected = prov.provinceCode === selectedProvinceCode;
          const stat = statsMap.get(prov.provinceCode);
          const pCount = stat?.productCount ?? 0;

          return (
            <button
              key={prov.provinceCode}
              type="button"
              onClick={() => {
                setSelectedProvinceCode(prov.provinceCode);
              }}
              className={cn(
                'flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all',
                isSelected
                  ? 'bg-primary border-primary shadow-xs text-white'
                  : 'bg-card text-foreground hover:bg-muted/80 border-border/70 hover:border-primary/40',
              )}
            >
              <span>{prov.provinceName.replace(/^(Thành phố|Tỉnh)\s+/i, '')}</span>
              {pCount > 0 && (
                <span
                  className={cn(
                    'py-0.2 rounded-full px-1.5 text-[10px] font-bold',
                    isSelected ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground',
                  )}
                >
                  {pCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 4. Split-Screen Layout (Left: Map 7-col, Right: Province Spotlight 5-col) */}
      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
        {/* Left Column: Interactive Vietnam Map */}
        <div className="flex flex-col lg:col-span-7">
          {mapView === 'tile' ? (
            <VietnamOcopTileMap
              selectedProvinceCode={selectedProvinceCode}
              onSelectProvince={setSelectedProvinceCode}
              starFilter={starFilter}
              regionFilter={selectedRegionCode}
              provinceStats={provinceStatsList}
              onSwitchToSvgView={() => {
                setMapView('svg');
              }}
              className="flex-1"
            />
          ) : (
            <VietnamOcopSvgMap
              selectedProvinceCode={selectedProvinceCode}
              onSelectProvince={setSelectedProvinceCode}
              starFilter={starFilter}
              regionFilter={selectedRegionCode}
              provinceStats={provinceStatsList}
              onSwitchToTileView={() => {
                setMapView('tile');
              }}
              className="flex-1"
            />
          )}
        </div>

        {/* Right Column: Province Spotlight Card */}
        <div className="flex flex-col lg:col-span-5">
          <ProvinceSpotlightCard
            selectedProvinceCode={selectedProvinceCode}
            starFilter={starFilter}
            provinceStat={activeStat}
            className="flex-1"
          />
        </div>
      </div>

      {/* 5. Nationwide Statistical Summary Banner (Real DB Data) */}
      <div className="border-border/80 via-card rounded-3xl border bg-gradient-to-r from-emerald-50/50 to-amber-50/30 p-6 shadow-md">
        <div className="divide-border/60 grid grid-cols-2 gap-6 divide-y text-center md:grid-cols-4 md:divide-x md:divide-y-0">
          {/* Stat 1 */}
          <div className="flex flex-col items-center justify-center p-2">
            <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-2xl">
              <Globe2 className="size-5" />
            </div>
            <div className="text-foreground text-2xl font-black">
              {mapStats?.totalProvinces ?? 0}
            </div>
            <div className="text-muted-foreground mt-0.5 text-xs font-semibold">Tỉnh/Thành phố</div>
          </div>

          {/* Stat 2 */}
          <div className="flex flex-col items-center justify-center p-2 pt-4 md:pt-2">
            <div className="mb-2 flex size-10 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#B45309]">
              <Package className="size-5" />
            </div>
            <div className="text-foreground text-2xl font-black">
              {mapStats?.totalProducts ? mapStats.totalProducts.toLocaleString('vi-VN') : '0'}
            </div>
            <div className="text-muted-foreground mt-0.5 text-xs font-semibold">Sản phẩm OCOP</div>
          </div>

          {/* Stat 3 */}
          <div className="flex flex-col items-center justify-center p-2 pt-4 md:pt-2">
            <div className="mb-2 flex size-10 items-center justify-center rounded-2xl bg-[#DCFCE7] text-[#15803D]">
              <Users className="size-5" />
            </div>
            <div className="text-foreground text-2xl font-black">
              {mapStats?.totalVendors ? mapStats.totalVendors.toLocaleString('vi-VN') : '0'}
            </div>
            <div className="text-muted-foreground mt-0.5 text-xs font-semibold">Cửa hàng</div>
          </div>

          {/* Stat 4 */}
          <div className="flex flex-col items-center justify-center p-2 pt-4 md:pt-2">
            <div className="mb-2 flex size-10 items-center justify-center rounded-2xl bg-[#EFF6FF] text-[#1D4ED8]">
              <ShieldCheck className="size-5" />
            </div>
            <div className="text-foreground text-2xl font-black">100%</div>
            <div className="text-muted-foreground mt-0.5 text-xs font-semibold">
              Minh bạch chỉ dẫn địa lý
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
