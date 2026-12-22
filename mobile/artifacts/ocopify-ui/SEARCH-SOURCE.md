# Giao diện mở tìm kiếm

Màn `/search` hiển thị lịch sử, sáu xu hướng và năm mục khám phá khi từ khóa trống. Chọn gợi ý hoặc nhập từ khóa sẽ chuyển sang kết quả API hai cột. Nút xóa nội dung đưa về màn khám phá.

- `search.tsx.txt`: bản gộp đầy đủ để copy đè vào `src/app/search.tsx` trong dự án hiện tại. Dùng các service, ProductCard, ApiFeedback và token đang có; không thêm dependency.
- Workspace đang chạy dùng `src/app/search.tsx` cùng hai file trong `src/features/search/` để dễ bảo trì.
- Lịch sử ban đầu và xu hướng là mock theo ảnh. Lịch sử mới lưu trong RAM suốt phiên ứng dụng, không lưu mỗi đoạn đang gõ.
- Sản phẩm vẫn lấy qua `getProducts`, debounce 350ms, bảo vệ phản hồi cũ, có loading/error/empty.
- Các mục khám phá tìm bằng từ khóa phù hợp, chưa phải bộ lọc category ID. Endpoint hiện tại chỉ tìm sản phẩm; placeholder HTX/tỉnh thành giữ theo thiết kế, chưa có tìm gian hàng riêng.
- QR hiện chỉ thông báo chưa kết nối.

## Toàn bộ code để copy

Bản responsive: hook tính chiều rộng đã được gộp ngay trong file.

