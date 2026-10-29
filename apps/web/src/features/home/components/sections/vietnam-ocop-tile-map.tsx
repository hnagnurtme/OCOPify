import 'maplibre-gl/dist/maplibre-gl.css';

import { MapPin, Minus, Plus, RotateCcw } from 'lucide-react';
import {
  Map as MapLibreMap,
  Marker,
  Popup,
  setWorkerUrl,
  type StyleSpecification,
} from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useMemo, useRef, useState } from 'react';

import { env } from '@/config/env';
import {
  PROVINCE_GEO_METADATA_MAP,
  SOVEREIGN_ISLANDS,
} from '@/features/home/data/province-geo-metadata';
import type { ProvinceMapStatItem } from '@/features/home/types';
import { cn } from '@/lib/utils';

// Configure Web Worker URL for MapLibre GL in Vite
setWorkerUrl(workerUrl);

export interface VietnamOcopTileMapProps {
  selectedProvinceCode: string;
  onSelectProvince: (code: string) => void;
  starFilter?: number | null;
  regionFilter?: string | null;
  provinceStats?: ProvinceMapStatItem[];
  className?: string;
  onSwitchToSvgView?: () => void;
}

const DEFAULT_CENTER: [number, number] = [107.5, 16.0];
const DEFAULT_ZOOM = 5.2;

