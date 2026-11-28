import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { AiCopilotFloating } from '@/features/ai-assistant';
import { BottomNavigation, type TabKey } from '@/features/home';
import {
  DEFAULT_PROVINCE_CODE,
  getProvinceGeoMetadata,
  PROVINCE_GEO_METADATA_MAP,
  SOVEREIGN_ISLANDS,
} from '@/features/map/province-geo-metadata';
import {
  getProducts,
  getProvinceMapStats,
  getRegions,
  type ProvinceFeaturedProduct,
  type ProvinceMapStatItem,
  type PublicRegion,
} from '@/services/catalog';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

const configuredMaptilesKey = process.env.EXPO_PUBLIC_GOONG_MAPTILES_KEY?.trim();
const GOONG_MAPTILES_KEY =
  configuredMaptilesKey !== undefined && configuredMaptilesKey !== ''
    ? configuredMaptilesKey
    : 'zvTACBqZszaWlt3jLT1rWmjotgKgfsLvGlaEl4qG';

function formatVnd(amountMinor: number): string {
  return `${amountMinor.toLocaleString('vi-VN')}đ`;
}

const FALLBACK_REGIONS: { code: string; name: string }[] = [
  { code: 'DBSH', name: 'Đồng bằng sông Hồng' },
  { code: 'TDMNPB', name: 'Trung du & Miền núi phía Bắc' },
  { code: 'BTB_DHMT', name: 'Bắc Trung Bộ & Duyên hải miền Trung' },
  { code: 'TAY_NGUYEN', name: 'Tây Nguyên' },
  { code: 'DONG_NAM_BO', name: 'Đông Nam Bộ' },
  { code: 'DBSCL', name: 'Đồng bằng sông Cửu Long' },
];

interface GoongMapProvinceNode {
  provinceCode: string;
  provinceName: string;
  shortName: string;
  regionCode: string;
  biomeLabel: string;
  lng: number;
  lat: number;
  totalProducts: number;
  fiveStarProducts: number;
  fourStarProducts: number;
  threeStarProducts: number;
  totalVendors: number;
}