```tsx
import { create } from 'zustand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { ProductCard } from '@/features/products/product-card';
import { getProducts } from '@/services/products';
import type { ProductCard as Product } from '@/services/products';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

// All dimensions are React Native logical pixels (points), not physical pixels.
function getResponsiveLayout(windowWidth: number, fontScale = 1, leftInset = 0, rightInset = 0, gap = 8) {
  const viewportWidth = Math.max(1, windowWidth - leftInset - rightInset);
  const contentWidth = Math.max(1, viewportWidth - 32);
  const minimumCardWidth = 136 * Math.max(1, fontScale);
  const columns = contentWidth >= minimumCardWidth * 2 + gap ? 2 : 1;
  const cardWidth = (contentWidth - gap * (columns - 1)) / columns;
  return {
    viewportWidth,
    contentWidth,
    columns,
    cardWidth,
    isCompact: viewportWidth < 375 || fontScale > 1.3,
    horizontalCardWidth: Math.min(contentWidth, Math.max(156 * Math.max(1, fontScale), Math.min(220, cardWidth))),
  };
}

function useResponsiveLayout(gap = 8) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return {
    ...getResponsiveLayout(width, fontScale, insets.left, insets.right, gap),
    fontScale,
    height,
    insets,
  };
}

// Seeded design-preview history, held only in memory for the current app session.
const DEMO_RECENT_SEARCHES = [
  'Trà Shan Tuyết Cổ Thụ',
  'Mật ong hoa rừng Bạc Hà',
  'Gạo ST25 Sóc Trăng',
  'Hạt điều rang củi Bình Phước',
  'Nước mắm cá cơm 40 độ Phú Quốc',
];

type SearchDiscoveryState = {
  recentSearches: string[];
  remember: (query: string) => void;
  remove: (query: string) => void;
  clear: () => void;
};

const useSearchDiscoveryStore = create<SearchDiscoveryState>((set) => ({
  recentSearches: DEMO_RECENT_SEARCHES,
  remember: (query) => {
    const term = query.trim();
    if (!term) return;
    set((state) => ({
      recentSearches: [
        term,
        ...state.recentSearches.filter((value) => value.toLocaleLowerCase('vi') !== term.toLocaleLowerCase('vi')),
      ].slice(0, 5),
    }));
  },
  remove: (query) => set((state) => ({ recentSearches: state.recentSearches.filter((value) => value !== query) })),
  clear: () => set({ recentSearches: [] }),
}));

// Visual fixtures from the supplied design, not live trend analytics.
const SEARCH_TRENDS = [
  'Trà Shan Tuyết 5 Sao',
  'Hồng treo gió Đà Lạt',
  'Mật ong Bạc hà Mèo Vạc',
  'Cà phê Robusta Đắk Lắk',
  'Chả mực giã tay Hạ Long',
  'Tỏi cô đơn Lý Sơn',
];
const DISCOVERY_CATEGORIES = [
  { label: 'Đồ uống', query: 'Trà' },
  { label: 'Dược liệu', query: 'Dược liệu' },
  { label: 'Hạt & Nông sản', query: 'Hạt' },
  { label: 'Gia vị', query: 'Gia vị' },
  { label: 'Trái cây & Mứt sấy', query: 'Trái cây' },
];

function SearchDiscovery({ onSearch }: { onSearch: (query: string) => void }) {
  const recentSearches = useSearchDiscoveryStore((state) => state.recentSearches);
  const remove = useSearchDiscoveryStore((state) => state.remove);
  const clear = useSearchDiscoveryStore((state) => state.clear);

  return (
    <View style={discoveryStyles.discovery}>
      <View style={discoveryStyles.section}>
        <View style={discoveryStyles.sectionHeading}>
          <Text accessibilityRole="header" style={discoveryStyles.title}>
            Tìm kiếm gần đây
          </Text>
          {recentSearches.length > 0 ? (
            <Pressable accessibilityRole="button" onPress={clear} style={discoveryStyles.clearButton}>
              <Text style={discoveryStyles.link}>Xóa tất cả</Text>
            </Pressable>
          ) : null}
        </View>
        {recentSearches.length ? (
          <View style={discoveryStyles.chips}>
            {recentSearches.map((term) => (
              <View key={term} style={discoveryStyles.chip}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tìm ${term}`}
                  onPress={() => onSearch(term)}
                  style={discoveryStyles.chipSearch}
                >
                  <Text style={discoveryStyles.chipLabel}>{term}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xóa ${term} khỏi lịch sử`}
                  onPress={() => remove(term)}
                  style={discoveryStyles.removeButton}
                  hitSlop={4}
                >
                  <Ionicons name="close" size={16} color={COLORS.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <Text style={discoveryStyles.muted}>Chưa có tìm kiếm gần đây. Khám phá các gợi ý bên dưới.</Text>
        )}
      </View>

      <View style={discoveryStyles.section}>
        <View style={discoveryStyles.trendHeading}>
          <Ionicons name="trending-up" size={22} color={COLORS.primary} />
          <Text accessibilityRole="header" style={[discoveryStyles.title, discoveryStyles.flex]}>
            Xu hướng tìm kiếm OCOP hôm nay
          </Text>
        </View>
        <View style={discoveryStyles.updatedAt}>
          <View style={discoveryStyles.updateDot} />
          <Text style={discoveryStyles.muted}>Cập nhật 15 phút trước</Text>
        </View>
        <View style={discoveryStyles.trends}>
          {SEARCH_TRENDS.map((term, index) => (
            <Pressable
              key={term}
              accessibilityRole="button"
              accessibilityLabel={`Tìm ${term}`}
              onPress={() => onSearch(term)}
              style={[discoveryStyles.trendRow, index === 0 && discoveryStyles.topTrend]}
            >
              <View style={[discoveryStyles.rank, index === 0 && discoveryStyles.topRank]}>
                <Text style={[discoveryStyles.rankText, index === 0 && discoveryStyles.white]}>{index + 1}</Text>
              </View>
              <Text style={discoveryStyles.trendLabel}>{term}</Text>
              {index === 0 ? (
                <Text style={discoveryStyles.growth}>+120%</Text>
              ) : (
                <Ionicons
                  name="arrow-up-outline"
                  size={17}
                  color={COLORS.textMuted}
                  style={discoveryStyles.trendArrow}
                />
              )}
            </Pressable>
          ))}
        </View>
      </View>

      <View style={discoveryStyles.section}>
        <Text accessibilityRole="header" style={discoveryStyles.title}>
          Khám phá danh mục OCOP
        </Text>
        <View style={discoveryStyles.categories}>
          {DISCOVERY_CATEGORIES.map((category) => (
            <Pressable
              key={category.label}
              accessibilityRole="button"
              accessibilityLabel={`Khám phá ${category.label}`}
              onPress={() => onSearch(category.query)}
              style={discoveryStyles.category}
            >
              <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
              <Text style={discoveryStyles.categoryLabel}>{category.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const discoveryStyles = StyleSheet.create({
  discovery: { gap: SPACING.xxxl * 1.5, paddingTop: SPACING.md },
  section: { gap: SPACING.lg },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    lineHeight: 25,
    fontWeight: '700',
    flexShrink: 1,
  },
  clearButton: { minHeight: 44, justifyContent: 'center' },
  link: { color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: '600' },
  muted: { color: COLORS.textMuted, fontSize: FONT_SIZE.base, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
  },
  chipSearch: {
    flexShrink: 1,
    minHeight: 36,
    justifyContent: 'center',
    paddingLeft: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  chipLabel: { color: COLORS.textPrimary, fontSize: FONT_SIZE.base, lineHeight: 19 },
  removeButton: {
    width: 28,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trendHeading: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  flex: { flex: 1 },
  updatedAt: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  updateDot: { width: 5, height: 5, borderRadius: RADIUS.full, backgroundColor: COLORS.primary },
  white: { color: COLORS.surface },
  trends: { gap: SPACING.xs },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    minHeight: 48,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.xl,
  },
  topTrend: { backgroundColor: COLORS.mintContainer },
  rank: {
    width: 28,
    minHeight: 28,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRank: { backgroundColor: COLORS.primary },
  rankText: { color: COLORS.textMuted, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  trendLabel: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    lineHeight: 21,
    fontWeight: '600',
  },
  growth: { color: COLORS.primary, fontSize: FONT_SIZE.base, fontWeight: '700' },
  trendArrow: { transform: [{ rotate: '45deg' }] },
  categories: { gap: SPACING.md },
  category: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.lg,
  },
  categoryLabel: {
    flex: 1,
    color: COLORS.primary,
    fontSize: FONT_SIZE.lg,
    lineHeight: 21,
    fontWeight: '500',
  },
});

const DEBOUNCE_MS = 350;

export default function SearchScreen() {
  const { q } = useLocalSearchParams<{ q?: string | string[] }>();
  const initialQuery = Array.isArray(q) ? (q[0] ?? '') : (q ?? '');
  return <SearchContent key={initialQuery} initialQuery={initialQuery} />;
}

function SearchContent({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const { insets, columns, cardWidth } = useResponsiveLayout();
  const [query, setQuery] = useState(initialQuery);
  const [products, setProducts] = useState<Product[]>([]);
  const remember = useSearchDiscoveryStore((state) => state.remember);
  const [isLoading, setIsLoading] = useState(Boolean(initialQuery.trim()));
  const [error, setError] = useState<string>();
  const [hasSearched, setHasSearched] = useState(false);
  const [revision, setRevision] = useState(0);
  const [total, setTotal] = useState(0);
  const requestVersion = useRef(0);

  useEffect(() => {
    const version = ++requestVersion.current;
    let isActive = true;
    const term = query.trim();
    if (!term) return;

    const timeout = setTimeout(() => {
      void getProducts(term)
        .then((page) => {
          if (!isActive || version !== requestVersion.current) return;
          setProducts(page.data);
          setTotal(page.meta.total);
          setHasSearched(true);
          if (term === initialQuery.trim()) remember(term);
        })
        .catch((reason: unknown) => {
          if (!isActive || version !== requestVersion.current) return;
          setError(reason instanceof Error ? reason.message : 'Không thể tìm sản phẩm. Vui lòng thử lại.');
        })
        .finally(() => {
          if (isActive && version === requestVersion.current) setIsLoading(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      isActive = false;
      clearTimeout(timeout);
    };
  }, [query, revision, initialQuery, remember]);

  const updateQuery = (value: string) => {
    // Invalidate an in-flight response immediately, before the next effect runs.
    requestVersion.current += 1;
    setQuery(value);
    setProducts([]);
    setError(undefined);
    setHasSearched(false);
    setIsLoading(Boolean(value.trim()));
    setTotal(0);
  };

  const retry = () => {
    if (!query.trim()) return;
    setProducts([]);
    setError(undefined);
    setHasSearched(false);
    setIsLoading(true);
    requestVersion.current += 1;
    setRevision((value) => value + 1);
  };

  const submitSearch = (value: string) => {
    const term = value.trim();
    Keyboard.dismiss();
    if (!term) {
      updateQuery('');
      return;
    }
    remember(term);
    if (term === query) retry();
    else updateQuery(term);
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Quay lại"
          accessibilityRole="button"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" color={COLORS.textPrimary} size={24} />
        </Pressable>
        <Image
          source={require('../../assets/images/figma/logo_header.png')}
          accessibilityLabel="OCOPify"
          resizeMode="contain"
          style={styles.logo}
        />
      </View>
      <View style={styles.searchArea}>
        <View style={styles.searchBar}>
          <TextInput
            accessibilityLabel="Tìm kiếm sản phẩm OCOP"
            autoCapitalize="none"
            autoCorrect={false}
            value={query}
            onChangeText={updateQuery}
            onSubmitEditing={() => submitSearch(query)}
            placeholder="Tìm đặc sản, HTX, tỉnh thành"
            placeholderTextColor={COLORS.textMuted}
            returnKeyType="search"
            style={styles.input}
          />
          {query ? (
            <Pressable
              accessibilityLabel="Xóa nội dung tìm kiếm"
              accessibilityRole="button"
              onPress={() => updateQuery('')}
              style={styles.iconButton}
            >
              <Ionicons name="close" color={COLORS.textMuted} size={22} />
            </Pressable>
          ) : null}
          <View style={styles.searchDivider} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quét mã QR sản phẩm"
            onPress={() => Alert.alert('Quét mã QR', 'Tính năng quét mã QR chưa được kết nối trong bản xem thử.')}
            style={styles.qrButton}
          >
            <Ionicons name="qr-code" size={26} color={COLORS.textPrimary} />
          </Pressable>
        </View>
      </View>
      <FlatList
        data={!isLoading && !error ? products : []}
        key={`search-grid-${columns}`}
        numColumns={columns}
        columnWrapperStyle={columns > 1 ? styles.productRow : undefined}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + SPACING.xxxl }]}
        keyExtractor={(product) => product.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          query.trim() ? (
            <Text accessibilityLiveRegion="polite" style={styles.heading}>
              {hasSearched ? `${total} kết quả tìm kiếm` : 'Kết quả tìm kiếm'}
            </Text>
          ) : (
            <SearchDiscovery onSearch={submitSearch} />
          )
        }
        ListEmptyComponent={
          isLoading ? (
            <ApiFeedback loading={true} onRetry={retry} />
          ) : error ? (
            <ApiFeedback loading={false} error={error} onRetry={retry} />
          ) : hasSearched ? (
            <Text style={styles.empty}>Không tìm thấy sản phẩm phù hợp. Hãy thử từ khóa khác.</Text>
          ) : (
            <View />
          )
        }
        renderItem={({ item }) => (
          <View style={[{ width: cardWidth }, columns === 1 && styles.singleProduct]}>
            <ProductCard
              product={item}
              onPress={() => {
                remember(query);
                router.push({
                  pathname: '/product/[id]',
                  params: { id: item.slug || item.id },
                });
              }}
            />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    height: 64,
    paddingHorizontal: SPACING.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  iconButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 132, height: 48 },
  searchArea: { paddingHorizontal: SPACING.xl, paddingTop: SPACING.md },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 50,
    paddingLeft: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.background,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    fontSize: FONT_SIZE.lg,
    color: COLORS.textPrimary,
  },
  searchDivider: { width: 1, height: 24, backgroundColor: COLORS.border },
  qrButton: { width: 50, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, padding: SPACING.xl },
  productRow: { gap: SPACING.md, paddingBottom: SPACING.md },
  singleProduct: { marginBottom: SPACING.md },
  heading: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    paddingBottom: SPACING.lg,
  },
  empty: {
    paddingVertical: SPACING.xxxl,
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
    textAlign: 'center',
  },
});
```