const OSM_FALLBACK_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    'osm-raster-tiles': {
      type: 'raster',
      tiles: [
        'https://a.tile.openstreetmap.org/{z}/{x}/{y}.png',
        'https://b.tile.openstreetmap.org/{z}/{x}/{y}.png',
        'https://c.tile.openstreetmap.org/{z}/{x}/{y}.png',
      ],
      tileSize: 256,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    },
  },
  layers: [
    {
      id: 'osm-raster-layer',
      type: 'raster',
      source: 'osm-raster-tiles',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl') ?? canvas.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

export function VietnamOcopTileMap({
  selectedProvinceCode,
  onSelectProvince,
  starFilter = null,
  regionFilter = null,
  provinceStats = [],
  className,
  onSwitchToSvgView,
}: VietnamOcopTileMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [isWebGlSupported, setIsWebGlSupported] = useState(true);

  const goongKey = env.VITE_GOONG_MAPTILES_KEY?.trim() ?? '';
  const isUsingGoong = Boolean(goongKey);

  // Map province stats for quick lookup
  const statsMap = useMemo(() => {
    const map = new Map<string, ProvinceMapStatItem>();
    for (const s of provinceStats) {
      map.set(s.provinceCode, s);
    }
    return map;
  }, [provinceStats]);

  // 1. Initialize MapLibre GL Map
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!isWebGLAvailable()) {
      setIsWebGlSupported(false);
      return;
    }

    const initialStyle: string | StyleSpecification = isUsingGoong
      ? `https://tiles.goong.io/assets/goong_map_web.json?api_key=${goongKey}`
      : OSM_FALLBACK_STYLE;

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style: initialStyle,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 4.5,
      maxZoom: 14,
    });

    mapInstanceRef.current = map;

    // Gracefully handle Goong style loading error by falling back to OSM raster style
    map.once('error', (event) => {
      const errMessage = event.error.message;
      if (
        isUsingGoong &&
        (errMessage.includes('tiles.goong.io') || errMessage.includes('Failed to fetch'))
      ) {
        map.setStyle(OSM_FALLBACK_STYLE);
      }
    });

    map.on('load', () => {
      map.resize();
      setIsMapLoaded(true);
    });

    // ResizeObserver ensures canvas always fills parent regardless of layout or font loading delays
    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(mapContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [goongKey, isUsingGoong]);

  // 2. Render Markers for Provinces & Sovereign Archipelagoes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !isMapLoaded) return;

    // Clear old markers
    for (const m of markersRef.current) {
      m.remove();
    }
    markersRef.current = [];

    // Add Sovereign Archipelago Markers (Hoàng Sa & Trường Sa)
    for (const island of SOVEREIGN_ISLANDS) {
      const el = document.createElement('div');
      el.className =
        'cursor-pointer flex items-center justify-center select-none transition-transform duration-200 hover:scale-125 active:scale-95';
      el.title = `${island.name} - Bấm để xem thông tin`;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `${island.name} - Bấm để xem thông tin`);
      el.innerHTML = `
        <div class="relative flex items-center justify-center">
          <span class="absolute size-8 rounded-full bg-amber-500/30 animate-pulse"></span>
          <div class="flex size-7 items-center justify-center rounded-full bg-amber-500 text-white shadow-lg border-2 border-white text-[11px] font-black">
            ★
          </div>
        </div>
      `;

      const popup = new Popup({
        offset: 16,
        closeButton: true,
        closeOnClick: true,
        maxWidth: '300px',
      }).setHTML(`
        <div class="p-2.5 text-xs min-w-[200px] max-w-[260px]">
          <div class="flex items-center gap-1.5 font-bold text-amber-800 text-sm">
            <span class="text-amber-500">★</span>
            <span>${island.name}</span>
          </div>
          <div class="text-[11px] font-semibold text-slate-600 mt-1">${island.sovereigntySubtitle}</div>
          <div class="text-[11px] text-emerald-800 font-medium mt-2 leading-relaxed bg-emerald-50/80 rounded-lg p-2 border border-emerald-100">${island.description}</div>
        </div>
      `);

      const marker = new Marker({ element: el, anchor: 'center' })
        .setLngLat([island.gpsCoords.lng, island.gpsCoords.lat])
        .setPopup(popup)
        .addTo(map);

      markersRef.current.push(marker);
    }

    // Add Province Markers
    for (const [code, meta] of Object.entries(PROVINCE_GEO_METADATA_MAP)) {
      const stat = statsMap.get(code);
      const isSelected = code === selectedProvinceCode;

      // Real Data from API / DB (Zero fake fallbacks)
      const productCount = stat?.productCount ?? 0;
      const fiveStars = stat?.fiveStarCount ?? 0;
      const fourStars = stat?.fourStarCount ?? 0;
      const threeStars = stat?.threeStarCount ?? 0;

      let matchesStar = true;
      if (starFilter === 5) matchesStar = fiveStars > 0;
      if (starFilter === 4) matchesStar = fourStars > 0;
      if (starFilter === 3) matchesStar = threeStars > 0;

      let matchesRegion = true;
      if (regionFilter) matchesRegion = meta.regionCode === regionFilter;

      if (!matchesStar || !matchesRegion) {
        continue;
      }

      // High contrast pin colors matching Figma specifications
      let pinColor = '#64748B'; // Muted Slate if 0 products
      let pinLabel = '•';
      let matchingCount = productCount;

      if (starFilter === 5) {
        pinColor = '#DC2626'; // Vibrant Red for 5★
        pinLabel = '5★';
        matchingCount = fiveStars;
      } else if (starFilter === 4) {
        pinColor = '#2563EB'; // Royal Blue for 4★
        pinLabel = '4★';
        matchingCount = fourStars;
      } else if (starFilter === 3) {
        pinColor = '#D97706'; // Amber for 3★
        pinLabel = '3★';
        matchingCount = threeStars;
      } else if (fiveStars > 0) {
        pinColor = '#DC2626'; // Vibrant Red for 5★
        pinLabel = '5★';
      } else if (fourStars > 0) {
        pinColor = '#2563EB'; // Royal Blue for 4★
        pinLabel = '4★';
      } else if (threeStars > 0) {
        pinColor = '#D97706'; // Amber for 3★
        pinLabel = '3★';
      } else if (productCount > 0) {
        pinColor = '#059669'; // Emerald
        pinLabel = '★';
      }

      const shortName = meta.provinceName.replace(/^(Thành phố|Tỉnh)\s+/i, '');

      const el = document.createElement('div');
      el.className = 'group cursor-pointer flex flex-col items-center select-none';
      el.innerHTML = `
        <div class="relative flex items-center justify-center">
          ${
            isSelected
              ? `<span class="absolute size-10 rounded-full animate-ping" style="background-color: rgba(220, 38, 38, 0.45);"></span>`
              : ''
          }
          <div class="flex ${isSelected ? 'size-8' : 'size-6'} items-center justify-center rounded-full text-white border-2 border-white text-[10px] font-black transition-transform duration-200 group-hover:scale-125" style="background-color: ${pinColor}; ${
            isSelected
              ? 'box-shadow: 0 0 0 3px #DC2626, 0 4px 12px rgba(0,0,0,0.5);'
              : 'box-shadow: 0 2px 8px rgba(0,0,0,0.35);'
          }">
            ${pinLabel}
          </div>
        </div>
        <div class="mt-1 px-2.5 py-0.5 rounded-full text-[10px] whitespace-nowrap transition-all select-none" style="${
          isSelected
            ? 'background-color: #DC2626; color: #FFFFFF; font-weight: 800; border: 2px solid #FFFFFF; box-shadow: 0 4px 12px rgba(220,38,38,0.55);'
            : 'background-color: #0F172A; color: #FFFFFF; font-weight: 600; border: 1px solid rgba(255,255,255,0.65); box-shadow: 0 2px 6px rgba(0,0,0,0.35);'
        }">
          ${shortName} ${matchingCount > 0 ? `(${String(matchingCount)})` : ''}
        </div>
      `;

      el.addEventListener('click', () => {
        onSelectProvince(code);
      });

      const popup = new Popup({ offset: 25, closeButton: false }).setHTML(`
        <div class="p-2.5 text-xs text-slate-800">
          <div class="font-bold text-sm text-slate-900">${meta.provinceName}</div>
          <div class="text-[11px] text-slate-500 mt-0.5">${meta.biomeLabel}</div>
          <div class="mt-2 flex items-center gap-2 text-[11px] font-semibold">
            ${
              starFilter
                ? `<span class="font-bold" style="color: ${pinColor};">${String(matchingCount)} sản phẩm OCOP ${String(starFilter)}★</span>`
                : `<span class="text-[#006A43] font-bold">${String(productCount)} sản phẩm OCOP</span>`
            }
            ${!starFilter && fiveStars > 0 ? `<span class="text-[#DC2626] font-bold">• ${String(fiveStars)} (5★)</span>` : ''}
            ${!starFilter && fourStars > 0 ? `<span class="text-[#2563EB] font-bold">• ${String(fourStars)} (4★)</span>` : ''}
            ${!starFilter && threeStars > 0 ? `<span class="text-[#D97706] font-bold">• ${String(threeStars)} (3★)</span>` : ''}
          </div>
        </div>
      `);

      const marker = new Marker({ element: el, anchor: 'bottom' })
        .setLngLat([meta.gpsCoords.lng, meta.gpsCoords.lat])
        .setPopup(popup)
        .addTo(map);

      markersRef.current.push(marker);
    }
  }, [isMapLoaded, selectedProvinceCode, starFilter, regionFilter, onSelectProvince, statsMap]);

  // 3. Smooth flyTo when selected province changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !isMapLoaded) return;

    const selectedMeta = PROVINCE_GEO_METADATA_MAP[selectedProvinceCode];
    if (selectedMeta) {
      map.flyTo({
        center: [selectedMeta.gpsCoords.lng, selectedMeta.gpsCoords.lat],
        zoom: Math.max(map.getZoom(), 7.2),
        speed: 1.2,
        curve: 1.2,
      });
    }
  }, [selectedProvinceCode, isMapLoaded]);

  const handleZoomIn = () => {
    mapInstanceRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapInstanceRef.current?.zoomOut();
  };

  const handleReset = () => {
    mapInstanceRef.current?.flyTo({
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      bearing: 0,
      pitch: 0,
      speed: 1.2,
    });
  };

  const selectedProvince = PROVINCE_GEO_METADATA_MAP[selectedProvinceCode];

  // Fallback if WebGL is unavailable (e.g., in unit test environment)
  if (!isWebGlSupported) {
    return (
      <div
        className={cn(
          'relative flex h-full min-h-[580px] w-full flex-col items-center justify-center rounded-3xl border border-emerald-900/10 bg-[#062c1e] p-6 text-white shadow-2xl',
          className,
        )}
      >
        <div className="max-w-md space-y-3 text-center">
          <MapPin className="text-primary mx-auto size-12 animate-bounce" />
          <h4 className="text-lg font-bold">Bản Đồ Nông Sản OCOP Việt Nam</h4>
          <p className="text-xs text-emerald-200/80">
            Môi trường hiện tại không hỗ trợ WebGL. Bạn có thể chuyển sang chế độ bản đồ vector SVG
            tiêu chuẩn.
          </p>
          {onSwitchToSvgView && (
            <button
              type="button"
              onClick={onSwitchToSvgView}
              className="bg-primary hover:bg-primary-hover rounded-xl px-4 py-2 text-xs font-bold text-white shadow-md transition-all"
            >
              Chuyển sang bản đồ SVG
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'border-border/80 group relative flex h-full min-h-[580px] w-full select-none flex-col overflow-hidden rounded-3xl border bg-slate-50 shadow-xl transition-all',
        className,
      )}
    >
      {/* 1. Header Toolbar: Zoom & Reset Controls */}
      <div className="pointer-events-none absolute right-4 top-4 z-20 flex items-center">
        {/* Zoom & Reset Controls */}
        <div className="border-border pointer-events-auto flex items-center gap-1 rounded-full border bg-white/95 p-1 shadow-sm backdrop-blur-md">
          <button
            type="button"
            onClick={handleZoomIn}
            className="flex size-7 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-200"
            title="Phóng to"
            aria-label="Phóng to bản đồ"
          >
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="flex size-7 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-200"
            title="Thu nhỏ"
            aria-label="Thu nhỏ bản đồ"
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex size-7 items-center justify-center rounded-full text-slate-700 transition-colors hover:bg-slate-200"
            title="Toàn cảnh Việt Nam"
            aria-label="Đặt lại góc nhìn toàn cảnh"
          >
            <RotateCcw className="size-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Map Container Div */}
      <div ref={mapContainerRef} className="relative size-full min-h-[580px] flex-1" />

      {/* 3. Floating Selected Province Tag on bottom-left */}
      {selectedProvince && (
        <div className="border-border pointer-events-none absolute bottom-4 left-4 z-10 flex items-center gap-2.5 rounded-2xl border bg-white/95 px-3.5 py-2 shadow-md backdrop-blur-md">
          <div className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-xl">
            <MapPin className="size-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900">{selectedProvince.provinceName}</div>
          </div>
        </div>
      )}
    </div>
  );
}