function buildGoongMapHtml(goongKey: string): string {
  const islandsJson = JSON.stringify(SOVEREIGN_ISLANDS);

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link href="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css" rel="stylesheet" />
  <script src="https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
    html, body, #map { width: 100%; height: 100%; overflow: hidden; background: #e2e8f0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    @keyframes pulseRing {
      0% { transform: scale(0.95); opacity: 0.75; }
      70% { transform: scale(1.65); opacity: 0; }
      100% { transform: scale(1.65); opacity: 0; }
    }
    .marker-wrap {
      display: flex;
      flex-direction: column;
      align-items: center;
      cursor: pointer;
      user-select: none;
    }
    .pin-box {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .pulse-ring {
      position: absolute;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      animation: pulseRing 1.8s infinite;
      pointer-events: none;
    }
    .pin-dot {
      border-radius: 50%;
      border: 2.5px solid #ffffff;
      box-shadow: 0 3px 10px rgba(15, 23, 42, 0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.2s ease;
    }
    .pin-inner {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #ffffff;
    }
    .pin-label {
      margin-top: 3px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.22);
      border: 1px solid rgba(255,255,255,0.85);
    }
    .island-star {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: #dc2626;
      border: 2px solid #fde047;
      color: #fde047;
      font-size: 12px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 3px 10px rgba(220, 38, 38, 0.45);
    }
    .island-label {
      margin-top: 3px;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 800;
      background: rgba(153, 27, 27, 0.92);
      color: #fef08a;
      border: 1px solid rgba(253, 224, 71, 0.7);
      white-space: nowrap;
    }
    .maplibregl-popup-content {
      border-radius: 14px !important;
      padding: 10px 12px !important;
      box-shadow: 0 8px 24px rgba(15, 23, 42, 0.22) !important;
      border: 1px solid #e2e8f0;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const GOONG_KEY = ${JSON.stringify(goongKey)};
    const SOVEREIGN_ISLANDS = ${islandsJson};
    const DEFAULT_CENTER = [107.5, 16.0];
    const DEFAULT_ZOOM = 5.15;

    const OSM_FALLBACK_STYLE = {
      version: 8,
      sources: {
        osm: {
          type: 'raster',
          tiles: ['https://a.tile.openstreetmap.org/{z}/{x}/{y}.png'],
          tileSize: 256,
          attribution: '© OpenStreetMap contributors'
        }
      },
      layers: [
        {
          id: 'osm-tiles',
          type: 'raster',
          source: 'osm',
          minzoom: 0,
          maxzoom: 19
        }
      ]
    };

    const goongStyleUrl = GOONG_KEY
      ? 'https://tiles.goong.io/assets/goong_map_web.json?api_key=' + encodeURIComponent(GOONG_KEY)
      : OSM_FALLBACK_STYLE;

    let fallbackLoaded = !GOONG_KEY;
    const map = new maplibregl.Map({
      container: 'map',
      style: goongStyleUrl,
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      minZoom: 4.3,
      maxZoom: 14,
      attributionControl: false
    });

    map.on('error', function(e) {
      if (!fallbackLoaded && e && e.error) {
        fallbackLoaded = true;
        map.setStyle(OSM_FALLBACK_STYLE);
      }
    });

    // Render Sovereign Islands (Hoàng Sa & Trường Sa)
    SOVEREIGN_ISLANDS.forEach(function(island) {
      const el = document.createElement('div');
      el.className = 'marker-wrap';
      el.innerHTML =
        '<div class="pin-box">' +
          '<div class="pulse-ring" style="background: rgba(234, 179, 8, 0.45);"></div>' +
          '<div class="island-star">★</div>' +
        '</div>' +
        '<div class="island-label">' + island.name + ' (Việt Nam)</div>';

      const popupHtml =
        '<div style="min-width:190px;">' +
          '<div style="font-size:10px;font-weight:800;color:#dc2626;text-transform:uppercase;">Chủ quyền Lãnh thổ Việt Nam</div>' +
          '<div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:2px;">' + island.name + '</div>' +
          '<div style="font-size:11px;font-weight:600;color:#059669;margin-top:2px;">' + island.adminUnit + '</div>' +
          '<div style="font-size:11px;color:#475569;margin-top:5px;line-height:1.35;">' + island.description + '</div>' +
        '</div>';

      const popup = new maplibregl.Popup({ offset: 16, closeButton: false }).setHTML(popupHtml);

      new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([island.gpsCoords.lng, island.gpsCoords.lat])
        .setPopup(popup)
        .addTo(map);
    });

    let provinceMarkers = [];
    let currentSelectedCode = 'SL';

    function postToRN(payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    }

    window.__updateOcopMapState = function(state) {
      if (!state || !Array.isArray(state.provinces)) return;
      const prevSelected = currentSelectedCode;
      currentSelectedCode = state.selectedProvinceCode || 'SL';
      const starFilter = state.starFilter;
      const selectedRegionCode = state.selectedRegionCode;

      provinceMarkers.forEach(function(m) { m.remove(); });
      provinceMarkers = [];

      state.provinces.forEach(function(prov) {
        const isSelected = prov.provinceCode === currentSelectedCode;
        const matchingCount =
          starFilter === 5 ? prov.fiveStarProducts :
          starFilter === 4 ? prov.fourStarProducts :
          starFilter === 3 ? prov.threeStarProducts :
          prov.totalProducts;

        const matchesStar = starFilter === null || matchingCount > 0;
        const matchesRegion = !selectedRegionCode || prov.regionCode === selectedRegionCode;
        const isDimmed = !matchesStar || !matchesRegion;

        let pinColor = '#64748B';
        if (starFilter === 5 && prov.fiveStarProducts > 0) pinColor = '#DC2626';
        else if (starFilter === 4 && prov.fourStarProducts > 0) pinColor = '#2563EB';
        else if (starFilter === 3 && prov.threeStarProducts > 0) pinColor = '#D97706';
        else if (prov.fiveStarProducts > 0) pinColor = '#DC2626';
        else if (prov.fourStarProducts > 0) pinColor = '#2563EB';
        else if (prov.threeStarProducts > 0) pinColor = '#D97706';
        else if (prov.totalProducts > 0) pinColor = '#059669';

        const size = isSelected ? 24 : 16;
        const labelBg = isSelected ? '#0f172a' : 'rgba(255,255,255,0.95)';
        const labelColor = isSelected ? '#ffffff' : '#0f172a';
        const showLabel = isSelected || (!isDimmed && matchingCount > 0);

        const el = document.createElement('div');
        el.className = 'marker-wrap';
        el.style.opacity = isDimmed && !isSelected ? '0.28' : '1';
        el.style.zIndex = isSelected ? '40' : (matchingCount > 0 ? '20' : '10');

        el.innerHTML =
          '<div class="pin-box">' +
            (isSelected ? '<div class="pulse-ring" style="background: rgba(220, 38, 38, 0.45);"></div>' : '') +
            '<div class="pin-dot" style="width:' + size + 'px;height:' + size + 'px;background:' + pinColor + ';">' +
              (isSelected ? '<div class="pin-inner"></div>' : '') +
            '</div>' +
          '</div>' +
          (showLabel
            ? '<div class="pin-label" style="background:' + labelBg + ';color:' + labelColor + ';">' +
                prov.shortName + (matchingCount > 0 ? ' (' + matchingCount + ')' : '') +
              '</div>'
            : '');

        const popupHtml =
          '<div style="min-width:175px;">' +
            '<div style="font-size:10px;font-weight:800;color:#059669;text-transform:uppercase;">' + prov.biomeLabel + '</div>' +
            '<div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:2px;">' + prov.provinceName + '</div>' +
            '<div style="display:flex;gap:6px;margin-top:6px;font-size:11px;font-weight:700;">' +
              '<span style="background:#ecfdf5;color:#047857;padding:2px 6px;border-radius:6px;">' + prov.totalProducts + ' SP OCOP</span>' +
              (prov.fiveStarProducts > 0
                ? '<span style="background:#fef3c7;color:#b45309;padding:2px 6px;border-radius:6px;">' + prov.fiveStarProducts + ' SP 5★</span>'
                : '') +
            '</div>' +
          '</div>';

        const popup = new maplibregl.Popup({ offset: 16, closeButton: false }).setHTML(popupHtml);

        const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
          .setLngLat([prov.lng, prov.lat])
          .setPopup(popup)
          .addTo(map);

        el.addEventListener('click', function(ev) {
          ev.stopPropagation();
          postToRN({ type: 'SELECT_PROVINCE', provinceCode: prov.provinceCode });
          map.flyTo({
            center: [prov.lng, prov.lat],
            zoom: Math.max(map.getZoom(), 7.2),
            speed: 1.2,
            curve: 1.2,
            essential: true
          });
        });

        provinceMarkers.push(marker);

        if (isSelected && (state.flyToSelected || prevSelected !== currentSelectedCode)) {
          map.flyTo({
            center: [prov.lng, prov.lat],
            zoom: Math.max(map.getZoom(), 6.8),
            speed: 1.2,
            curve: 1.2,
            essential: true
          });
        }
      });
    };

    window.__zoomInMap = function() {
      map.zoomIn({ duration: 280 });
    };
    window.__zoomOutMap = function() {
      map.zoomOut({ duration: 280 });
    };
    window.__resetVietnamMap = function() {
      map.flyTo({ center: DEFAULT_CENTER, zoom: DEFAULT_ZOOM, speed: 1.2, essential: true });
    };

    map.on('load', function() {
      postToRN({ type: 'MAP_READY' });
    });
  </script>
</body>
</html>`;
}

export function OcopMapScreen() {
  const router = useRouter();
  const { province: initialProvinceParam } = useLocalSearchParams<{ province?: string }>();
  const webViewRef = useRef<WebView<Record<string, unknown>> | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const [provinceStats, setProvinceStats] = useState<ProvinceMapStatItem[]>([]);
  const [regions, setRegions] = useState<{ code: string; name: string }[]>(FALLBACK_REGIONS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selectedRegionCode, setSelectedRegionCode] = useState<string | null>(null);
  const [starFilter, setStarFilter] = useState<3 | 4 | 5 | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProvinceCode, setSelectedProvinceCode] = useState<string>(() => {
    if (initialProvinceParam && PROVINCE_GEO_METADATA_MAP[initialProvinceParam.toUpperCase()]) {
      return initialProvinceParam.toUpperCase();
    }
    return DEFAULT_PROVINCE_CODE;
  });
  const [fetchedProductsByProvince, setFetchedProductsByProvince] = useState<
    Record<string, ProvinceFeaturedProduct[]>
  >({});
  const [revision, setRevision] = useState(0);

  const retryLoadMapStats = useCallback(() => {
    setLoading(true);
    setError(undefined);
    setRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([getProvinceMapStats(), getRegions().catch(() => [] as PublicRegion[])])
      .then(([stats, apiRegions]) => {
        if (!active) return;
        setProvinceStats(stats);
        if (apiRegions.length > 0) {
          setRegions(apiRegions.map((r) => ({ code: r.code, name: r.name })));
        }
        setError(undefined);
        if (initialProvinceParam) {
          const upper = initialProvinceParam.toUpperCase();
          if (PROVINCE_GEO_METADATA_MAP[upper]) {
            setSelectedProvinceCode(upper);
          } else {
            const byName = Object.values(PROVINCE_GEO_METADATA_MAP).find((m) =>
              m.provinceName.toLowerCase().includes(initialProvinceParam.toLowerCase()),
            );
            if (byName) setSelectedProvinceCode(byName.provinceCode);
          }
        }
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(
          reason instanceof Error ? reason.message : 'Không thể tải dữ liệu Bản đồ số OCOP.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialProvinceParam, revision]);

  const statsMap = useMemo(() => {
    const map = new Map<string, ProvinceMapStatItem>();
    for (const stat of provinceStats) {
      map.set(stat.provinceCode, stat);
    }
    return map;
  }, [provinceStats]);

  const nationalTotals = useMemo(() => {
    const totals = provinceStats.reduce(
      (acc, item) => ({
        totalProducts: acc.totalProducts + item.totalProducts,
        fiveStarProducts: acc.fiveStarProducts + item.fiveStarProducts,
        totalVendors: acc.totalVendors + item.totalVendors,
      }),
      { totalProducts: 0, fiveStarProducts: 0, totalVendors: 0 },
    );
    return {
      totalProvinces: Object.keys(PROVINCE_GEO_METADATA_MAP).length,
      ...totals,
    };
  }, [provinceStats]);

  const allProvincesMeta = useMemo(() => Object.values(PROVINCE_GEO_METADATA_MAP), []);

  const filteredProvinces = useMemo(() => {
    return allProvincesMeta.filter((prov) => {
      if (selectedRegionCode && prov.regionCode !== selectedRegionCode) {
        return false;
      }
      const stat = statsMap.get(prov.provinceCode);
      if (starFilter === 5 && (stat?.fiveStarProducts ?? 0) <= 0) return false;
      if (starFilter === 4 && (stat?.fourStarProducts ?? 0) <= 0) return false;
      if (starFilter === 3 && (stat?.threeStarProducts ?? 0) <= 0) return false;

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
  }, [allProvincesMeta, selectedRegionCode, starFilter, searchQuery, statsMap]);

  // Build synchronized province nodes payload for Goong MapLibre WebView
  const goongProvinceNodes = useMemo<GoongMapProvinceNode[]>(() => {
    return allProvincesMeta.map((meta) => {
      const stat = statsMap.get(meta.provinceCode);
      return {
        provinceCode: meta.provinceCode,
        provinceName: meta.provinceName,
        shortName: meta.provinceName.replace(/^(Thành phố|Tỉnh)\s+/i, ''),
        regionCode: meta.regionCode,
        biomeLabel: meta.biomeLabel,
        lng: meta.gpsCoords.lng,
        lat: meta.gpsCoords.lat,
        totalProducts: stat?.totalProducts ?? 0,
        fiveStarProducts: stat?.fiveStarProducts ?? 0,
        fourStarProducts: stat?.fourStarProducts ?? 0,
        threeStarProducts: stat?.threeStarProducts ?? 0,
        totalVendors: stat?.totalVendors ?? 0,
      };
    });
  }, [allProvincesMeta, statsMap]);

  // Push updated markers & active province to Goong MapLibre WebView whenever state changes
  useEffect(() => {
    if (!mapReady || !webViewRef.current) return;
    const payload = JSON.stringify({
      selectedProvinceCode,
      starFilter,
      selectedRegionCode,
      provinces: goongProvinceNodes,
    });
    webViewRef.current.injectJavaScript(
      `window.__updateOcopMapState && window.__updateOcopMapState(${payload}); true;`,
    );
  }, [mapReady, selectedProvinceCode, starFilter, selectedRegionCode, goongProvinceNodes]);

  const handleWebViewMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      const parsed: unknown = JSON.parse(event.nativeEvent.data);
      if (typeof parsed === 'object' && parsed !== null && 'type' in parsed) {
        const msg = parsed as { type: string; provinceCode?: string };
        if (msg.type === 'MAP_READY') {
          setMapReady(true);
        } else if (
          msg.type === 'SELECT_PROVINCE' &&
          typeof msg.provinceCode === 'string' &&
          PROVINCE_GEO_METADATA_MAP[msg.provinceCode]
        ) {
          setSelectedProvinceCode(msg.provinceCode);
        }
      }
    } catch {
      // Ignore malformed WebView message
    }
  }, []);

  const handleZoomIn = () => {
    webViewRef.current?.injectJavaScript('window.__zoomInMap && window.__zoomInMap(); true;');
  };

  const handleZoomOut = () => {
    webViewRef.current?.injectJavaScript('window.__zoomOutMap && window.__zoomOutMap(); true;');
  };

  const handleResetMap = () => {
    webViewRef.current?.injectJavaScript(
      'window.__resetVietnamMap && window.__resetVietnamMap(); true;',
    );
  };

  const handleSelectStarFilter = (star: 3 | 4 | 5 | null) => {
    const nextStar = starFilter === star ? null : star;
    setStarFilter(nextStar);
    if (nextStar !== null) {
      const currentStat = statsMap.get(selectedProvinceCode);
      const countForCurrent =
        nextStar === 5
          ? (currentStat?.fiveStarProducts ?? 0)
          : nextStar === 4
            ? (currentStat?.fourStarProducts ?? 0)
            : (currentStat?.threeStarProducts ?? 0);
      if (countForCurrent <= 0) {
        const firstMatching = allProvincesMeta.find((p) => {
          const s = statsMap.get(p.provinceCode);
          const c =
            nextStar === 5
              ? (s?.fiveStarProducts ?? 0)
              : nextStar === 4
                ? (s?.fourStarProducts ?? 0)
                : (s?.threeStarProducts ?? 0);
          return c > 0;
        });
        if (firstMatching) {
          setSelectedProvinceCode(firstMatching.provinceCode);
        }
      }
    }
  };

  const selectedMeta = useMemo(
    () => getProvinceGeoMetadata(selectedProvinceCode),
    [selectedProvinceCode],
  );
  const activeStat = statsMap.get(selectedProvinceCode);

  useEffect(() => {
    if (activeStat && activeStat.featuredProducts.length > 0) {
      return;
    }
    const cleanName = selectedMeta.provinceName.replace(/^(Thành phố|Tỉnh)\s+/i, '');
    let active = true;
    void getProducts(cleanName)
      .then((page) => {
        if (!active) return;
        const mapped = page.data.slice(0, 6).map((item) => ({
          id: item.id,
          slug: item.slug,
          name: item.name,
          ocopStarRating: item.ocopStarRating,
          priceMinor: item.priceMinor,
          currencyCode: item.currencyCode,
          thumbnailUrl: item.thumbnail?.url ?? null,
        }));
        setFetchedProductsByProvince((prev) => ({
          ...prev,
          [selectedProvinceCode]: mapped,
        }));
      })
      .catch(() => {
        // Ignore silent fallback error
      });
    return () => {
      active = false;
    };
  }, [activeStat, selectedMeta.provinceName, selectedProvinceCode]);

  const provinceProducts = useMemo(() => {
    const rawList =
      activeStat && activeStat.featuredProducts.length > 0
        ? activeStat.featuredProducts
        : (fetchedProductsByProvince[selectedProvinceCode] ?? []);
    if (starFilter !== null) {
      return rawList.filter((item) => item.ocopStarRating === starFilter);
    }
    return rawList;
  }, [activeStat, fetchedProductsByProvince, selectedProvinceCode, starFilter]);

  const hasFiveStar = (activeStat?.fiveStarProducts ?? 0) > 0;
  const hasFourStar = (activeStat?.fourStarProducts ?? 0) > 0;
  const hasThreeStar = (activeStat?.threeStarProducts ?? 0) > 0;
  const highestStarTier = hasFiveStar ? 5 : hasFourStar ? 4 : hasThreeStar ? 3 : null;
  const displayStarTier = starFilter ?? highestStarTier ?? selectedMeta.defaultStarTier;
  const cleanProvinceName = selectedMeta.provinceName.replace(/^(Thành phố|Tỉnh)\s+/i, '');

  const mapHtml = useMemo(() => buildGoongMapHtml(GOONG_MAPTILES_KEY), []);

  const handleTabChange = (tab: TabKey) => {
    if (tab === 'home') router.navigate('/');
    else if (tab === 'catalog') router.push('/search');
    else if (tab === 'profile') router.push('/profile');
    else router.push('/cart');
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {/* Top Bar */}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </Pressable>
        <View style={styles.headerTextWrap}>
          <Text style={styles.headerEyebrow}>BẢN ĐỒ ĐỊA LÝ GOONG MAPS QUỐC GIA</Text>
          <Text numberOfLines={1} style={styles.headerTitle}>
            Bản Đồ Đặc Sản OCOP 34 Tỉnh Thành
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Tìm kiếm sản phẩm"
          onPress={() => {
            router.push('/search');
          }}
          style={styles.searchIconBtn}
        >
          <Ionicons name="search-outline" size={20} color={COLORS.primary} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* 1. Search & Star Filter Controls */}
        <View style={styles.filterCard}>
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Tìm sản phẩm OCOP, tỉnh thành phố..."
              placeholderTextColor={COLORS.textMuted}
              style={styles.searchInput}
            />
            {searchQuery.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSearchQuery('');
                }}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
              </Pressable>
            ) : null}
          </View>

          {/* Star Filter Tabs: Tất cả | 5 Sao | 4 Sao | 3 Sao */}
          <View style={styles.starTabsContainer}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                handleSelectStarFilter(null);
              }}
              style={[styles.starTabBtn, starFilter === null && styles.starTabBtnActive]}
            >
              <Text style={[styles.starTabText, starFilter === null && styles.starTabTextActive]}>
                Tất cả
              </Text>
            </Pressable>

            {([5, 4, 3] as const).map((star) => {
              const active = starFilter === star;
              const starIconColor = active
                ? '#FFFFFF'
                : star === 5
                  ? '#F59E0B'
                  : star === 4
                    ? '#2563EB'
                    : '#D97706';
              return (
                <Pressable
                  key={star}
                  accessibilityRole="button"
                  onPress={() => {
                    handleSelectStarFilter(star);
                  }}
                  style={[styles.starTabBtn, active && styles.starTabBtnActive]}
                >
                  <Ionicons name="star" size={13} color={starIconColor} />
                  <Text style={[styles.starTabText, active && styles.starTabTextActive]}>
                    {star} Sao
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Regional Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalPillsRow}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSelectedRegionCode(null);
              }}
              style={[styles.regionChip, selectedRegionCode === null && styles.regionChipActive]}
            >
              <Text
                style={[
                  styles.regionChipText,
                  selectedRegionCode === null && styles.regionChipTextActive,
                ]}
              >
                Toàn quốc (34 Tỉnh)
              </Text>
            </Pressable>
            {regions.map((region) => {
              const active = selectedRegionCode === region.code;
              return (
                <Pressable
                  key={region.code}
                  accessibilityRole="button"
                  onPress={() => {
                    setSelectedRegionCode(active ? null : region.code);
                  }}
                  style={[styles.regionChip, active && styles.regionChipActive]}
                >
                  <Text style={[styles.regionChipText, active && styles.regionChipTextActive]}>
                    {region.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Quick-Select Province Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalPillsRow}
          >
            {filteredProvinces.map((prov) => {
              const isSelected = prov.provinceCode === selectedProvinceCode;
              const pCount = statsMap.get(prov.provinceCode)?.totalProducts ?? 0;
              const shortName = prov.provinceName.replace(/^(Thành phố|Tỉnh)\s+/i, '');
              return (
                <Pressable
                  key={prov.provinceCode}
                  accessibilityRole="button"
                  onPress={() => {
                    setSelectedProvinceCode(prov.provinceCode);
                  }}
                  style={[styles.provinceQuickPill, isSelected && styles.provinceQuickPillActive]}
                >
                  <Text
                    style={[
                      styles.provinceQuickPillText,
                      isSelected && styles.provinceQuickPillTextActive,
                    ]}
                  >
                    {shortName}
                  </Text>
                  {pCount > 0 ? (
                    <View
                      style={[
                        styles.provinceQuickCountBadge,
                        isSelected && styles.provinceQuickCountBadgeActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.provinceQuickCountText,
                          isSelected && styles.provinceQuickCountTextActive,
                        ]}
                      >
                        {pCount}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {loading ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Đang tải bản đồ địa lý OCOP 34 tỉnh thành...</Text>
          </View>
        ) : error ? (
          <ApiFeedback loading={false} error={error} onRetry={retryLoadMapStats} />
        ) : null}

        {/* 2. BẢN ĐỒ SỐ GOONG MAPS + MAPLIBRE GL (Đồng bộ 100% với VietnamOcopTileMap trên Web) */}
        <View style={styles.goongMapCard}>
          {/* Top-Left Live Status Overlay */}
          <View pointerEvents="box-none" style={styles.mapTopBarOverlay}>
            <View style={styles.goongStatusPill}>
              <View style={styles.livePulseDot} />
              <Text style={styles.goongStatusText}>GOONG MAPS · 34 TỈNH & HOÀNG SA, TRƯỜNG SA</Text>
            </View>

            {/* Zoom & Reset Controls */}
            <View style={styles.zoomControlsCol}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Phóng to bản đồ"
                onPress={handleZoomIn}
                style={styles.zoomBtn}
              >
                <Ionicons name="add" size={18} color={COLORS.textPrimary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Thu nhỏ bản đồ"
                onPress={handleZoomOut}
                style={styles.zoomBtn}
              >
                <Ionicons name="remove" size={18} color={COLORS.textPrimary} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Thu phóng toàn quốc"
                onPress={handleResetMap}
                style={styles.zoomBtn}
              >
                <Ionicons name="locate-outline" size={16} color={COLORS.primary} />
              </Pressable>
            </View>
          </View>

          {/* Interactive Goong Maps WebView */}
          <View style={styles.webViewBox}>
            <WebView<Record<string, unknown>>
              ref={webViewRef}
              originWhitelist={['*']}
              source={{ html: mapHtml, baseUrl: 'https://tiles.goong.io' }}
              onMessage={handleWebViewMessage}
              javaScriptEnabled
              domStorageEnabled
              nestedScrollEnabled
              scrollEnabled={false}
              showsVerticalScrollIndicator={false}
              showsHorizontalScrollIndicator={false}
              style={styles.webView}
            />
          </View>

          {/* Bottom Legend & Active Selected Province Bar */}
          <View style={styles.goongMapFooterBar}>
            <View style={styles.selectedBadgeLeft}>
              <View style={styles.selectedPinIconBox}>
                <Ionicons name="location" size={16} color={COLORS.primary} />
              </View>
              <View style={styles.flex}>
                <Text numberOfLines={1} style={styles.selectedBadgeTitle}>
                  {selectedMeta.provinceName}
                </Text>
                <Text numberOfLines={1} style={styles.selectedBadgeSub}>
                  {selectedMeta.biomeLabel}
                </Text>
              </View>
            </View>

            <View style={styles.legendRow}>
              <View style={styles.legendMiniItem}>
                <View style={[styles.legendMiniDot, { backgroundColor: '#DC2626' }]} />
                <Text style={styles.legendMiniText}>5★</Text>
              </View>
              <View style={styles.legendMiniItem}>
                <View style={[styles.legendMiniDot, { backgroundColor: '#2563EB' }]} />
                <Text style={styles.legendMiniText}>4★</Text>
              </View>
              <View style={styles.legendMiniItem}>
                <View style={[styles.legendMiniDot, { backgroundColor: '#D97706' }]} />
                <Text style={styles.legendMiniText}>3★</Text>
              </View>
            </View>
          </View>
        </View>

        {/* 3. PROVINCE SPOTLIGHT CARD (Đồng bộ thiết kế với ProvinceSpotlightCard trên Web) */}
        <View style={styles.spotlightCard}>
          {/* Header: Province Identity & Microclimate */}
          <View style={styles.spotlightHeaderRow}>
            <View style={styles.spotlightIconBox}>
              <Ionicons name="location" size={22} color={COLORS.primary} />
            </View>
            <View style={styles.spotlightTitleCol}>
              <View style={styles.spotlightNameAndStarRow}>
                <Text style={styles.spotlightProvinceName}>{selectedMeta.provinceName}</Text>
                <View
                  style={[
                    styles.starTierBadge,
                    displayStarTier === 5
                      ? styles.starTier5
                      : displayStarTier === 4
                        ? styles.starTier4
                        : styles.starTier3,
                  ]}
                >
                  <Ionicons
                    name="star"
                    size={11}
                    color={
                      displayStarTier === 5
                        ? '#92400E'
                        : displayStarTier === 4
                          ? '#1D4ED8'
                          : '#B45309'
                    }
                  />
                  <Text
                    style={[
                      styles.starTierBadgeText,
                      displayStarTier === 5
                        ? { color: '#92400E' }
                        : displayStarTier === 4
                          ? { color: '#1D4ED8' }
                          : { color: '#B45309' },
                    ]}
                  >
                    {displayStarTier} Sao
                  </Text>
                </View>
              </View>
              <Text style={styles.climateSubtitle}>{selectedMeta.climateSubtitle}</Text>
            </View>
          </View>

          {/* Editorial Narrative Box */}
          <View style={styles.narrativeBox}>
            <View style={styles.narrativeHeadingRow}>
              <Ionicons name="leaf" size={14} color={COLORS.primary} />
              <Text style={styles.narrativeHeadingText}>{selectedMeta.spotlightHeading}</Text>
            </View>
            <Text style={styles.narrativeBodyText}>{selectedMeta.storyDescription}</Text>
          </View>

          {/* 2-Column KPI Stats: Sản phẩm OCOP & Nhà cung cấp */}
          <View style={styles.kpiRow}>
            <View style={styles.kpiBox}>
              <View style={styles.kpiLabelRow}>
                <Ionicons name="cube-outline" size={15} color={COLORS.primary} />
                <Text style={styles.kpiLabelText}>Sản phẩm OCOP</Text>
              </View>
              <View style={styles.kpiValueRow}>
                <Text style={styles.kpiValueNum}>{activeStat?.totalProducts ?? 0}</Text>
                <Text style={styles.kpiValueUnit}>Sản phẩm</Text>
              </View>
              <Text style={styles.kpiSubCaption}>
                {(activeStat?.fiveStarProducts ?? 0) > 0
                  ? `${String(activeStat?.fiveStarProducts ?? 0)} SP đạt 5 Sao Quốc gia`
                  : 'Đạt chuẩn OCOP Quốc gia'}
              </Text>
            </View>

            <View style={styles.kpiBox}>
              <View style={styles.kpiLabelRow}>
                <Ionicons name="storefront-outline" size={15} color={COLORS.primary} />
                <Text style={styles.kpiLabelText}>Nhà cung cấp</Text>
              </View>
              <View style={styles.kpiValueRow}>
                <Text style={styles.kpiValueNum}>{activeStat?.totalVendors ?? 0}</Text>
                <Text style={styles.kpiValueUnit}>Đơn vị / HTX</Text>
              </View>
              <Text style={styles.kpiSubCaption}>
                Vùng nguyên liệu ~{selectedMeta.materialAreaHa} ha
              </Text>
            </View>
          </View>

          {/* Top Cooperatives / Vendors */}
          {activeStat && activeStat.topVendorNames.length > 0 ? (
            <View style={styles.featuredSection}>
              <Text style={styles.featuredSectionTitle}>
                Đơn vị / Hợp tác xã tiêu biểu ({activeStat.topVendorNames.length})
              </Text>
              <View style={styles.vendorTagsWrap}>
                {activeStat.topVendorNames.map((vName) => (
                  <Pressable
                    key={vName}
                    accessibilityRole="button"
                    onPress={() => {
                      router.push({
                        pathname: '/search',
                        params: { q: vName },
                      });
                    }}
                    style={styles.vendorTagPill}
                  >
                    <Ionicons name="storefront-outline" size={12} color={COLORS.primary} />
                    <Text style={styles.vendorTagText}>{vName}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* Featured Products */}
          <View style={styles.featuredSection}>
            <View style={styles.featuredHeaderRow}>
              <Text style={styles.featuredSectionTitle}>
                {starFilter
                  ? `Đặc sản tiêu biểu OCOP ${String(starFilter)} Sao`
                  : `Đặc sản tiêu biểu tại ${cleanProvinceName}`}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  router.push({
                    pathname: '/search',
                    params: { q: cleanProvinceName },
                  });
                }}
              >
                <Text style={styles.viewAllLink}>Xem danh mục ›</Text>
              </Pressable>
            </View>

            {provinceProducts.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.featuredScroll}
              >
                {provinceProducts.map((fp: ProvinceFeaturedProduct) => (
                  <Pressable
                    key={fp.id}
                    accessibilityRole="button"
                    onPress={() => {
                      router.push({
                        pathname: '/product/[id]',
                        params: { id: fp.slug || fp.id },
                      });
                    }}
                    style={styles.featuredProductCard}
                  >
                    {fp.thumbnailUrl ? (
                      <Image source={{ uri: fp.thumbnailUrl }} style={styles.featuredProductImg} />
                    ) : (
                      <View style={[styles.featuredProductImg, styles.featuredImgFallback]}>
                        <Ionicons name="leaf-outline" size={24} color={COLORS.primary} />
                      </View>
                    )}
                    <View
                      style={[
                        styles.featuredStarPill,
                        fp.ocopStarRating === 5
                          ? { backgroundColor: '#F59E0B' }
                          : fp.ocopStarRating === 4
                            ? { backgroundColor: '#2563EB' }
                            : { backgroundColor: '#059669' },
                      ]}
                    >
                      <Ionicons name="star" size={9} color="#FFFFFF" />
                      <Text style={styles.featuredStarPillText}>{fp.ocopStarRating} Sao</Text>
                    </View>
                    <View style={styles.featuredProductBody}>
                      <Text numberOfLines={2} style={styles.featuredProductName}>
                        {fp.name}
                      </Text>
                      <Text style={styles.featuredProductPrice}>{formatVnd(fp.priceMinor)}</Text>
                    </View>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <View style={styles.emptyFeaturedBox}>
                <Ionicons name="cube-outline" size={20} color={COLORS.primary} />
                <Text style={styles.emptyFeaturedText}>
                  {starFilter
                    ? `Hiện tại ${selectedMeta.provinceName} chưa có sản phẩm OCOP ${String(starFilter)} Sao được niêm yết.`
                    : `Đang cập nhật thêm sản phẩm OCOP đạt chuẩn cho ${selectedMeta.provinceName}.`}
                </Text>
              </View>
            )}
          </View>

          {/* Bottom Full-Width CTA */}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              router.push({
                pathname: '/search',
                params: { q: cleanProvinceName },
              });
            }}
            style={styles.fullWidthCtaBtn}
          >
            <Text numberOfLines={1} style={styles.fullWidthCtaText}>
              Khám phá toàn bộ đặc sản {cleanProvinceName}
            </Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </Pressable>
        </View>

        {/* 4. Nationwide Statistical Summary Banner */}
        <View style={styles.nationalSummaryCard}>
          <View style={styles.nationalStatItem}>
            <View style={[styles.nationalStatIcon, { backgroundColor: '#DCFCE7' }]}>
              <Ionicons name="globe-outline" size={18} color={COLORS.primary} />
            </View>
            <Text style={styles.nationalStatValue}>{nationalTotals.totalProvinces}</Text>
            <Text style={styles.nationalStatLabel}>Tỉnh/Thành phố</Text>
          </View>

          <View style={styles.nationalStatItem}>
            <View style={[styles.nationalStatIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="cube-outline" size={18} color="#B45309" />
            </View>
            <Text style={styles.nationalStatValue}>{nationalTotals.totalProducts}</Text>
            <Text style={styles.nationalStatLabel}>Sản phẩm OCOP</Text>
          </View>

          <View style={styles.nationalStatItem}>
            <View style={[styles.nationalStatIcon, { backgroundColor: '#DCFCE7' }]}>
              <Ionicons name="people-outline" size={18} color="#15803D" />
            </View>
            <Text style={styles.nationalStatValue}>{nationalTotals.totalVendors}</Text>
            <Text style={styles.nationalStatLabel}>Cửa hàng / HTX</Text>
          </View>

          <View style={styles.nationalStatItem}>
            <View style={[styles.nationalStatIcon, { backgroundColor: '#EFF6FF' }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color="#1D4ED8" />
            </View>
            <Text style={styles.nationalStatValue}>100%</Text>
            <Text style={styles.nationalStatLabel}>Chỉ dẫn địa lý</Text>
          </View>
        </View>
      </ScrollView>

      <AiCopilotFloating bottomOffset={76} />
      <BottomNavigation activeTab="catalog" onTabChange={handleTabChange} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  headerEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: COLORS.primary,
  },
  headerTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  searchIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EAFBF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.lg,
    paddingBottom: 42,
  },
  filterCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xxl,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    paddingHorizontal: SPACING.md,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZE.base,
    color: COLORS.textPrimary,
  },
  starTabsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    padding: 4,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  starTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: RADIUS.lg,
  },
  starTabBtnActive: {
    backgroundColor: COLORS.primary,
  },
  starTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  starTabTextActive: {
    color: '#FFFFFF',
  },
  horizontalPillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  regionChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.xl,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  regionChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  regionChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  regionChipTextActive: {
    color: '#FFFFFF',
  },
  provinceQuickPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  provinceQuickPillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  provinceQuickPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  provinceQuickPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  provinceQuickCountBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  provinceQuickCountBadgeActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  provinceQuickCountText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  provinceQuickCountTextActive: {
    color: '#FFFFFF',
  },
  loadingState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 20,
  },
  loadingText: {
    fontSize: FONT_SIZE.base,
    color: COLORS.textMuted,
  },
  goongMapCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    position: 'relative',
  },
  mapTopBarOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  goongStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  livePulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  goongStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#065F46',
    letterSpacing: 0.3,
  },
  zoomControlsCol: {
    gap: 6,
  },
  zoomBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webViewBox: {
    width: '100%',
    height: 430,
    backgroundColor: '#E2E8F0',
  },
  webView: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  goongMapFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  selectedBadgeLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectedPinIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EAFBF2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedBadgeTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  selectedBadgeSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendMiniItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendMiniDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  legendMiniText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  spotlightCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.lg,
  },
  spotlightHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  spotlightIconBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#EAFBF2',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightTitleCol: {
    flex: 1,
    gap: 4,
  },
  spotlightNameAndStarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  spotlightProvinceName: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  starTierBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  starTier5: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  starTier4: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
  },
  starTier3: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FCD34D',
  },
  starTierBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  climateSubtitle: {
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 17,
  },
  narrativeBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  narrativeHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  narrativeHeadingText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  narrativeBodyText: {
    fontSize: 13,
    color: COLORS.textBody,
    lineHeight: 20,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiBox: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  kpiLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kpiLabelText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  kpiValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    marginTop: 2,
  },
  kpiValueNum: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  kpiValueUnit: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  kpiSubCaption: {
    fontSize: 11,
    color: COLORS.primary,
    fontWeight: '600',
  },
  featuredSection: {
    gap: 10,
  },
  featuredHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  featuredSectionTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  viewAllLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  vendorTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  vendorTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EAFBF2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  vendorTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  featuredScroll: {
    gap: 12,
  },
  featuredProductCard: {
    width: 148,
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  featuredProductImg: {
    width: '100%',
    height: 112,
    backgroundColor: '#E2E8F0',
  },
  featuredImgFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAFBF2',
  },
  featuredStarPill: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  featuredStarPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  featuredProductBody: {
    padding: 10,
    gap: 4,
  },
  featuredProductName: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 16,
    minHeight: 32,
  },
  featuredProductPrice: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
  },
  emptyFeaturedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyFeaturedText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
    lineHeight: 18,
  },
  fullWidthCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.xl,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  fullWidthCtaText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  nationalSummaryCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 24,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  nationalStatItem: {
    width: '48%',
    backgroundColor: '#F8FAFC',
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  nationalStatIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  nationalStatValue: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  nationalStatLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
});
