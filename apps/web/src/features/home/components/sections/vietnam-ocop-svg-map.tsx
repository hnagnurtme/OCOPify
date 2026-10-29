import { Compass, Globe2, Layers, MapPin, Minus, Plus, RotateCcw } from 'lucide-react';
import { useId, useState } from 'react';

import { PROVINCE_GEO_METADATA_MAP } from '@/features/home/data/province-geo-metadata';
import type { ProvinceMapStatItem } from '@/features/home/types';
import { cn } from '@/lib/utils';

export type MapViewMode = 'admin' | 'terrain';

export interface VietnamOcopSvgMapProps {
  selectedProvinceCode: string;
  onSelectProvince: (code: string) => void;
  starFilter?: number | null;
  regionFilter?: string | null;
  provinceStats?: ProvinceMapStatItem[];
  className?: string;
  onSwitchToTileView?: () => void;
}

export function VietnamOcopSvgMap({
  selectedProvinceCode,
  onSelectProvince,
  starFilter = null,
  regionFilter = null,
  provinceStats = [],
  className,
  onSwitchToTileView,
}: VietnamOcopSvgMapProps) {
  const gradientId = useId();
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [viewMode, setViewMode] = useState<MapViewMode>('admin');
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  // Map province stats for quick lookup
  const statsMap = new Map<string, ProvinceMapStatItem>();
  for (const s of provinceStats) {
    statsMap.set(s.provinceCode, s);
  }

  const handleZoomIn = () => {
    setZoom((z) => Math.min(z + 0.3, 2.5));
  };

  const handleZoomOut = () => {
    setZoom((z) => {
      const next = Math.max(z - 0.3, 1);
      if (next === 1) {
        setPan({ x: 0, y: 0 });
      }
      return next;
    });
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const selectedProvince = PROVINCE_GEO_METADATA_MAP[selectedProvinceCode];

  return (
    <div
      className={cn(
        'border-border/80 group relative flex h-full min-h-[580px] w-full select-none flex-col overflow-hidden rounded-3xl border bg-gradient-to-b from-[#062c1e] via-[#093a28] to-[#041d14] p-4 text-white shadow-xl transition-all lg:p-6',
        className,
      )}
    >
      {/* 1. Header Toolbar (Mode switcher & Map controls) */}
      <div className="z-20 flex flex-wrap items-center justify-between gap-3">
        {/* Mode Switcher */}
        <div className="flex items-center gap-1.5 rounded-full border border-emerald-600/30 bg-black/40 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={() => {
              setViewMode('admin');
            }}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all',
              viewMode === 'admin'
                ? 'bg-emerald-500 text-white shadow-md'
                : 'text-emerald-200/80 hover:text-white',
            )}
          >
            <Layers className="size-3.5" />
            <span>Hành chính & OCOP</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode('terrain');
            }}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all',
              viewMode === 'terrain'
                ? 'bg-amber-600 text-white shadow-md'
                : 'text-emerald-200/80 hover:text-white',
            )}
          >
            <Compass className="size-3.5" />
            <span>Thổ nhưỡng & Cao độ</span>
          </button>

          {onSwitchToTileView && (
            <button
              type="button"
              onClick={onSwitchToTileView}
              className="flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-emerald-200/80 transition-all hover:bg-emerald-600/30 hover:text-white"
              title="Chuyển sang bản đồ số Goong Maps"
            >
              <Globe2 className="size-3.5" />
              <span>Bản đồ số (Goong)</span>
            </button>
          )}
        </div>

        {/* Zoom & Reset Controls */}
        <div className="flex items-center gap-1 rounded-full border border-emerald-600/30 bg-black/40 p-1 backdrop-blur-md">
          <button
            type="button"
            onClick={handleZoomIn}
            className="flex size-7 items-center justify-center rounded-full text-emerald-200 transition-colors hover:bg-emerald-600/40 hover:text-white"
            title="Phóng to"
            aria-label="Phóng to bản đồ"
          >
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleZoomOut}
            className="flex size-7 items-center justify-center rounded-full text-emerald-200 transition-colors hover:bg-emerald-600/40 hover:text-white"
            title="Thu nhỏ"
            aria-label="Thu nhỏ bản đồ"
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex size-7 items-center justify-center rounded-full text-emerald-200 transition-colors hover:bg-emerald-600/40 hover:text-white"
            title="Đặt lại góc nhìn"
            aria-label="Đặt lại góc nhìn"
          >
            <RotateCcw className="size-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Interactive SVG Map Canvas */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden py-2">
        <svg
          viewBox="0 0 400 800"
          className="h-full max-h-[640px] w-full max-w-[400px] transition-transform duration-300 ease-out"
          style={{
            transform: `scale(${String(zoom)}) translate(${String(pan.x)}px, ${String(pan.y)}px)`,
            transformOrigin: 'center center',
          }}
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            {/* Gradients */}
            <linearGradient id={`${gradientId}-land-admin`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0d5e3c" />
              <stop offset="50%" stopColor="#094a2f" />
              <stop offset="100%" stopColor="#063823" />
            </linearGradient>

            <linearGradient id={`${gradientId}-land-terrain`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#78350f" />
              <stop offset="35%" stopColor="#92400e" />
              <stop offset="65%" stopColor="#065f46" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>

            {/* Subtle glow filter */}
            <filter id={`${gradientId}-glow`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Background Grid Pattern (Elevation lines) */}
          <g opacity="0.08" stroke="#34d399" strokeWidth="0.5" fill="none">
            <line x1="50" y1="100" x2="350" y2="100" />
            <line x1="50" y1="200" x2="350" y2="200" />
            <line x1="50" y1="300" x2="350" y2="300" />
            <line x1="50" y1="400" x2="350" y2="400" />
            <line x1="50" y1="500" x2="350" y2="500" />
            <line x1="50" y1="600" x2="350" y2="600" />
            <line x1="50" y1="700" x2="350" y2="700" />
            <line x1="100" y1="50" x2="100" y2="750" />
            <line x1="200" y1="50" x2="200" y2="750" />
            <line x1="300" y1="50" x2="300" y2="750" />
          </g>

          {/* Compass Rose */}
          <g transform="translate(340, 70)" opacity="0.6">
            <circle cx="0" cy="0" r="16" fill="#042016" stroke="#10b981" strokeWidth="0.8" />
            <path d="M 0 -13 L 4 -2 L 0 0 L -4 -2 Z" fill="#ef4444" />
            <path d="M 0 13 L 4 2 L 0 0 L -4 2 Z" fill="#10b981" />
            <text x="0" y="-17" textAnchor="middle" fill="#ef4444" fontSize="9" fontWeight="bold">
              B
            </text>
          </g>

          {/* Vietnam Mainland S-Shape Path */}
          <path
            d="
              M 115 80
              C 140 60, 205 60, 230 75
              C 255 90, 260 120, 245 145
              C 235 160, 225 170, 210 180
              C 195 190, 180 205, 175 225
              C 165 250, 155 275, 170 310
              C 185 340, 205 365, 220 390
              C 235 415, 265 440, 275 470
              C 285 500, 290 530, 280 560
              C 270 590, 245 615, 220 635
              C 200 650, 185 675, 165 710
              C 150 735, 130 745, 125 735
              C 120 720, 135 690, 140 660
              C 145 635, 150 610, 160 590
              C 175 560, 185 520, 190 480
              C 195 440, 180 400, 170 360
              C 160 320, 140 280, 135 240
              C 130 200, 115 160, 110 120
              Z
            "
            fill={
              viewMode === 'admin'
                ? `url(#${gradientId}-land-admin)`
                : `url(#${gradientId}-land-terrain)`
            }
            stroke="#34d399"
            strokeWidth="1.5"
            strokeLinejoin="round"
            className="drop-shadow-lg filter transition-all duration-500"
          />

          {/* Inland Region Contour Dividers */}
          <g fill="none" stroke="#34d399" strokeWidth="0.75" strokeDasharray="3 3" opacity="0.35">
            {/* North highland boundary */}
            <path d="M 125 150 Q 180 160 230 150" />
            {/* Red River Delta boundary */}
            <path d="M 175 225 Q 190 200 215 180" />
            {/* North Central Coast divider */}
            <path d="M 170 310 Q 200 325 210 350" />
            {/* Central Highlands boundary */}
            <path d="M 190 480 Q 240 470 275 470" />
            {/* Southeast / Mekong divider */}
            <path d="M 160 590 Q 200 610 240 610" />
          </g>

          {/* Island: Phú Quốc (Kiên Giang) */}
          <g>
            <ellipse
              cx="108"
              cy="680"
              rx="9"
              ry="16"
              transform="rotate(-25 108 680)"
              fill="#065f46"
              stroke="#34d399"
              strokeWidth="1.2"
            />
            <text x="108" y="705" textAnchor="middle" fill="#6ee7b7" fontSize="7" fontWeight="600">
              Đ. Phú Quốc
            </text>
          </g>

          {/* Island: Côn Đảo (Bà Rịa - Vũng Tàu) */}
          <g>
            <ellipse
              cx="215"
              cy="735"
              rx="5"
              ry="3.5"
              fill="#065f46"
              stroke="#34d399"
              strokeWidth="1"
            />
            <text x="215" y="748" textAnchor="middle" fill="#6ee7b7" fontSize="7" fontWeight="600">
              Côn Đảo
            </text>
          </g>

          {/* Island: Cù Lao Chàm (Đà Nẵng / Quảng Nam) */}
          <circle cx="265" cy="425" r="2.5" fill="#065f46" stroke="#34d399" strokeWidth="0.8" />

          {/* Island: Lý Sơn (Quảng Ngãi) */}
          <circle cx="282" cy="455" r="2.5" fill="#065f46" stroke="#34d399" strokeWidth="0.8" />

          {/* Island: Bạch Long Vĩ (Hải Phòng) */}
          <circle cx="265" cy="180" r="2.5" fill="#065f46" stroke="#34d399" strokeWidth="0.8" />
          <text x="265" y="192" textAnchor="middle" fill="#6ee7b7" fontSize="6.5">
            Bạch Long Vĩ
          </text>

          {/* Sovereign Archipelago: Quần đảo Hoàng Sa (TP. Đà Nẵng) */}
          <g id="hoang-sa-archipelago">
            <rect
              x="275"
              y="320"
              width="70"
              height="60"
              rx="8"
              fill="#042318"
              fillOpacity="0.75"
              stroke="#fbbf24"
              strokeWidth="0.9"
              strokeDasharray="3 2"
            />
            {/* Cluster of coral islands */}
            <circle cx="295" cy="340" r="3" fill="#fbbf24" />
            <circle cx="315" cy="335" r="2.5" fill="#fbbf24" />
            <circle cx="330" cy="348" r="3" fill="#fbbf24" />
            <circle cx="310" cy="355" r="2" fill="#fbbf24" />
            <circle cx="322" cy="365" r="2.5" fill="#fbbf24" />
            <text
              x="310"
              y="375"
              textAnchor="middle"
              fill="#fef08a"
              fontSize="7.5"
              fontWeight="bold"
            >
              Q.Đ HOÀNG SA
            </text>
            <text x="310" y="384" textAnchor="middle" fill="#93c5fd" fontSize="6">
              (TP. Đà Nẵng)
            </text>
          </g>

          {/* Sovereign Archipelago: Quần đảo Trường Sa (T. Khánh Hòa) */}
          <g id="truong-sa-archipelago">
            <rect
              x="285"
              y="535"
              width="80"
              height="75"
              rx="8"
              fill="#042318"
              fillOpacity="0.75"
              stroke="#fbbf24"
              strokeWidth="0.9"
              strokeDasharray="3 2"
            />
            {/* Cluster of coral islands */}
            <circle cx="305" cy="555" r="2.5" fill="#fbbf24" />
            <circle cx="325" cy="550" r="3" fill="#fbbf24" />
            <circle cx="345" cy="565" r="2.5" fill="#fbbf24" />
            <circle cx="315" cy="575" r="3" fill="#fbbf24" />
            <circle cx="335" cy="585" r="2" fill="#fbbf24" />
            <circle cx="350" cy="590" r="2.5" fill="#fbbf24" />
            <text
              x="325"
              y="602"
              textAnchor="middle"
              fill="#fef08a"
              fontSize="7.5"
              fontWeight="bold"
            >
              Q.Đ TRƯỜNG SA
            </text>
            <text x="325" y="611" textAnchor="middle" fill="#93c5fd" fontSize="6">
              (T. Khánh Hòa)
            </text>
          </g>

          {/* Maritime Label: BIỂN ĐÔNG */}
          <text
            x="270"
            y="435"
            textAnchor="middle"
            fill="#34d399"
            fillOpacity="0.45"
            fontSize="12"
            fontWeight="bold"
            letterSpacing="6"
            transform="rotate(25 270 435)"
          >
            BIỂN ĐÔNG
          </text>

          {/* 3. Interactive Province Pins / Markers */}
          {Object.entries(PROVINCE_GEO_METADATA_MAP).map(([code, meta]) => {
            const isSelected = code === selectedProvinceCode;
            const isHovered = code === hoveredCode;
            const stat = statsMap.get(code);

            // Real data from API / DB (zero fake fallbacks)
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

            const isDimmed = !matchesStar || !matchesRegion;

            // Pin styling based on tier matching Figma: Red for 5★, Blue for 4★, Amber for 3★
            let pinColor = '#64748B';
            let pinBorder = '#E2E8F0';

            if (starFilter === 5) {
              pinColor = '#DC2626';
              pinBorder = '#FEE2E2';
            } else if (starFilter === 4) {
              pinColor = '#2563EB';
              pinBorder = '#DBEAFE';
            } else if (starFilter === 3) {
              pinColor = '#D97706';
              pinBorder = '#FEF3C7';
            } else if (fiveStars > 0) {
              pinColor = '#DC2626';
              pinBorder = '#FEE2E2';
            } else if (fourStars > 0) {
              pinColor = '#2563EB';
              pinBorder = '#DBEAFE';
            } else if (threeStars > 0) {
              pinColor = '#D97706';
              pinBorder = '#FEF3C7';
            }

            return (
              <g
                key={code}
                transform={`translate(${String(meta.mapCoords.x)}, ${String(meta.mapCoords.y)})`}
                onClick={() => {
                  onSelectProvince(code);
                }}
                onMouseEnter={() => {
                  setHoveredCode(code);
                }}
                onMouseLeave={() => {
                  setHoveredCode(null);
                }}
                className={cn(
                  'cursor-pointer transition-all duration-300',
                  isDimmed && 'pointer-events-none opacity-25',
                  !isDimmed && 'hover:opacity-100',
                )}
                role="button"
                tabIndex={0}
                aria-label={`${meta.provinceName} - ${String(productCount)} sản phẩm OCOP`}
              >
                {/* Active Pulse Wave Ring */}
                {isSelected && (
                  <>
                    <circle
                      cx="0"
                      cy="0"
                      r="16"
                      fill="none"
                      stroke="#ef4444"
                      strokeWidth="2"
                      className="animate-ping"
                      opacity="0.8"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r="11"
                      fill="#ef4444"
                      fillOpacity="0.2"
                      stroke="#f87171"
                      strokeWidth="1.5"
                    />
                  </>
                )}

                {/* Marker Body */}
                <circle
                  cx="0"
                  cy="0"
                  r={isSelected ? 6.5 : isHovered ? 5.5 : 4}
                  fill={pinColor}
                  stroke={isSelected ? '#ffffff' : pinBorder}
                  strokeWidth={isSelected ? 2 : 1}
                  className="drop-shadow-md transition-all duration-200"
                />

                {/* Center Star or Point */}
                {isSelected && <circle cx="0" cy="0" r="2" fill="#ffffff" />}

                {/* Province Name Tag when Selected or Hovered */}
                {(isSelected || isHovered) && (
                  <g
                    transform={`translate(0, ${String(meta.mapCoords.y > 700 ? -14 : 16)})`}
                    className="pointer-events-none"
                  >
                    <rect
                      x="-42"
                      y="-10"
                      width="84"
                      height="18"
                      rx="9"
                      fill={isSelected ? '#ef4444' : '#042f1f'}
                      stroke={isSelected ? '#ffffff' : '#34d399'}
                      strokeWidth="1"
                      className="drop-shadow-lg"
                    />
                    <text
                      x="0"
                      y="2"
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="8.5"
                      fontWeight="bold"
                    >
                      {meta.provinceName.replace(/^(Thành phố|Tỉnh)\s+/i, '')}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {/* Selected Province Floating Badge in Canvas (Top Left) */}
        {selectedProvince && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-black/60 px-3 py-2 backdrop-blur-md">
            <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
              <MapPin className="size-4" />
            </div>
            <div>
              <div className="text-xs font-bold text-white">{selectedProvince.provinceName}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
