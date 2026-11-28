> Cập nhật responsive: xem RESPONSIVE.md và responsive-screens.zip để lấy đủ hook/component phụ thuộc.

# OCOPify mobile — mã nguồn đầy đủ

Workspace đang chạy Metro: `/Users/klynh/Developer/OCOPify/mobile`. Bản xuất này bao gồm bản vá khung ảnh local ngày 2026-10-28.

## Cập nhật mock trang chi tiết

Theo yêu cầu mới nhất ngày 2026-10-28, trang chi tiết bật dữ liệu mẫu với gallery local, ba phân loại, hồ sơ mẫu, hướng dẫn pha trà, câu chuyện, 348 đánh giá mẫu và sản phẩm cùng HTX. Dữ liệu hoàn toàn phục vụ thiết kế; phiếu chứng nhận ghi MẪU. Các thao tác giỏ hàng chỉ cập nhật trong RAM, không tạo giao dịch thật.

Route có cờ `IS_PRODUCT_DETAIL_DEMO = true`. Đổi thành `false` để dùng lại màn API giữ riêng trong `product-detail-api-screen.tsx`. Không cần thêm dependency hoặc sửa API client. Khi copy trang chi tiết cần copy cả route và ba file trong `src/features/products/` dưới đây.

Đã qua TypeScript, ESLint và kiểm tra tính nhất quán fixture/đường dẫn ảnh local. Chưa kiểm thử trên simulator hoặc xác nhận pixel parity; ảnh local có thể khác ảnh Figma. Asset `product_tea_5star.png` đang là ảnh ô caro và không được dùng trong mock mới.

Trang chủ tạo route `/home`; root `/` của worktree vẫn import HomeScreen cũ. Nếu muốn root dùng file home trong bản xuất, thay `src/app/index.tsx` bằng `export { default } from './home';`.

## src/app/home.tsx

```tsx
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomNavigation } from '@/features/home/components/bottom-navigation';
import type { TabKey } from '@/features/home/components/bottom-navigation';
import { HomeHeader } from '@/features/home/components/home-header';
import { ProductCard } from '@/features/products/product-card';
import { apiRequest, ApiError, isRecord } from '@/services/api-client';
import { getProducts } from '@/services/products';
import type { ProductCard as Product } from '@/services/products';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

const PRODUCT_FILTERS = ['Tất cả', 'Bán chạy nhất', 'Đánh giá 5★'] as const;
type ProductFilter = (typeof PRODUCT_FILTERS)[number];

// Display models derived from the validated public API payloads.
type CategoryPreview = { id: string; label: string; imageUrl: string | null };
type VendorPreview = {
  id: string;
  label: string;
  location: string;
  imageUrl: string | null;
  productCount: number;
  fiveStarCount: number;
};

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Không thể tải dữ liệu. Vui lòng thử lại.';
}

function requiredText(value: unknown): string {
  if (typeof value !== 'string') throw new ApiError('Máy chủ trả về dữ liệu không hợp lệ.');
  return value;
}

function requiredCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ApiError('Máy chủ trả về số liệu không hợp lệ.');
  }
  return value;
}

function imageUrl(value: unknown): string | null {
  if (value === null) return null;
  if (!isRecord(value)) throw new ApiError('Máy chủ trả về hình ảnh không hợp lệ.');
  return requiredText(value['url']);
}

function collection(payload: unknown): unknown[] {
  if (!isRecord(payload) || !Array.isArray(payload['data'])) {
    throw new ApiError('Máy chủ trả về danh sách không hợp lệ.');
  }
  return payload['data'];
}

async function loadCategories(): Promise<CategoryPreview[]> {
  return collection(await apiRequest('/categories')).map((value) => {
    if (!isRecord(value)) throw new ApiError('Danh mục không hợp lệ.');
    return {
      id: requiredText(value['id']),
      label: requiredText(value['name']),
      imageUrl: imageUrl(value['image']),
    };
  });
}

async function loadVendors(): Promise<VendorPreview[]> {
  return collection(await apiRequest('/vendors?page=1&limit=10&isFeatured=true')).map((value) => {
    if (!isRecord(value)) throw new ApiError('Thông tin hợp tác xã không hợp lệ.');
    const location = value['location'];
    return {
      id: requiredText(value['id']),
      label: requiredText(value['displayName']),
      location: isRecord(location) ? requiredText(location['provinceName']) : '',
      imageUrl: imageUrl(value['logo']),
      productCount: requiredCount(value['publishedProductCount']),
      fiveStarCount: requiredCount(value['fiveStarProductCount']),
    };
  });
}

async function loadProducts(): Promise<Product[]> {
  return (await getProducts()).data;
}

function useCollection<T>(load: () => Promise<T[]>) {
  const [data, setData] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => {
    setIsLoading(true);
    setError(undefined);
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    let isActive = true;
    void load()
      .then((result) => {
        if (isActive) setData(result);
      })
      .catch((reason: unknown) => {
        if (isActive) {
          setData([]);
          setError(message(reason));
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [load, revision]);

  return { data, isLoading, error, retry };
}

export default function HomeScreen() {
  const router = useRouter();
  const { insets, viewportWidth, contentWidth, columns, cardWidth, horizontalCardWidth } = useResponsiveLayout();
  const products = useCollection(loadProducts);
  const categories = useCollection(loadCategories);
  const vendors = useCollection(loadVendors);
  const [activeFilter, setActiveFilter] = useState<ProductFilter>('Tất cả');
  const visibleProducts = products.data
    .filter((product) => activeFilter !== 'Đánh giá 5★' || product.ratingAverage === 5)
    .sort((left, right) => (activeFilter === 'Bán chạy nhất' ? right.soldCount - left.soldCount : 0));
  const fiveStarProduct = products.data.find((product) => product.ocopStarRating === 5);

  const openProduct = (slug: string) => router.push({ pathname: '/product/[id]', params: { id: slug } });
  const addToCart = () => Alert.alert('Giỏ hàng', 'Giỏ hàng chưa được kết nối với máy chủ.');
  const handleTab = (tab: TabKey) => {
    if (tab === 'profile') router.push('/login');
    else if (tab === 'catalog') router.push('/search');
    else if (tab === 'cart') addToCart();
    else if (tab === 'qr') Alert.alert('Quét QR', 'Tính năng quét mã QR chưa được kết nối.');
  };

  return (
    <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <FlatList
        data={products.isLoading || products.error ? [] : visibleProducts}
        key={`home-grid-${columns}`}
        numColumns={columns}
        keyExtractor={(product) => product.id}
        columnWrapperStyle={columns > 1 ? styles.productRow : undefined}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <View style={[{ width: cardWidth }, columns === 1 && styles.singleProduct]}>
            <ProductCard product={item} onPress={() => openProduct(item.slug)} />
          </View>
        )}
        ListHeaderComponent={
          <View>
            <HomeHeader
              hasUnreadNotifications={false}
              onSearchPress={() => router.push('/search')}
              onNotificationsPress={() => Alert.alert('Thông báo', 'Thông báo chưa được kết nối với máy chủ.')}
            />
            <View style={styles.hero}>
              <Image
                source={require('../../assets/images/figma/hero_tea_harvest.png')}
                accessibilityLabel="Đồi chè Việt Nam"
                resizeMode="cover"
                style={[styles.heroImage, { height: viewportWidth / 1.7 }]}
              />
              <View style={styles.heroContent}>
                <Text style={styles.link}>Đặc sản từ các hợp tác xã Việt Nam</Text>
                <Text style={styles.heroTitle}>Khám phá đặc sản{'\n'}OCOP Việt Nam</Text>
                <Text style={styles.muted}>
                  Kết nối với nhà sản xuất và hợp tác xã địa phương. Khám phá tinh hoa nông sản trên toàn quốc.
                </Text>
                <Pressable accessibilityRole="button" onPress={() => router.push('/search')} style={styles.heroButton}>
                  <Text style={styles.heroButtonLabel}>Khám phá ngay</Text>
                  <Ionicons name="arrow-forward" color={COLORS.surface} size={18} />
                </Pressable>
              </View>
            </View>
            <View style={styles.section}>
              <Text style={styles.heading}>Khám phá danh mục OCOP</Text>
              {categories.isLoading || categories.error ? (
                <ApiFeedback loading={categories.isLoading} error={categories.error} onRetry={categories.retry} />
              ) : categories.data.length === 0 ? (
                <Text style={styles.muted}>Chưa có danh mục.</Text>
              ) : (
                <FlatList
                  horizontal
                  data={categories.data}
                  keyExtractor={(category) => category.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalList}
                  renderItem={({ item }) => (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        router.push({
                          pathname: '/search',
                          params: { q: item.label },
                        })
                      }
                      style={styles.category}
                    >
                      {item.imageUrl ? (
                        <Image source={{ uri: item.imageUrl }} resizeMode="cover" style={styles.categoryImage} />
                      ) : (
                        <Ionicons name="leaf-outline" color={COLORS.primary} size={24} />
                      )}
                      <Text numberOfLines={2} style={styles.categoryLabel}>
                        {item.label}
                      </Text>
                    </Pressable>
                  )}
                />
              )}
            </View>
            <View style={styles.section}>
              <Text style={styles.heading}>Ưu đãi đặc sản OCOP</Text>
              {products.isLoading || products.error ? (
                <ApiFeedback loading={products.isLoading} error={products.error} onRetry={products.retry} />
              ) : (
                <FlatList
                  horizontal
                  data={products.data.filter(
                    (product) =>
                      typeof product.originalPriceMinor === 'number' && product.originalPriceMinor > product.priceMinor,
                  )}
                  keyExtractor={(product) => product.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalList}
                  ListEmptyComponent={<Text style={styles.muted}>Chưa có sản phẩm đang giảm giá.</Text>}
                  renderItem={({ item }) => (
                    <View style={[styles.saleCard, { width: horizontalCardWidth }]}>
                      <ProductCard product={item} onPress={() => openProduct(item.slug)} />
                    </View>
                  )}
                />
              )}
              <Text style={styles.heading}>Gợi ý dành cho bạn</Text>
              <View style={styles.filters}>
                {PRODUCT_FILTERS.map((filter) => (
                  <Pressable
                    key={filter}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activeFilter === filter }}
                    onPress={() => setActiveFilter(filter)}
                    style={[styles.filter, activeFilter === filter && styles.selectedFilter]}
                  >
                    <Text style={[styles.filterLabel, activeFilter === filter && styles.selectedFilterLabel]}>
                      {filter}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          products.isLoading ? (
            <ApiFeedback loading={true} onRetry={products.retry} />
          ) : products.error ? (
            <ApiFeedback loading={false} error={products.error} onRetry={products.retry} />
          ) : (
            <Text style={styles.empty}>Chưa có sản phẩm phù hợp.</Text>
          )
        }
        ListFooterComponent={
          <View>
            <Pressable accessibilityRole="button" onPress={() => router.push('/search')} style={styles.browse}>
              <Text style={styles.link}>Xem thêm đặc sản OCOP →</Text>
            </Pressable>
            {fiveStarProduct ? (
              <View style={styles.section}>
                <Text style={styles.heading}>Tinh hoa OCOP 5 Sao Quốc Gia</Text>
                <ProductCard product={fiveStarProduct} onPress={() => openProduct(fiveStarProduct.slug)} />
              </View>
            ) : null}
            <View style={styles.section}>
              <Text style={styles.heading}>Cửa Hàng Hợp Tác Xã Nổi Bật</Text>
              {vendors.isLoading || vendors.error ? (
                <ApiFeedback loading={vendors.isLoading} error={vendors.error} onRetry={vendors.retry} />
              ) : vendors.data.length === 0 ? (
                <Text style={styles.muted}>Chưa có hợp tác xã nổi bật.</Text>
              ) : (
                <FlatList
                  horizontal
                  data={vendors.data}
                  keyExtractor={(vendor) => vendor.id}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalList}
                  renderItem={({ item }) => (
                    <View style={[styles.vendorCard, { width: Math.min(360, contentWidth) }]}>
                      <View style={styles.vendorHeader}>
                        {item.imageUrl ? (
                          <Image source={{ uri: item.imageUrl }} resizeMode="cover" style={styles.avatar} />
                        ) : (
                          <Ionicons name="storefront-outline" size={32} color={COLORS.primary} />
                        )}
                        <View style={styles.vendorInfo}>
                          <Text style={styles.vendorName}>{item.label}</Text>
                          {item.location ? <Text style={styles.muted}>{item.location}</Text> : null}
                        </View>
                      </View>
                      <Text style={styles.link}>{item.productCount} sản phẩm OCOP</Text>
                      <Text style={styles.muted}>{item.fiveStarCount} sản phẩm 5 sao</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Xem gian hàng ${item.label}`}
                        onPress={() => router.push({ pathname: '/vendor/[id]', params: { id: item.id } })}
                        style={styles.vendorButton}
                      >
                        <Text style={styles.link}>Xem gian hàng</Text>
                        <Ionicons name="arrow-forward" size={16} color={COLORS.primary} />
                      </Pressable>
                    </View>
                  )}
                />
              )}
            </View>
          </View>
        }
      />
      <BottomNavigation activeTab="home" cartCount={0} onTabChange={handleTab} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { overflow: 'hidden', backgroundColor: COLORS.mintBanner },
  heroImage: { width: '100%', aspectRatio: 1.7, backgroundColor: COLORS.mintContainer },
  heroContent: { padding: SPACING.xxxl, gap: SPACING.lg },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxxl,
    fontWeight: '700',
    lineHeight: 34,
  },
  heroButton: {
    alignSelf: 'flex-start',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.xl,
  },
  heroButtonLabel: { color: COLORS.surface, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  saleCard: { width: 168 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
  filter: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
  },
  selectedFilter: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterLabel: { color: COLORS.textBody, fontSize: FONT_SIZE.base },
  selectedFilterLabel: { color: COLORS.surface, fontWeight: '600' },
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { flexGrow: 1, paddingBottom: SPACING.xxxl },
  productRow: {
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
  },
  singleProduct: { marginHorizontal: SPACING.xl, marginBottom: SPACING.md },
  section: { padding: SPACING.xl, gap: SPACING.lg },
  heading: {
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  horizontalList: { gap: SPACING.lg },
  category: {
    width: 96,
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.surface,
  },
  categoryImage: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.mintContainer,
  },
  categoryLabel: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    textAlign: 'center',
  },
  empty: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    textAlign: 'center',
    padding: SPACING.xxxl,
  },
  muted: { color: COLORS.textMuted, fontSize: FONT_SIZE.base, lineHeight: 20 },
  browse: {
    margin: SPACING.xl,
    padding: SPACING.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.surface,
  },
  link: { color: COLORS.primary, fontSize: FONT_SIZE.base, fontWeight: '600' },
  vendorCard: {
    width: 290,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  vendorHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.mintContainer,
  },
  vendorInfo: { flex: 1, minWidth: 0, gap: SPACING.xs },
  vendorButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.md,
  },
  vendorName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
});
```

## src/app/search.tsx

Bản đầy đủ mới nhất: [SEARCH-SOURCE.md](SEARCH-SOURCE.md) hoặc [search.tsx.txt](search.tsx.txt). Bản gộp có sẵn giao diện khám phá và lịch sử trong RAM.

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
                  params: { id: item.slug },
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

## src/app/product/[id].tsx

```tsx
import ProductDetailApiScreen from '@/features/products/product-detail-api-screen';
import { ProductDetailDemoScreen } from '@/features/products/product-detail-demo-screen';

// Rich local fixture requested for the Figma UI preview. Switch off to restore API data.
const IS_PRODUCT_DETAIL_DEMO = true;

export default function ProductDetailScreen() {
  return IS_PRODUCT_DETAIL_DEMO ? <ProductDetailDemoScreen /> : <ProductDetailApiScreen />;
}
```

## src/features/products/product-detail-api-screen.tsx

```tsx
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';

import { ApiError } from '@/services/api-client';
import { getProductBySlug, getProducts } from '@/services/products';
import type { ProductCard as Product, ProductDetail, PublicImage } from '@/services/products';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type DetailTab = 'specifications' | 'story' | 'reviews';
type SpecificationRowProps = {
  label: string;
  value: string;
  isLast?: boolean;
};

function SpecificationRow({ label, value, isLast = false }: SpecificationRowProps) {
  return (
    <View style={[styles.specificationRow, isLast && styles.specificationRowLast]}>
      <Text style={styles.specificationLabel}>{label}</Text>
      <Text style={styles.specificationValue}>{value}</Text>
    </View>
  );
}

function formatPrice(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(amount);
}

function ProductDiscovery({ currentId }: { currentId: string }) {
  const { horizontalCardWidth } = useResponsiveLayout();
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);
  const retry = () => {
    setIsLoading(true);
    setError(undefined);
    setRevision((previous) => previous + 1);
  };

  useEffect(() => {
    let isActive = true;
    void getProducts()
      .then((page) => {
        if (isActive) setProducts(page.data.filter((entry) => entry.id !== currentId).slice(0, 8));
      })
      .catch((reason: unknown) => {
        if (isActive) setError(reason instanceof Error ? reason.message : 'Không thể tải sản phẩm.');
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => {
      isActive = false;
    };
  }, [currentId, revision]);

  return (
    <View style={styles.discoverySection}>
      <View style={styles.discoveryHeading}>
        <View style={styles.discoveryTitleGroup}>
          <Ionicons name="leaf-outline" size={20} color={COLORS.primary} />
          <Text style={styles.sectionTitle}>Khám phá thêm</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => router.push('/search')} style={styles.discoveryLink}>
          <Text style={styles.documentLink}>Xem tất cả</Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.primary} />
        </Pressable>
      </View>
      {isLoading || error ? (
        <ApiFeedback loading={isLoading} error={error} onRetry={retry} />
      ) : (
        <FlatList
          horizontal
          data={products}
          keyExtractor={(entry) => entry.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.discoveryList}
          ListEmptyComponent={<Text style={styles.detailSubtitle}>Chưa có sản phẩm khác để khám phá.</Text>}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Xem ${item.name}`}
              onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.slug } })}
              style={({ pressed }) => [
                styles.discoveryCard,
                { width: horizontalCardWidth },
                pressed && styles.buttonPressed,
              ]}
            >
              {item.thumbnail ? (
                <Image
                  source={{ uri: item.thumbnail.url }}
                  accessibilityLabel={item.thumbnail.altText}
                  resizeMode="cover"
                  style={styles.discoveryImage}
                />
              ) : (
                <View style={[styles.discoveryImage, styles.vendorPlaceholder]}>
                  <Ionicons name="image-outline" size={28} color={COLORS.primary} />
                </View>
              )}
              <View style={styles.discoveryCardBody}>
                <Text style={styles.softTagText}>OCOP {item.ocopStarRating} ★</Text>
                <Text numberOfLines={2} style={styles.discoveryProductName}>
                  {item.name}
                </Text>
                <Text numberOfLines={1} style={styles.detailSubtitle}>
                  {item.origin?.provinceName ?? item.vendor.displayName}
                </Text>
                <Text style={styles.discoveryPrice}>{formatPrice(item.priceMinor, item.currencyCode)}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const productSlug = Array.isArray(id) ? id[0] : id;
  return <ProductDetailContent key={productSlug ?? ''} productSlug={productSlug} />;
}

function ProductDetailContent({ productSlug }: { productSlug: string | undefined }) {
  const router = useRouter();
  const { insets, viewportWidth: screenWidth } = useResponsiveLayout();
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  const requestVersion = useRef(0);
  const galleryRef = useRef<FlatList<PublicImage> | null>(null);
  const [product, setProduct] = useState<ProductDetail>();
  const [selectedVariantId, setSelectedVariantId] = useState<string>();
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedTab, setSelectedTab] = useState<DetailTab>('specifications');
  const [quantity, setQuantity] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();

  const loadProduct = useCallback(
    () =>
      productSlug
        ? getProductBySlug(productSlug)
        : Promise.reject<ProductDetail>(new ApiError('Không tìm thấy mã sản phẩm trong đường dẫn.')),
    [productSlug],
  );

  const applyProduct = useCallback((result: ProductDetail) => {
    setProduct(result);
    const defaultVariant = result.variants.find((variant) => variant.isDefault);
    setSelectedVariantId(defaultVariant?.id ?? result.variants[0]?.id);
    setActiveImageIndex(0);
    setLoadError(undefined);
  }, []);

  const handleLoadError = useCallback((error: unknown) => {
    setProduct(undefined);
    setLoadError(
      error instanceof ApiError
        ? error.message
        : error instanceof Error
          ? error.message
          : 'Không thể tải chi tiết sản phẩm. Vui lòng thử lại.',
    );
  }, []);

  useEffect(() => {
    let isActive = true;
    const version = ++requestVersion.current;

    loadProduct()
      .then((result) => {
        if (isActive && version === requestVersion.current) {
          applyProduct(result);
        }
      })
      .catch((error: unknown) => {
        if (isActive && version === requestVersion.current) {
          handleLoadError(error);
        }
      })
      .finally(() => {
        if (isActive && version === requestVersion.current) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
      requestVersion.current += 1;
    };
  }, [applyProduct, handleLoadError, loadProduct]);

  const images = product
    ? product.images.length > 0
      ? product.images
      : product.thumbnail
        ? [product.thumbnail]
        : []
    : [];
  const selectedVariant = product?.variants.find((variant) => variant.id === selectedVariantId);
  const displayPrice = selectedVariant?.priceMinor ?? product?.priceMinor;
  const displayCurrency = selectedVariant?.currencyCode ?? product?.currencyCode;
  const originalPrice = selectedVariant ? selectedVariant.originalPriceMinor : product?.originalPriceMinor;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/');
  };

  const handleGalleryScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const width = event.nativeEvent.layoutMeasurement.width;
    if (width > 0) {
      setActiveImageIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    }
  };

  const retryLoadProduct = () => {
    const version = ++requestVersion.current;
    setIsLoading(true);
    setLoadError(undefined);
    void loadProduct()
      .then((result) => {
        if (version === requestVersion.current) applyProduct(result);
      })
      .catch((error: unknown) => {
        if (version === requestVersion.current) handleLoadError(error);
      })
      .finally(() => {
        if (version === requestVersion.current) setIsLoading(false);
      });
  };

  if (isLoading) {
    return (
      <View style={[styles.centerState, { paddingTop: insets.top }]}>
        <ActivityIndicator color={COLORS.primary} size="large" />
        <Text style={styles.stateText}>Đang tải chi tiết sản phẩm...</Text>
      </View>
    );
  }

  if (loadError || !product) {
    return (
      <View style={[styles.centerState, { paddingTop: insets.top }]}>
        <Text accessibilityRole="alert" style={styles.errorText}>
          {loadError ?? 'Không tìm thấy sản phẩm.'}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={retryLoadProduct}
          style={({ pressed }) => [styles.retryButton, pressed && styles.buttonPressed]}
        >
          <Text style={styles.retryLabel}>Thử lại</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={handleBack} style={styles.backLink}>
          <Text style={styles.backLinkText}>Quay lại</Text>
        </Pressable>
      </View>
    );
  }

  const storyImage = images[0];

  return (
    <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={[styles.topBar, { height: 48 + insets.top, paddingTop: insets.top }]}>
        <Pressable
          accessibilityLabel="Quay lại"
          accessibilityRole="button"
          hitSlop={8}
          onPress={handleBack}
          style={styles.topBarButton}
        >
          <Ionicons color={COLORS.textPrimary} name="arrow-back" size={22} />
        </Pressable>
        <Image
          accessibilityLabel="OCOPify"
          resizeMode="contain"
          source={require('../../../assets/images/figma/logo_header.png')}
          style={styles.headerLogo}
        />
        <Pressable
          accessibilityLabel="Mở giỏ hàng"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => Alert.alert('Giỏ hàng', 'Giỏ hàng chưa được kết nối với máy chủ.')}
          style={styles.topBarButton}
        >
          <Ionicons color={COLORS.textPrimary} name="cart-outline" size={21} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: bottomBarHeight + SPACING.xxxl }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.gallery}>
          {images.length > 0 ? (
            <FlatList
              ref={galleryRef}
              key={`gallery-${screenWidth}`}
              initialScrollIndex={Math.min(activeImageIndex, images.length - 1)}
              getItemLayout={(_, index) => ({
                length: screenWidth,
                offset: index * screenWidth,
                index,
              })}
              style={{ height: screenWidth / 1.1, flexGrow: 0 }}
              data={images}
              horizontal
              keyExtractor={(image, index) => `${image.url}-${index}`}
              onMomentumScrollEnd={handleGalleryScroll}
              pagingEnabled
              renderItem={({ item, index }) => (
                <Image
                  accessibilityLabel={item.altText || `${product.name}, hình ${index + 1}`}
                  resizeMode="cover"
                  source={{ uri: item.url }}
                  style={[styles.heroImage, { width: screenWidth, height: screenWidth / 1.1 }]}
                />
              )}
              showsHorizontalScrollIndicator={false}
            />
          ) : (
            <View style={[styles.imagePlaceholder, { width: screenWidth, height: screenWidth / 1.1 }]}>
              <Ionicons color={COLORS.primary} name="image-outline" size={36} />
              <Text style={styles.imagePlaceholderText}>Chưa có hình ảnh sản phẩm</Text>
            </View>
          )}
          {images.length > 1 ? (
            <View style={styles.imageCounter}>
              <Text style={styles.imageCounterText}>
                {activeImageIndex + 1}/{images.length}
              </Text>
            </View>
          ) : null}
          {product.certification.documentUrl ? (
            <View style={styles.traceabilityBadge}>
              <Ionicons color={COLORS.primary} name="qr-code-outline" size={12} />
              <Text style={styles.traceabilityText}>Xem chứng nhận</Text>
            </View>
          ) : null}
        </View>

        {images.length > 1 ? (
          <FlatList
            contentContainerStyle={styles.thumbnailRow}
            data={images}
            horizontal
            keyExtractor={(image, index) => `${image.url}-thumbnail-${index}`}
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityLabel={`Xem hình ${index + 1}`}
                accessibilityRole="button"
                onPress={() => {
                  galleryRef.current?.scrollToOffset({
                    offset: index * screenWidth,
                    animated: true,
                  });
                  setActiveImageIndex(index);
                }}
                style={[styles.thumbnail, activeImageIndex === index && styles.thumbnailActive]}
              >
                <Image resizeMode="cover" source={{ uri: item.url }} style={styles.thumbnailImage} />
              </Pressable>
            )}
            showsHorizontalScrollIndicator={false}
          />
        ) : null}

        <View style={styles.summary}>
          <View style={styles.tagRow}>
            <View style={styles.softTag}>
              <Ionicons name="ribbon" color={COLORS.primary} size={14} />
              <Text style={styles.softTagText}>OCOP {product.ocopStarRating}★</Text>
            </View>
            {product.origin ? (
              <View style={styles.originBadge}>
                <Ionicons name="location-outline" color={COLORS.textMuted} size={14} />
                <Text style={styles.originEyebrow}>{product.origin.provinceName}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.productName}>{product.name}</Text>
          <View style={styles.ratingRow}>
            <Ionicons color={COLORS.goldStar} name="star" size={15} />
            <Text style={styles.ratingValue}>
              {product.ratingAverage === null ? 'Chưa có đánh giá' : product.ratingAverage.toFixed(1)}
            </Text>
            {product.ratingCount > 0 ? <Text style={styles.ratingCount}>({product.ratingCount} đánh giá)</Text> : null}
            {product.soldCount > 0 ? (
              <>
                <Text style={styles.ratingDivider}>·</Text>
                <Text style={styles.soldText}>Đã bán {product.soldCount}</Text>
              </>
            ) : null}
          </View>
          {product.summary.trim() ? (
            <Text numberOfLines={3} style={styles.summaryText}>
              {product.summary}
            </Text>
          ) : null}
          <View style={styles.pricePanel}>
            <View style={styles.pricePanelHeading}>
              <Text style={styles.priceCaption}>Giá sản phẩm</Text>
              <Text numberOfLines={1} style={styles.priceVariant}>
                {selectedVariant?.name ?? product.defaultVariantName}
              </Text>
            </View>
            <View style={styles.priceRow}>
              {displayPrice !== undefined && displayCurrency ? (
                <Text style={styles.price}>{formatPrice(displayPrice, displayCurrency)}</Text>
              ) : null}
              {typeof originalPrice === 'number' && displayPrice !== undefined && originalPrice > displayPrice ? (
                <>
                  <Text style={styles.originalPrice}>
                    {formatPrice(originalPrice, displayCurrency ?? product.currencyCode)}
                  </Text>
                  <View style={styles.discountBadge}>
                    <Text style={styles.discountLabel}>−{Math.round((1 - displayPrice / originalPrice) * 100)}%</Text>
                  </View>
                </>
              ) : null}
            </View>
          </View>
          {product.certification.documentUrl ? (
            <View style={styles.warrantyRow}>
              <Ionicons color={COLORS.primary} name="shield-checkmark-outline" size={13} />
              <Text style={styles.warrantyText}>Có hồ sơ chứng nhận OCOP</Text>
            </View>
          ) : null}
        </View>

        {product.variants.length > 0 ? (
          <View style={styles.variantSection}>
            <Text style={styles.sectionTitle}>Phân loại</Text>
            <View style={styles.variantRow}>
              {product.variants.map((variant) => {
                const isSelected = variant.id === selectedVariantId;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    key={variant.id}
                    onPress={() => setSelectedVariantId(variant.id)}
                    style={[styles.variantOption, isSelected && styles.variantOptionSelected]}
                  >
                    <View style={styles.variantDetails}>
                      <View style={styles.variantOptionHeading}>
                        <Text style={[styles.variantLabel, isSelected && styles.variantLabelSelected]}>
                          {variant.name}
                        </Text>
                        {isSelected ? <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} /> : null}
                      </View>
                      <Text style={[styles.variantPrice, isSelected && styles.variantLabelSelected]}>
                        {formatPrice(variant.priceMinor, variant.currencyCode)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.quantityRow}>
              <Text style={styles.sectionTitle}>Số lượng</Text>
              <View style={styles.quantityControl}>
                <Pressable
                  accessibilityLabel="Giảm số lượng"
                  accessibilityRole="button"
                  disabled={quantity <= 1}
                  onPress={() => setQuantity((previous) => Math.max(1, previous - 1))}
                  style={styles.quantityButton}
                >
                  <Ionicons color={COLORS.textPrimary} name="remove" size={16} />
                </Pressable>
                <Text style={styles.quantityValue}>{quantity}</Text>
                <Pressable
                  accessibilityLabel="Tăng số lượng"
                  accessibilityRole="button"
                  onPress={() => setQuantity((previous) => previous + 1)}
                  style={styles.quantityButton}
                >
                  <Ionicons color={COLORS.textPrimary} name="add" size={16} />
                </Pressable>
              </View>
              {selectedVariant ? (
                <Text style={styles.stockLabel}>Còn {selectedVariant.stockQuantity} sản phẩm</Text>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.vendorCard}>
          <View style={styles.vendorInfoRow}>
            <View style={[styles.vendorAvatar, styles.vendorPlaceholder]}>
              <Ionicons name="storefront-outline" color={COLORS.primary} size={24} />
            </View>
            <View style={styles.vendorDetails}>
              <Text style={styles.vendorName}>{product.vendor.displayName}</Text>
              <View style={styles.vendorMeta}>
                <Ionicons color={COLORS.textMuted} name="location-outline" size={12} />
                <Text style={styles.originText}>{product.origin?.provinceName ?? 'Hợp tác xã OCOP'}</Text>
              </View>
            </View>
          </View>
          <View style={styles.vendorBadges}>
            <View style={styles.vendorCertification}>
              <Ionicons name="ribbon-outline" color={COLORS.primary} size={15} />
              <Text style={styles.vendorRating}>OCOP {product.ocopStarRating} sao</Text>
            </View>
            <Text numberOfLines={1} style={styles.vendorCategory}>
              {product.category.name}
            </Text>
          </View>
          <View style={styles.vendorActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/vendor/[id]', params: { id: product.vendor.id } })}
              style={({ pressed }) => [styles.vendorButton, pressed && styles.buttonPressed]}
            >
              <Ionicons name="storefront-outline" size={17} color={COLORS.primary} />
              <Text style={styles.vendorButtonLabel}>Xem gian hàng</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                Alert.alert('Tư vấn trực tiếp', 'Tính năng tư vấn trực tiếp chưa được kết nối với máy chủ.')
              }
              style={({ pressed }) => [styles.contactButton, pressed && styles.buttonPressed]}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={17} color={COLORS.primary} />
              <Text style={styles.contactButtonLabel}>Tư vấn</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.tabs}>
          {(
            [
              ['specifications', 'Thông tin'],
              ['story', 'Câu chuyện'],
              ['reviews', `Đánh giá (${product.ratingCount})`],
            ] as const
          ).map(([tab, label]) => {
            const isSelected = selectedTab === tab;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                key={tab}
                onPress={() => setSelectedTab(tab)}
                style={[styles.tab, isSelected && styles.tabSelected]}
              >
                <Text style={[styles.tabLabel, isSelected && styles.tabLabelSelected]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {selectedTab === 'specifications' ? (
          <View style={styles.detailsContent}>
            <View style={styles.detailHeading}>
              <Text style={styles.sectionTitle}>Thông tin sản phẩm</Text>
              <Text style={styles.detailSubtitle}>Thông tin sản phẩm và chứng nhận OCOP</Text>
            </View>
            <View style={styles.descriptionCard}>
              <Text style={styles.sectionTitle}>Mô tả sản phẩm</Text>
              <Text style={styles.bodyText}>{product.description}</Text>
            </View>
            <View style={styles.specificationCard}>
              <SpecificationRow label="Tên sản phẩm" value={product.name} />
              <SpecificationRow label="Danh mục" value={product.category.name} />
              <SpecificationRow
                label="Vùng nguyên liệu"
                value={
                  product.origin
                    ? `${product.origin.provinceName} · ${product.origin.regionName}`
                    : 'Thông tin vùng nguyên liệu chưa được cung cấp'
                }
              />
              <SpecificationRow label="Phân loại" value={selectedVariant?.name ?? product.defaultVariantName} />
              <SpecificationRow label="Chứng nhận OCOP" value={`OCOP ${product.certification.starRating} Sao`} />
              <SpecificationRow label="Số chứng nhận" value={product.certification.certificateNumber} />
              <SpecificationRow label="Cơ quan cấp" value={product.certification.issuingAuthority} />
              <SpecificationRow
                label="Thời hạn chứng nhận"
                value={`${product.certification.issuedAt} – ${product.certification.expiresAt}`}
                isLast
              />
            </View>
            {product.certification.documentUrl ? (
              <Pressable
                accessibilityRole="link"
                onPress={() =>
                  Alert.alert('Chứng nhận OCOP', `Tài liệu chứng nhận: ${product.certification.documentUrl}`)
                }
                style={({ pressed }) => [styles.documentButton, pressed && styles.buttonPressed]}
              >
                <Ionicons color={COLORS.primary} name="search-outline" size={15} />
                <Text style={styles.documentLink}>Xem giấy chứng nhận</Text>
              </Pressable>
            ) : null}
          </View>
        ) : selectedTab === 'story' ? (
          <View style={styles.storyContent}>
            <Text style={styles.storyEyebrow}>CÂU CHUYỆN SẢN PHẨM</Text>
            <Text style={styles.storyTitle}>{product.name}</Text>
            {storyImage ? (
              <View style={styles.storyImageCard}>
                <Image
                  accessibilityLabel={storyImage.altText || product.name}
                  resizeMode="cover"
                  source={{ uri: storyImage.url }}
                  style={styles.storyImage}
                />
                <View style={styles.storyImageCaption}>
                  <Text style={styles.storyCaptionText}>{product.origin?.provinceName ?? product.category.name}</Text>
                  <View style={styles.storyCaptionDot} />
                  <Text style={styles.storyCaptionHighlight}>Sản phẩm OCOP</Text>
                </View>
                <Text style={styles.storyImageDescription}>{product.summary}</Text>
              </View>
            ) : null}
            <View style={styles.storyTextBlock}>
              <Text style={styles.storyBody}>{product.description}</Text>
            </View>
            <View style={styles.storyOriginCard}>
              <Ionicons color={COLORS.primary} name="leaf-outline" size={18} />
              <View style={styles.storyOriginContent}>
                <Text style={styles.storyOriginLabel}>SẢN PHẨM OCOP</Text>
                <Text style={styles.storyOriginText}>
                  {product.origin
                    ? `${product.category.name} từ ${product.origin.provinceName}, ${product.origin.regionName}.`
                    : `${product.category.name} · ${product.vendor.displayName}.`}
                </Text>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.reviewContent}>
            <View style={styles.reviewHeading}>
              <Text style={styles.sectionTitle}>Đánh giá sản phẩm</Text>
              <Text style={styles.detailSubtitle}>{product.ratingCount} đánh giá từ khách hàng</Text>
            </View>
            {product.ratingCount > 0 ? (
              <>
                <View style={styles.reviewSummary}>
                  <View style={styles.reviewScoreBlock}>
                    <Text style={styles.reviewScore}>
                      {product.ratingAverage === null ? '—' : product.ratingAverage.toFixed(1)}
                    </Text>
                    <Text style={styles.reviewOutOf}>trên 5</Text>
                    <View style={styles.starsRow}>
                      {Array.from({ length: 5 }, (_, index) => (
                        <Ionicons
                          color={COLORS.flashSaleOrange}
                          key={index}
                          name={
                            product.ratingAverage !== null && index + 1 <= product.ratingAverage
                              ? 'star'
                              : product.ratingAverage !== null && index + 0.5 <= product.ratingAverage
                                ? 'star-half'
                                : 'star-outline'
                          }
                          size={15}
                        />
                      ))}
                    </View>
                  </View>
                  <View style={styles.reviewSummaryDivider} />
                  <View style={styles.reviewSummaryDetails}>
                    <Text style={styles.reviewTotal}>{product.ratingCount}</Text>
                    <Text style={styles.reviewCount}>đánh giá</Text>
                  </View>
                </View>
                <View style={styles.reviewNotice}>
                  <Ionicons color={COLORS.primary} name="information-circle-outline" size={19} />
                  <Text style={styles.reviewNoticeText}>
                    Điểm tổng hợp từ {product.ratingCount} đánh giá. Nhận xét chi tiết hiện chưa có.
                  </Text>
                </View>
              </>
            ) : (
              <View style={styles.noReviews}>
                <Ionicons color={COLORS.textMuted} name="chatbubble-ellipses-outline" size={24} />
                <Text style={styles.noReviewsTitle}>Chưa có đánh giá</Text>
                <Text style={styles.noReviewsText}>Hãy quay lại sau để xem nhận xét từ khách hàng.</Text>
              </View>
            )}
          </View>
        )}
        <ProductDiscovery currentId={product.id} />
      </ScrollView>

      <View
        onLayout={(event) => setBottomBarHeight(event.nativeEvent.layout.height)}
        style={[
          styles.bottomBar,
          {
            left: insets.left,
            right: insets.right,
            paddingBottom: Math.max(insets.bottom, SPACING.md),
          },
        ]}
      >
        <Pressable
          accessibilityLabel="Thêm sản phẩm vào giỏ hàng"
          accessibilityRole="button"
          onPress={() => Alert.alert('Giỏ hàng', 'Giỏ hàng chưa được kết nối với máy chủ.')}
          style={({ pressed }) => [styles.addButton, pressed && styles.buttonPressed]}
        >
          <Ionicons color={COLORS.primary} name="cart-outline" size={18} />
          <Text style={styles.addButtonLabel}>Thêm vào giỏ</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Mua sản phẩm ngay"
          accessibilityRole="button"
          onPress={() => Alert.alert('Mua ngay', 'Thanh toán chưa được kết nối với máy chủ.')}
          style={({ pressed }) => [styles.buyButton, pressed && styles.buttonPressed]}
        >
          <Text style={styles.buyButtonLabel}>Mua ngay</Text>
          <Ionicons name="arrow-forward" size={18} color={COLORS.surface} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  discountBadge: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  discountLabel: { color: COLORS.surface, fontSize: FONT_SIZE.base, fontWeight: '700' },
  originBadge: { flexDirection: 'row', alignItems: 'center', gap: SPACING.xs },
  summaryText: { color: COLORS.textMuted, fontSize: FONT_SIZE.lg, lineHeight: 22 },
  pricePanel: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pricePanelHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    justifyContent: 'space-between',
  },
  priceCaption: { color: COLORS.textMuted, fontSize: FONT_SIZE.base },
  priceVariant: {
    flexShrink: 1,
    textAlign: 'right',
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: SPACING.lg },
  variantOptionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  vendorBadges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.md },
  vendorCertification: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.sm,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  vendorCategory: { flexShrink: 1, color: COLORS.textMuted, fontSize: FONT_SIZE.base },
  vendorActions: { flexDirection: 'row', gap: SPACING.md },
  discoverySection: { marginTop: SPACING.xxxl, gap: SPACING.lg },
  discoveryHeading: {
    paddingHorizontal: SPACING.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  discoveryTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  discoveryLink: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  discoveryList: { paddingHorizontal: SPACING.xl, gap: SPACING.lg },
  discoveryCard: {
    width: 168,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
  },
  discoveryImage: { width: '100%', aspectRatio: 1.12, backgroundColor: COLORS.mintContainer },
  discoveryCardBody: { padding: SPACING.lg, gap: SPACING.sm },
  discoveryProductName: {
    fontSize: FONT_SIZE.lg,
    color: COLORS.textPrimary,
    fontWeight: '600',
    lineHeight: 20,
    minHeight: 40,
  },
  discoveryPrice: {
    fontSize: FONT_SIZE.xl,
    color: COLORS.primary,
    fontWeight: '700',
    lineHeight: 24,
  },
  screen: {
    backgroundColor: COLORS.background,
    flex: 1,
  },
  centerState: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    flex: 1,
    gap: SPACING.lg,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xxxl,
  },
  stateText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xl,
  },
  errorText: {
    color: COLORS.error,
    fontSize: FONT_SIZE.xl,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  retryLabel: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  backLink: {
    padding: SPACING.md,
  },
  backLinkText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '600',
  },
  topBar: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
  },
  topBarButton: {
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  headerLogo: {
    height: 38,
    width: 120,
  },
  content: {
    paddingBottom: SPACING.xl,
  },
  gallery: {
    overflow: 'hidden',
    position: 'relative',
  },
  heroImage: {
    aspectRatio: 1.1,
    backgroundColor: COLORS.mintContainer,
  },
  imagePlaceholder: {
    alignItems: 'center',
    aspectRatio: 1.1,
    backgroundColor: COLORS.mintContainer,
    gap: SPACING.md,
    justifyContent: 'center',
  },
  imagePlaceholderText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.lg,
  },
  imageCounter: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    bottom: SPACING.xl,
    left: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    position: 'absolute',
  },
  imageCounterText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  traceabilityBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    bottom: SPACING.xl,
    flexDirection: 'row',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    position: 'absolute',
    right: SPACING.xl,
  },
  traceabilityText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  thumbnailRow: {
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.surface,
  },
  thumbnail: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    height: 60,
    overflow: 'hidden',
    width: 60,
  },
  thumbnailActive: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  thumbnailImage: {
    height: '100%',
    width: '100%',
  },
  summary: {
    gap: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xxxl,
    backgroundColor: COLORS.surface,
  },
  originEyebrow: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
  },
  tagRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.md,
    flexWrap: 'wrap',
  },
  softTag: {
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  softTagText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  productName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
    lineHeight: 30,
  },
  ratingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  ratingValue: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  ratingCount: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.lg,
  },
  ratingDivider: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.lg,
  },
  soldText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.lg,
  },
  price: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xxxl,
    fontWeight: '700',
    lineHeight: 34,
    letterSpacing: -0.5,
  },
  originalPrice: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.lg,
    textDecorationLine: 'line-through',
  },
  warrantyRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.md,
  },
  warrantyText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
    flexShrink: 1,
  },
  variantSection: {
    gap: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xl,
    backgroundColor: COLORS.surface,
    marginTop: SPACING.md,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    lineHeight: 24,
  },
  variantRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    flexWrap: 'wrap',
  },
  variantOption: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 56,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    minWidth: '44%',
    maxWidth: '100%',
    flexGrow: 1,
  },
  variantOptionSelected: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
    borderWidth: 1,
  },
  variantDetails: {
    gap: SPACING.xs,
  },
  variantLabel: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.lg,
    fontWeight: '600',
    lineHeight: 20,
    flexShrink: 1,
  },
  variantLabelSelected: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  variantPrice: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    lineHeight: 24,
  },
  stockLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
  },
  quantityRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.lg,
    minHeight: 44,
    flexWrap: 'wrap',
    borderTopColor: COLORS.divider,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACING.lg,
    marginTop: SPACING.xs,
  },
  quantityControl: {
    alignItems: 'center',
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',

    minHeight: 44,
  },
  quantityButton: {
    alignItems: 'center',
    height: 44,
    justifyContent: 'center',
    width: 40,
  },
  quantityValue: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    minWidth: 32,
    textAlign: 'center',
  },
  vendorCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 0,
    borderWidth: 0,
    marginHorizontal: 0,
    marginTop: SPACING.md,
    padding: SPACING.xl,
    gap: SPACING.lg,
    borderBottomColor: COLORS.divider,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  vendorInfoRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.lg,
  },
  vendorPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.mintContainer,
  },
  vendorAvatar: {
    borderRadius: RADIUS.xxl,
    height: 52,
    width: 52,
  },
  vendorDetails: {
    flex: 1,
    minWidth: 0,
  },
  vendorName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    lineHeight: 22,
  },
  vendorMeta: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
  },
  originText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    flexShrink: 1,
  },
  vendorRating: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    lineHeight: 20,
  },
  vendorButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.xl,
    flexDirection: 'row',
    gap: SPACING.sm,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: SPACING.sm,
    flex: 1,
  },
  vendorButtonLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  contactButton: {
    alignItems: 'center',
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    justifyContent: 'center',
    minHeight: 44,
    flex: 1,
  },
  contactButtonLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '600',
  },
  tabs: {
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.xs,
    marginHorizontal: SPACING.xl,
    borderRadius: RADIUS.xl,
  },
  tab: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
  },
  tabSelected: {
    borderBottomColor: COLORS.primary,
    borderBottomWidth: 0,
    backgroundColor: COLORS.primary,
  },
  tabLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    textAlign: 'center',
    lineHeight: 18,
  },
  tabLabelSelected: {
    color: COLORS.surface,
    fontWeight: '700',
  },
  detailsContent: {
    gap: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    marginHorizontal: SPACING.xl,
    marginTop: SPACING.lg,
    paddingBottom: SPACING.xl,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xxl,
  },
  detailHeading: {
    gap: SPACING.xs,
  },
  detailSubtitle: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
  },
  storyContent: {
    gap: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xl,
    marginHorizontal: SPACING.xl,
    marginTop: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xxl,
  },
  storyEyebrow: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    letterSpacing: 1,
  },
  storyTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
    lineHeight: 30,
  },
  storyImageCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  storyImage: {
    aspectRatio: 1.45,
    backgroundColor: COLORS.mintContainer,
    width: '100%',
  },
  storyImageCaption: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
  },
  storyCaptionText: {
    color: COLORS.textMuted,
    flexShrink: 1,
    fontSize: FONT_SIZE.base,
  },
  storyCaptionDot: {
    backgroundColor: COLORS.textMuted,
    borderRadius: RADIUS.full,
    height: 3,
    width: 3,
  },
  storyCaptionHighlight: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  storyImageDescription: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '600',
    lineHeight: 24,
    padding: SPACING.md,
    paddingTop: SPACING.xs,
  },
  storyTextBlock: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  storyBody: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.xl,
    lineHeight: 24,
  },
  storyOriginCard: {
    alignItems: 'flex-start',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  storyOriginContent: {
    flex: 1,
    gap: SPACING.xs,
  },
  storyOriginLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  storyOriginText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    lineHeight: 20,
  },
  reviewContent: {
    gap: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.xl,
    marginHorizontal: SPACING.xl,
    marginTop: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xxl,
  },
  reviewHeading: {
    gap: SPACING.xs,
  },
  reviewSummary: {
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.xl,
    flexDirection: 'row',
    justifyContent: 'center',
    padding: SPACING.xl,
    paddingVertical: SPACING.xxxl,
  },
  reviewScoreBlock: {
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  reviewScore: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxxl,
    fontWeight: '700',
    lineHeight: 34,
  },
  reviewOutOf: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
  },
  reviewSummaryDivider: {
    backgroundColor: COLORS.border,
    height: 76,
    width: StyleSheet.hairlineWidth,
  },
  reviewSummaryDetails: {
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  reviewTotal: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  reviewCount: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  reviewNotice: {
    alignItems: 'flex-start',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.xl,
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  reviewNoticeText: {
    color: COLORS.textBody,
    flex: 1,
    fontSize: FONT_SIZE.base,
    lineHeight: 21,
  },
  noReviews: {
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xl,
  },
  noReviewsTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  noReviewsText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.lg,
    lineHeight: 20,
    textAlign: 'center',
  },
  specificationCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 0,
    borderWidth: 0,
    overflow: 'hidden',
    paddingHorizontal: 0,
  },
  specificationRow: {
    borderBottomColor: COLORS.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: SPACING.lg,
    paddingVertical: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  specificationRowLast: {
    borderBottomWidth: 0,
  },
  specificationLabel: {
    flexShrink: 1,
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    width: '35%',
    lineHeight: 21,
  },
  specificationValue: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    lineHeight: 21,
    flex: 1,
  },
  documentButton: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    justifyContent: 'center',
    minHeight: 44,
  },
  descriptionCard: {
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.xl,
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  bodyText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.lg,
    lineHeight: 23,
  },
  documentLink: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
  },
  addButton: {
    alignItems: 'center',
    borderColor: COLORS.primary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flex: 1,
    flexDirection: 'row',
    gap: SPACING.xs,
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
    minHeight: 48,
    paddingVertical: SPACING.lg,
  },
  addButtonLabel: {
    flexShrink: 1,
    color: COLORS.primary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    textAlign: 'center',
  },
  buyButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    flex: 1.1,
    justifyContent: 'center',
    minHeight: 48,
    paddingVertical: SPACING.lg,
    flexDirection: 'row',
    gap: SPACING.md,
  },
  buyButtonLabel: {
    flexShrink: 1,
    textAlign: 'center',
    color: COLORS.surface,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  buttonPressed: {
    opacity: 0.86,
  },
});
```

## src/features/products/product-detail-demo-screen.tsx

```tsx
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ImageSourcePropType, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';

import {
  DEMO_RELATED_PRODUCTS,
  DEMO_REVIEWS,
  DETAIL_IMAGES,
  PRODUCT_DETAIL_DEMO,
} from '@/features/products/product-detail.mock';
import type { DemoReview } from '@/features/products/product-detail.mock';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type DetailTab = 'specifications' | 'story' | 'reviews';
type ReviewFilter = 'all' | 5 | 4 | 3 | 2 | 1;
const REVIEW_FILTERS: ReviewFilter[] = ['all', 5, 4, 3, 2, 1];
const TABS: { id: DetailTab; label: string }[] = [
  { id: 'specifications', label: 'Thông số &\nATTP' },
  { id: 'story', label: 'Câu chuyện\nOCOP' },
  { id: 'reviews', label: `Đánh giá\n(${DEMO_REVIEWS.length})` },
];
const DEMO_NOTICE = 'Đây là dữ liệu mẫu để xem trước giao diện, chưa tạo giao dịch thực tế.';

function money(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)}₫`;
}

function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  return (
    <View style={styles.stars} accessibilityLabel={`${rating} trên 5 sao`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Ionicons
          key={index}
          name={index + 1 <= rating ? 'star' : index + 0.5 <= rating ? 'star-half' : 'star-outline'}
          color={COLORS.goldStar}
          size={size}
        />
      ))}
    </View>
  );
}

function DemoDocument({ kind }: { kind: 'certificate' | 'analysis' }) {
  return (
    <View style={styles.documentPage}>
      <Text style={styles.documentWatermark}>MẪU</Text>
      <View style={styles.documentRule} />
      <Ionicons name={kind === 'certificate' ? 'ribbon-outline' : 'flask-outline'} size={26} color={COLORS.primary} />
      <Text style={styles.documentTitle}>
        {kind === 'certificate' ? 'CHỨNG NHẬN\nSẢN PHẨM OCOP' : 'PHIẾU KẾT QUẢ\nKIỂM NGHIỆM'}
      </Text>
      <Text style={styles.documentSmall}>BẢN MINH HỌA GIAO DIỆN</Text>
      <Text style={styles.documentProduct}>TRÀ SHAN TUYẾT\nSUỐI GIÀNG</Text>
      {['Tên sản phẩm', 'Đơn vị sản xuất', 'Chỉ tiêu chất lượng', 'Kết quả đánh giá'].map((label) => (
        <View key={label} style={styles.documentTableRow}>
          <Text style={styles.documentTableLabel}>{label}</Text>
          <View style={styles.documentTableLine} />
        </View>
      ))}
      <View style={styles.documentStamp}>
        <Text style={styles.documentStampText}>DỮ LIỆU\nMẪU</Text>
      </View>
      <Text style={styles.documentSmall}>Không có giá trị chứng nhận</Text>
    </View>
  );
}

function Specifications({ onCertificate }: { onCertificate: () => void }) {
  return (
    <View style={styles.tabContent}>
      <View style={styles.sectionIntro}>
        <Text style={styles.sectionTitle}>Thông số & Giấy chứng nhận ATTP</Text>
        <Text style={styles.muted}>Bảng chỉ tiêu kỹ thuật & Chất lượng cảm quan</Text>
      </View>
      <View style={styles.specificationTable}>
        {PRODUCT_DETAIL_DEMO.specifications.map((entry, index) => (
          <View key={entry.label} style={[styles.specificationRow, index % 2 === 0 && styles.specificationStriped]}>
            <Text style={styles.specificationLabel}>{entry.label}</Text>
            <Text style={[styles.body, 'isHighlighted' in entry && entry.isHighlighted && styles.highlightText]}>
              {entry.value}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.certificateCard}>
        <Text style={styles.sectionTitle}>Chứng nhận & Giám định</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Xem hồ sơ chứng nhận mẫu"
          onPress={onCertificate}
          style={styles.documentPair}
        >
          <DemoDocument kind="certificate" />
          <DemoDocument kind="analysis" />
        </Pressable>
        <Text style={styles.strongLabel}>Phiếu kiểm nghiệm · Bản minh họa</Text>
        <Text style={styles.highlightText}>Hồ sơ chất lượng mẫu cho sản phẩm OCOP</Text>
        <Pressable accessibilityRole="button" onPress={onCertificate} style={styles.certificateButton}>
          <Ionicons name="search-outline" size={17} color={COLORS.primary} />
          <Text style={styles.greenButtonLabel}>Xem giấy chứng nhận</Text>
        </Pressable>
      </View>
      <View style={styles.sectionIntro}>
        <Text style={styles.sectionTitle}>Hướng dẫn pha trà chuẩn nghệ nhân vùng cao</Text>
        {PRODUCT_DETAIL_DEMO.brewing.map((step, index) => (
          <View key={step.title} style={styles.brewingStep}>
            <View style={styles.stepNumber}>
              <Text style={styles.highlightText}>{index + 1}</Text>
            </View>
            <View style={styles.flexContent}>
              <Text style={styles.strongLabel}>{step.title}</Text>
              <Text style={styles.mutedBody}>{step.body}</Text>
            </View>
          </View>
        ))}
      </View>
      <View style={styles.storageCard}>
        <Text style={styles.strongLabel}>Bảo quản trà</Text>
        <Text style={styles.mutedBody}>{PRODUCT_DETAIL_DEMO.storage}</Text>
        <Text style={styles.muted}>Xem ngày đóng gói và hạn sử dụng trên đáy hộp thiếc.</Text>
      </View>
    </View>
  );
}

function Story() {
  const [opening, craft, journey] = PRODUCT_DETAIL_DEMO.story;
  return (
    <View style={styles.tabContent}>
      <Text style={styles.eyebrow}>CÂU CHUYỆN TERROIR</Text>
      <Text style={styles.storyTitle}>{opening?.title}</Text>
      <View style={styles.storyPhotoCard}>
        <View style={styles.storyImageFrame}>
          <Image
            source={DETAIL_IMAGES.harvest}
            resizeMode="cover"
            style={styles.framedImage}
            accessibilityLabel="Thu hái chè thủ công trên đồi chè"
          />
        </View>
        <View style={styles.storyPhotoCaption}>
          <Text style={styles.muted}>Suối Giàng, Yên Bái</Text>
          <Text style={styles.highlightText}>• Thu hoạch thủ công</Text>
        </View>
        <Text style={styles.storyCaption}>
          Búp chè được hái vào sáng sớm, khi sương chưa tan, để giữ trọn tinh chất.
        </Text>
      </View>
      {opening?.paragraphs.map((paragraph) => (
        <Text key={paragraph} style={styles.storyBody}>
          {paragraph}
        </Text>
      ))}
      <Text style={styles.sectionTitle}>{craft?.title}</Text>
      {craft?.paragraphs.map((paragraph) => (
        <Text key={paragraph} style={styles.storyBody}>
          {paragraph}
        </Text>
      ))}
      <View style={styles.tastingCard}>
        <Text style={styles.eyebrow}>HƯƠNG VỊ SUỐI GIÀNG</Text>
        <Text style={styles.storyBody}>{PRODUCT_DETAIL_DEMO.tastingNote}</Text>
      </View>
      <Text style={styles.sectionTitle}>{journey?.title}</Text>
      {journey?.paragraphs.map((paragraph) => (
        <Text key={paragraph} style={styles.storyBody}>
          {paragraph}
        </Text>
      ))}
    </View>
  );
}

function ReviewCard({ review, onImage }: { review: DemoReview; onImage: (source: ImageSourcePropType) => void }) {
  return (
    <View style={styles.reviewCard}>
      <View style={styles.reviewIdentity}>
        <View style={styles.reviewAvatar}>
          <Text style={styles.reviewInitials}>{review.initials}</Text>
        </View>
        <View style={styles.flexContent}>
          <Text style={styles.strongLabel}>{review.name}</Text>
          <View style={styles.inlineRow}>
            <Ionicons name="checkmark-circle" color={COLORS.primary} size={13} />
            <Text style={styles.verifiedText}>Đã mua hàng · Đánh giá mẫu</Text>
          </View>
          <Stars rating={review.stars} size={15} />
        </View>
      </View>
      <Text style={styles.reviewDate}>
        {review.date} | Phân loại hàng: {review.variant}
      </Text>
      <Text style={styles.storyBody}>{review.body}</Text>
      <FlatList
        horizontal
        data={review.images}
        keyExtractor={(_, index) => `${review.id}-${index}`}
        contentContainerStyle={styles.reviewMediaList}
        showsHorizontalScrollIndicator={false}
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Xem ảnh đánh giá ${index + 1}`}
            onPress={() => onImage(item)}
          >
            <Image source={item} resizeMode="cover" style={styles.reviewMedia} />
          </Pressable>
        )}
      />
    </View>
  );
}

function ReviewFilters({ active, onChange }: { active: ReviewFilter; onChange: (filter: ReviewFilter) => void }) {
  return (
    <View style={styles.reviewFilters}>
      {REVIEW_FILTERS.map((filter) => (
        <Pressable
          key={filter}
          accessibilityRole="button"
          accessibilityState={{ selected: filter === active }}
          onPress={() => onChange(filter)}
          style={[styles.reviewFilter, active === filter && styles.reviewFilterActive]}
        >
          <Text style={[styles.reviewFilterLabel, active === filter && styles.highlightText]}>
            {filter === 'all'
              ? 'Tất cả'
              : `${filter} Sao (${DEMO_REVIEWS.filter((entry) => entry.stars === filter).length})`}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function Reviews({ onImage }: { onImage: (source: ImageSourcePropType) => void }) {
  const { insets, isCompact } = useResponsiveLayout();
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [isAllVisible, setIsAllVisible] = useState(false);
  const [expandedImage, setExpandedImage] = useState<ImageSourcePropType | null>(null);
  const reviews = DEMO_REVIEWS.filter((entry) => filter === 'all' || entry.stars === filter);
  const preview = reviews.slice(0, 2);
  return (
    <View style={styles.tabContent}>
      <Text style={styles.sectionTitle}>Đánh giá sản phẩm</Text>
      <Text style={styles.muted}>{DEMO_REVIEWS.length} đánh giá từ khách hàng · Dữ liệu mẫu</Text>
      <View style={[styles.reviewSummary, isCompact && styles.stackedReview]}>
        <View style={styles.reviewScoreColumn}>
          <View style={styles.reviewScoreRow}>
            <Text style={styles.reviewScore}>{PRODUCT_DETAIL_DEMO.rating}</Text>
            <Text style={styles.reviewDate}>trên 5</Text>
          </View>
          <Stars rating={PRODUCT_DETAIL_DEMO.rating} size={14} />
        </View>
        <ReviewFilters active={filter} onChange={setFilter} />
      </View>
      {preview.map((review) => (
        <ReviewCard key={review.id} review={review} onImage={onImage} />
      ))}
      {preview.length === 0 ? <Text style={styles.mutedBody}>Chưa có đánh giá phù hợp với bộ lọc này.</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => setIsAllVisible(true)} style={styles.fullWidthButton}>
        <Text style={styles.greenButtonLabel}>Xem tất cả {reviews.length} đánh giá</Text>
      </Pressable>
      <Modal
        visible={isAllVisible}
        animationType="slide"
        onRequestClose={() => (expandedImage !== null ? setExpandedImage(null) : setIsAllVisible(false))}
      >
        <View
          style={[
            styles.modalScreen,
            {
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.sectionTitle}>Đánh giá mẫu ({reviews.length})</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng đánh giá"
              onPress={() => setIsAllVisible(false)}
              style={styles.iconButton}
            >
              <Ionicons name="close" size={24} color={COLORS.textPrimary} />
            </Pressable>
          </View>
          <FlatList
            data={reviews}
            keyExtractor={(review) => review.id}
            contentContainerStyle={styles.modalList}
            ListHeaderComponent={<ReviewFilters active={filter} onChange={setFilter} />}
            renderItem={({ item }) => <ReviewCard review={item} onImage={setExpandedImage} />}
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            windowSize={5}
          />
          {expandedImage !== null ? (
            <View style={[styles.reviewImageOverlay, { top: insets.top, bottom: insets.bottom }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Quay lại danh sách đánh giá"
                onPress={() => setExpandedImage(null)}
                style={styles.iconButton}
              >
                <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
              </Pressable>
              <View style={styles.previewFrame}>
                <Image source={expandedImage} resizeMode="contain" style={styles.framedImage} />
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

export function ProductDetailDemoScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const { insets, viewportWidth: width, fontScale, horizontalCardWidth } = useResponsiveLayout();
  const galleryWidth = width - SPACING.xl * 2;
  const galleryHeight = galleryWidth / 1.05;
  const gallery = useRef<FlatList<(typeof PRODUCT_DETAIL_DEMO.gallery)[number]>>(null);
  const [imageIndex, setImageIndex] = useState(0);
  const [variantId, setVariantId] = useState('tin-200');
  const [quantity, setQuantity] = useState(1);
  const [tab, setTab] = useState<DetailTab>('specifications');
  const [barHeight, setBarHeight] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  const [isCertificateVisible, setIsCertificateVisible] = useState(false);
  const [previewImage, setPreviewImage] = useState<ImageSourcePropType | null>(null);
  const variant =
    PRODUCT_DETAIL_DEMO.variants.find((entry) => entry.id === variantId) ?? PRODUCT_DETAIL_DEMO.variants[1];
  const variantPrice = variant?.price ?? 289000;
  const image = PRODUCT_DETAIL_DEMO.gallery[imageIndex];
  const addToCart = (name: string, amount = quantity) => {
    setCartCount((previous) => previous + amount);
    Alert.alert('Đã thêm vào giỏ mẫu', `${amount} × ${name}\n\n${DEMO_NOTICE}`);
  };
  const closeImage = () => setPreviewImage(null);
  const onGalleryScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const pageWidth = event.nativeEvent.layoutMeasurement.width;
    if (pageWidth > 0)
      setImageIndex(
        Math.max(
          0,
          Math.min(PRODUCT_DETAIL_DEMO.gallery.length - 1, Math.round(event.nativeEvent.contentOffset.x / pageWidth)),
        ),
      );
  };

  return (
    <View style={[styles.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={[styles.header, { paddingTop: insets.top, minHeight: 56 + insets.top }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
        </Pressable>
        <Image
          source={require('../../../assets/images/figma/logo_header.png')}
          resizeMode="contain"
          accessibilityLabel="OCOPify"
          style={styles.logo}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Giỏ hàng mẫu, ${cartCount} sản phẩm`}
          onPress={() => Alert.alert('Giỏ hàng mẫu', `${cartCount} sản phẩm trong giỏ mẫu.\n\n${DEMO_NOTICE}`)}
          style={styles.iconButton}
        >
          <Ionicons name="cart-outline" size={24} color={COLORS.textPrimary} />
          {cartCount > 0 ? (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeLabel}>{cartCount > 99 ? '99+' : cartCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={{ paddingBottom: barHeight + SPACING.xl }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.gallerySection}>
          <View style={[styles.galleryFrame, { height: galleryHeight }]}>
            <FlatList
              ref={gallery}
              key={`gallery-${galleryWidth}`}
              initialScrollIndex={imageIndex}
              style={[styles.galleryList, { height: galleryHeight }]}
              horizontal
              pagingEnabled
              data={PRODUCT_DETAIL_DEMO.gallery}
              keyExtractor={(entry) => entry.id}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={onGalleryScroll}
              getItemLayout={(_, index) => ({
                length: galleryWidth,
                offset: galleryWidth * index,
                index,
              })}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Phóng to ${item.label}`}
                  onPress={() => setPreviewImage(item.source)}
                  style={[styles.galleryPage, { width: galleryWidth, height: galleryHeight }]}
                >
                  <Image source={item.source} resizeMode="cover" style={styles.framedImage} />
                </Pressable>
              )}
            />
            <View pointerEvents="none" style={styles.nationalBadge}>
              <Ionicons name="star" size={14} color={COLORS.flashSaleDark} />
              <Text style={styles.nationalBadgeLabel}>OCOP 5★</Text>
              <Text style={styles.nationalBadgeLabel}>QUỐC GIA</Text>
            </View>
            <View pointerEvents="none" style={styles.galleryCounter}>
              <Text style={styles.galleryCounterLabel}>
                {imageIndex + 1}/{PRODUCT_DETAIL_DEMO.gallery.length}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                Alert.alert(
                  'Truy xuất nguồn gốc · Mẫu',
                  `${PRODUCT_DETAIL_DEMO.vendor.name}\n${PRODUCT_DETAIL_DEMO.vendor.address}\n\nMã lô: DEMO-SG-XUAN25\n${DEMO_NOTICE}`,
                )
              }
              style={styles.traceBadge}
            >
              <Ionicons name="qr-code-outline" size={15} color={COLORS.primary} />
              <Text style={styles.traceLabel}>Truy xuất tem số</Text>
            </Pressable>
          </View>
          <FlatList
            horizontal
            data={PRODUCT_DETAIL_DEMO.gallery}
            keyExtractor={(entry) => `thumb-${entry.id}`}
            contentContainerStyle={styles.thumbnailList}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Xem ${item.label}`}
                accessibilityState={{ selected: index === imageIndex }}
                onPress={() => {
                  gallery.current?.scrollToOffset({ offset: index * galleryWidth, animated: true });
                  setImageIndex(index);
                }}
                style={[styles.thumbnail, index === imageIndex && styles.thumbnailActive]}
              >
                <Image source={item.source} resizeMode="cover" style={styles.thumbnailImage} />
              </Pressable>
            )}
          />
        </View>
        <View style={styles.summary}>
          <View style={styles.summaryEyebrow}>
            <Text style={styles.muted}>{PRODUCT_DETAIL_DEMO.harvest}</Text>
            <Text
              accessibilityLabel={`Dữ liệu mẫu cho route ${Array.isArray(id) ? (id[0] ?? '') : (id ?? '')}`}
              style={styles.demoBadge}
            >
              Dữ liệu mẫu
            </Text>
          </View>
          <Text style={styles.productTitle}>{PRODUCT_DETAIL_DEMO.name}</Text>
          <View style={styles.inlineRow}>
            <Ionicons name="star" size={16} color={COLORS.goldStar} />
            <Text style={styles.rating}>{PRODUCT_DETAIL_DEMO.rating}</Text>
            <Text style={styles.muted}>
              ({DEMO_REVIEWS.length} đánh giá) · {PRODUCT_DETAIL_DEMO.soldLabel}
            </Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.price}>{money(variantPrice)}</Text>
            {variantPrice < PRODUCT_DETAIL_DEMO.originalPrice ? (
              <Text style={styles.originalPrice}>{money(PRODUCT_DETAIL_DEMO.originalPrice)}</Text>
            ) : null}
          </View>
          <View style={styles.inlineRow}>
            <Ionicons name="shield-checkmark-outline" size={14} color={COLORS.primary} />
            <Text style={styles.traceLabel}>Bảo hiểm chất lượng ATTP · Mẫu</Text>
          </View>
          <Text style={styles.variantHeading}>Phân loại</Text>
          <View style={styles.variantList}>
            {PRODUCT_DETAIL_DEMO.variants.map((entry) => (
              <Pressable
                key={entry.id}
                accessibilityRole="button"
                accessibilityState={{ selected: entry.id === variantId }}
                onPress={() => setVariantId(entry.id)}
                style={[
                  styles.variant,
                  { minWidth: Math.min(galleryWidth, 90 * fontScale) },
                  entry.id === variantId && styles.variantActive,
                ]}
              >
                <Text style={[styles.variantName, entry.id === variantId && styles.highlightText]}>{entry.name}</Text>
                <Text style={[styles.variantPrice, entry.id === variantId && styles.highlightText]}>
                  {money(entry.price)}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.quantityRow}>
            <Text style={styles.strongLabel}>Số lượng</Text>
            <View style={styles.stepper}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Giảm số lượng"
                disabled={quantity === 1}
                onPress={() => setQuantity((previous) => Math.max(1, previous - 1))}
                style={styles.stepperButton}
              >
                <Ionicons name="remove" size={20} color={quantity === 1 ? COLORS.textMuted : COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.quantityValue}>{quantity}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tăng số lượng"
                disabled={quantity >= PRODUCT_DETAIL_DEMO.stock}
                onPress={() => setQuantity((previous) => Math.min(PRODUCT_DETAIL_DEMO.stock, previous + 1))}
                style={styles.stepperButton}
              >
                <Ionicons name="add" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            <Text style={styles.stockLabel}>Còn {PRODUCT_DETAIL_DEMO.stock} hộp tại kho</Text>
          </View>
        </View>
        <View style={styles.vendorSection}>
          <View style={styles.vendorCard}>
            <View style={styles.vendorIdentity}>
              <Image source={DETAIL_IMAGES.vendor} resizeMode="cover" style={styles.vendorAvatar} />
              <View style={styles.flexContent}>
                <Text style={styles.vendorName}>{PRODUCT_DETAIL_DEMO.vendor.name}</Text>
                <View style={styles.inlineRow}>
                  <Ionicons name="location-outline" size={13} color={COLORS.primary} />
                  <Text style={styles.vendorMetadata}>{PRODUCT_DETAIL_DEMO.vendor.productCount} đặc sản OCOP</Text>
                  <Text style={styles.vendorMetadata}>·</Text>
                  <Ionicons name="star" size={13} color={COLORS.goldStar} />
                  <Text style={styles.highlightText}>{PRODUCT_DETAIL_DEMO.vendor.rating}</Text>
                </View>
              </View>
            </View>
            <Text style={styles.muted}>{PRODUCT_DETAIL_DEMO.vendor.address}</Text>
            <Text style={styles.vendorAward}>OCOP 5 Sao</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/vendor/[id]', params: { id: 'htx-suoi-giang' } })}
              style={styles.fullWidthButton}
            >
              <Text style={styles.greenButtonLabel}>Xem gian hàng</Text>
              <Ionicons name="storefront-outline" size={16} color={COLORS.primary} />
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => Alert.alert('Tư vấn trực tiếp', DEMO_NOTICE)}
            style={styles.contactButton}
          >
            <Ionicons name="chatbubble-outline" size={18} color={COLORS.primary} />
            <Text style={styles.greenButtonLabel}>Tư vấn trực tiếp</Text>
          </Pressable>
        </View>
        <View style={styles.tabs}>
          {TABS.map((entry) => (
            <Pressable
              key={entry.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === entry.id }}
              onPress={() => setTab(entry.id)}
              style={[styles.tab, tab === entry.id && styles.tabSelected]}
            >
              <Text style={[styles.tabLabel, tab === entry.id && styles.tabLabelSelected]}>{entry.label}</Text>
            </Pressable>
          ))}
        </View>
        {tab === 'specifications' ? (
          <Specifications onCertificate={() => setIsCertificateVisible(true)} />
        ) : tab === 'story' ? (
          <Story />
        ) : (
          <Reviews onImage={setPreviewImage} />
        )}
        <View style={styles.relatedSection}>
          <Text style={styles.sectionTitle}>Sản phẩm cùng Hợp tác xã Suối Giàng</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              Alert.alert('Danh mục sản phẩm mẫu', 'Bộ dữ liệu này gồm trà, mật ong và hộp quà OCOP minh họa.')
            }
            style={styles.relatedBrowse}
          >
            <Text style={styles.highlightText}>Xem tất cả {PRODUCT_DETAIL_DEMO.vendor.productCount} sản phẩm →</Text>
          </Pressable>
          <FlatList
            horizontal
            data={DEMO_RELATED_PRODUCTS}
            keyExtractor={(entry) => entry.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.relatedList}
            renderItem={({ item }) => (
              <View style={[styles.relatedCard, { width: horizontalCardWidth }]}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPreviewImage(item.image)}
                  style={styles.relatedImageFrame}
                >
                  <Image source={item.image} resizeMode="cover" style={styles.framedImage} />
                  <View style={styles.relatedOcop}>
                    <Text style={styles.relatedOcopLabel}>★ OCOP {item.stars}★</Text>
                  </View>
                </Pressable>
                <View style={styles.relatedBody}>
                  <Text numberOfLines={2} style={styles.relatedName}>
                    {item.name}
                  </Text>
                  <View style={styles.relatedMeta}>
                    <Text style={styles.relatedOrigin}>⌖ {item.origin}</Text>
                    <Text style={styles.relatedRating}>★ 4.9</Text>
                  </View>
                  <View style={styles.relatedMeta}>
                    <Text style={styles.relatedPrice}>{money(item.price)}</Text>
                    <Text style={styles.relatedSold}>Đã bán {item.sold}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Thêm ${item.name} vào giỏ mẫu`}
                    onPress={() => addToCart(item.name, 1)}
                    style={styles.relatedAddButton}
                  >
                    <Ionicons name="cart-outline" size={15} color={COLORS.primary} />
                    <Text style={styles.relatedAddLabel}>Thêm vào giỏ</Text>
                  </Pressable>
                </View>
              </View>
            )}
          />
        </View>
      </ScrollView>
      <View
        onLayout={(event) => setBarHeight(event.nativeEvent.layout.height)}
        style={[
          styles.bottomBar,
          {
            left: insets.left,
            right: insets.right,
            paddingBottom: Math.max(insets.bottom, SPACING.lg),
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => addToCart(PRODUCT_DETAIL_DEMO.name)}
          style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
        >
          <Text style={styles.greenButtonLabel}>Thêm vào giỏ hàng</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            Alert.alert(
              'Mua ngay · Bản mẫu',
              `${variant?.name ?? ''} × ${quantity}\nTổng tiền mẫu: ${money(variantPrice * quantity)}\n\n${DEMO_NOTICE}`,
            )
          }
          style={({ pressed }) => [styles.buyButton, pressed && styles.pressed]}
        >
          <Text style={styles.buyButtonLabel}>Mua ngay</Text>
        </Pressable>
      </View>
      <Modal visible={isCertificateVisible} animationType="slide" onRequestClose={() => setIsCertificateVisible(false)}>
        <View
          style={[
            styles.modalScreen,
            {
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.sectionTitle}>Hồ sơ chứng nhận mẫu</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng chứng nhận"
              onPress={() => setIsCertificateVisible(false)}
              style={styles.iconButton}
            >
              <Ionicons name="close" size={24} color={COLORS.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalList}>
            <Text style={styles.mutedBody}>Tài liệu minh họa để xem trước giao diện, không có giá trị chứng nhận.</Text>
            <DemoDocument kind="certificate" />
            <DemoDocument kind="analysis" />
          </ScrollView>
        </View>
      </Modal>
      <Modal visible={previewImage !== null} animationType="fade" onRequestClose={closeImage}>
        <View
          style={[
            styles.modalScreen,
            {
              paddingTop: insets.top,
              paddingBottom: insets.bottom,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            },
          ]}
        >
          <View style={styles.modalHeader}>
            <Text style={styles.sectionTitle}>{image?.label ?? 'Ảnh sản phẩm'}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng ảnh"
              onPress={closeImage}
              style={styles.iconButton}
            >
              <Ionicons name="close" size={24} color={COLORS.textPrimary} />
            </Pressable>
          </View>
          {previewImage !== null ? (
            <View style={styles.previewFrame}>
              <Image source={previewImage} resizeMode="contain" style={styles.framedImage} />
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.xl,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  logo: { width: 126, height: 44 },
  cartBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  cartBadgeLabel: { color: COLORS.surface, fontSize: FONT_SIZE.xs, fontWeight: '700' },
  gallerySection: { paddingTop: SPACING.md },
  galleryFrame: {
    marginHorizontal: SPACING.xl,
    borderRadius: RADIUS.xxl,
    overflow: 'hidden',
    backgroundColor: COLORS.mintContainer,
  },
  galleryList: { flexGrow: 0, flexShrink: 0 },
  galleryPage: { overflow: 'hidden' },
  framedImage: { width: '100%', height: '100%' },
  nationalBadge: {
    maxWidth: '90%',
    flexWrap: 'wrap',
    position: 'absolute',
    top: SPACING.lg,
    left: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.goldBg,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  nationalBadgeLabel: { color: COLORS.flashSaleDark, fontSize: FONT_SIZE.sm, fontWeight: '700' },
  galleryCounter: {
    position: 'absolute',
    bottom: SPACING.lg,
    left: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  galleryCounterLabel: { color: COLORS.textBody, fontSize: FONT_SIZE.base, fontWeight: '600' },
  traceBadge: {
    maxWidth: '72%',
    position: 'absolute',
    bottom: SPACING.lg,
    right: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  traceLabel: { flexShrink: 1, color: COLORS.primary, fontSize: FONT_SIZE.base, lineHeight: 20 },
  thumbnailList: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: SPACING.md,
  },
  thumbnail: {
    width: 60,
    height: 60,
    padding: 2,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    backgroundColor: COLORS.background,
  },
  thumbnailActive: { borderColor: COLORS.primary, borderWidth: 2 },
  thumbnailImage: { width: '100%', height: '100%', borderRadius: RADIUS.xs },
  summary: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  summaryEyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  demoBadge: {
    color: COLORS.textMuted,
    backgroundColor: COLORS.background,
    fontSize: FONT_SIZE.xs,
    borderRadius: RADIUS.xs,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  productTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
    lineHeight: 29,
  },
  inlineRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: SPACING.xs },
  rating: { color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  muted: { color: COLORS.textMuted, fontSize: FONT_SIZE.base, lineHeight: 20 },
  mutedBody: { color: COLORS.textMuted, fontSize: FONT_SIZE.lg, lineHeight: 22 },
  body: { color: COLORS.textBody, fontSize: FONT_SIZE.lg, lineHeight: 22 },
  strongLabel: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '600',
    lineHeight: 21,
  },
  highlightText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    lineHeight: 20,
  },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: SPACING.lg },
  price: { color: COLORS.primary, fontSize: FONT_SIZE.xxxl, fontWeight: '700', lineHeight: 34 },
  originalPrice: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.lg,
    textDecorationLine: 'line-through',
  },
  variantHeading: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '600',
    marginTop: SPACING.lg,
  },
  variantList: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
  variant: {
    flex: 1,
    minWidth: 0,
    minHeight: 68,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    gap: SPACING.xs,
    justifyContent: 'center',
  },
  variantActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
  variantName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
    lineHeight: 18,
  },
  variantPrice: { color: COLORS.textMuted, fontSize: FONT_SIZE.base, lineHeight: 20 },
  quantityRow: {
    marginTop: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
  },
  stepperButton: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  quantityValue: {
    minWidth: 24,
    textAlign: 'center',
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
  },
  stockLabel: { marginLeft: 'auto', color: COLORS.textMuted, fontSize: FONT_SIZE.base },
  vendorSection: { padding: SPACING.xl, gap: SPACING.md, backgroundColor: COLORS.background },
  vendorCard: {
    padding: SPACING.xl,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    gap: SPACING.sm,
  },
  vendorIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    marginBottom: SPACING.md,
  },
  vendorAvatar: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.mintContainer,
  },
  flexContent: { flex: 1, gap: SPACING.xs },
  vendorName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    lineHeight: 21,
    fontWeight: '700',
  },
  vendorMetadata: { color: COLORS.textMuted, fontSize: FONT_SIZE.sm, lineHeight: 18 },
  vendorAward: {
    color: COLORS.flashSaleOrange,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    marginBottom: SPACING.md,
  },
  fullWidthButton: {
    minHeight: 44,
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  greenButtonLabel: {
    flexShrink: 1,
    color: COLORS.primary,
    fontSize: FONT_SIZE.lg,
    lineHeight: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  contactButton: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabs: {
    flexDirection: 'row',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  tab: {
    flex: 1,
    minHeight: 58,
    paddingHorizontal: SPACING.xs,
    paddingVertical: SPACING.md,
    borderTopLeftRadius: RADIUS.md,
    borderTopRightRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 2,
    borderBottomColor: COLORS.surface,
  },
  tabSelected: { backgroundColor: COLORS.mintContainer, borderBottomColor: COLORS.primary },
  tabLabel: {
    textAlign: 'center',
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    lineHeight: 18,
  },
  tabLabelSelected: { color: COLORS.primary, fontWeight: '700' },
  tabContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xxxl,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.xl,
  },
  sectionIntro: { gap: SPACING.md },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    lineHeight: 23,
    fontWeight: '700',
  },
  specificationTable: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
  },
  specificationRow: { padding: SPACING.lg, gap: SPACING.xs },
  specificationStriped: { backgroundColor: COLORS.background },
  specificationLabel: { color: COLORS.textMuted, fontSize: FONT_SIZE.base, lineHeight: 19 },
  certificateCard: {
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.mintContainer,
    gap: SPACING.lg,
  },
  documentPair: { flexDirection: 'row', gap: SPACING.md, alignItems: 'stretch' },
  documentPage: {
    flex: 1,
    minHeight: 310,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xs,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.md,
    overflow: 'hidden',
  },
  documentWatermark: {
    position: 'absolute',
    top: 120,
    color: COLORS.divider,
    fontSize: 40,
    fontWeight: '700',
    transform: [{ rotate: '-25deg' }],
  },
  documentRule: { height: 2, backgroundColor: COLORS.primary, width: '75%' },
  documentTitle: {
    color: COLORS.primaryDark,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 15,
  },
  documentSmall: { color: COLORS.textMuted, fontSize: 8, textAlign: 'center' },
  documentProduct: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.xs,
    textAlign: 'center',
    lineHeight: 16,
  },
  documentTableRow: {
    alignSelf: 'stretch',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  documentTableLabel: { color: COLORS.textMuted, fontSize: 8 },
  documentTableLine: { height: 2, width: '80%', backgroundColor: COLORS.divider },
  documentStamp: {
    alignSelf: 'flex-end',
    width: 48,
    height: 48,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    borderColor: COLORS.flashSaleOrange,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-12deg' }],
  },
  documentStampText: {
    color: COLORS.flashSaleOrange,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    textAlign: 'center',
  },
  certificateButton: {
    minHeight: 44,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  brewingStep: { flexDirection: 'row', gap: SPACING.lg, marginTop: SPACING.sm },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
  },
  storageCard: {
    padding: SPACING.xl,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.xl,
    gap: SPACING.md,
  },
  eyebrow: { color: COLORS.primary, fontSize: FONT_SIZE.base, fontWeight: '700', lineHeight: 20 },
  storyTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    lineHeight: 30,
    fontWeight: '700',
  },
  storyPhotoCard: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    paddingBottom: SPACING.lg,
  },
  storyImageFrame: { width: '100%', aspectRatio: 1.65, overflow: 'hidden' },
  storyPhotoCaption: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  storyCaption: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.lg,
    fontWeight: '600',
    lineHeight: 22,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  storyBody: { color: COLORS.textBody, fontSize: FONT_SIZE.lg, lineHeight: 23 },
  tastingCard: {
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  reviewSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    padding: SPACING.lg,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.xl,
  },
  reviewScoreColumn: { width: 90, gap: SPACING.md },
  reviewScoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: SPACING.xs },
  reviewScore: { color: COLORS.primary, fontSize: FONT_SIZE.xxxl, fontWeight: '700' },
  stackedReview: { flexDirection: 'column', alignItems: 'stretch' },
  reviewFilters: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  reviewFilter: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
  },
  reviewFilterActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
  reviewFilterLabel: { color: COLORS.textBody, fontSize: FONT_SIZE.sm, lineHeight: 17 },
  reviewCard: {
    paddingVertical: SPACING.xl,
    gap: SPACING.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  reviewIdentity: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg },
  reviewAvatar: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.mintBanner,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewInitials: { color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  verifiedText: { color: COLORS.primary, fontSize: FONT_SIZE.sm, lineHeight: 18 },
  reviewDate: { color: COLORS.textMuted, fontSize: FONT_SIZE.sm, lineHeight: 18 },
  reviewMediaList: { gap: SPACING.md },
  reviewMedia: {
    width: 80,
    height: 80,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
  },
  relatedSection: {
    backgroundColor: COLORS.background,
    paddingVertical: SPACING.xxxl,
    paddingLeft: SPACING.xl,
    gap: SPACING.md,
  },
  relatedBrowse: { minHeight: 32, justifyContent: 'center' },
  relatedList: { gap: SPACING.lg, paddingRight: SPACING.xl },
  relatedCard: {
    width: 166,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: SPACING.xs,
    overflow: 'hidden',
  },
  relatedImageFrame: {
    width: '100%',
    aspectRatio: 1.15,
    borderRadius: RADIUS.xs,
    overflow: 'hidden',
  },
  relatedOcop: {
    position: 'absolute',
    right: SPACING.xs,
    top: SPACING.xs,
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.xs,
    paddingHorizontal: SPACING.xs,
  },
  relatedOcopLabel: { color: COLORS.primary, fontSize: FONT_SIZE.xs },
  relatedBody: { padding: SPACING.sm, gap: SPACING.xs },
  relatedName: { color: COLORS.textBody, fontSize: FONT_SIZE.base, lineHeight: 18, minHeight: 36 },
  relatedMeta: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  relatedOrigin: { flexShrink: 1, color: COLORS.primary, fontSize: FONT_SIZE.sm },
  relatedRating: { color: COLORS.flashSaleOrange, fontSize: FONT_SIZE.sm },
  relatedPrice: { color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: '600' },
  relatedSold: { color: COLORS.textMuted, fontSize: FONT_SIZE.xs },
  relatedAddButton: {
    marginTop: SPACING.sm,
    minHeight: 36,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.mintContainer,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  relatedAddLabel: { color: COLORS.primary, fontSize: FONT_SIZE.sm, fontWeight: '600' },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    paddingTop: SPACING.lg,
    paddingHorizontal: SPACING.xl,
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.divider,
  },
  addButton: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.mintContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyButton: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyButtonLabel: {
    textAlign: 'center',
    flexShrink: 1,
    color: COLORS.surface,
    fontSize: FONT_SIZE.lg,
    lineHeight: 20,
    fontWeight: '700',
  },
  pressed: { opacity: 0.75 },
  reviewImageOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: COLORS.surface,
    padding: SPACING.xl,
  },
  modalScreen: { flex: 1, backgroundColor: COLORS.surface },
  modalHeader: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    gap: SPACING.md,
  },
  modalList: { padding: SPACING.xl, gap: SPACING.xl },
  previewFrame: { flex: 1, width: '100%', overflow: 'hidden' },
});
```

## src/features/products/product-detail.mock.ts

```tsx
import type { ImageSourcePropType } from 'react-native';

// Explicit demo content for the product-detail design preview, not API responses.
export const DETAIL_IMAGES = {
  tea: require('../../../assets/images/figma/mini_thumb_2.png'),
  pouch: require('../../../assets/images/figma/mini_thumb_1.png'),
  gift: require('../../../assets/images/figma/mini_thumb_3.png'),
  honey: require('../../../assets/images/figma/product_honey.png'),
  harvest: require('../../../assets/images/figma/hero_tea_harvest.png'),
  ancientTree: require('../../../assets/images/figma/story_suoigiang.png'),
  vendor: require('../../../assets/images/figma/htx_avatar.png'),
} satisfies Record<string, ImageSourcePropType>;

export const PRODUCT_DETAIL_DEMO = {
  name: 'Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng',
  harvest: 'Vụ thu hái: Xuân 2025',
  rating: 4.9,
  soldLabel: '1.8k đã bán',
  originalPrice: 340000,
  stock: 84,
  gallery: [
    { id: 'tea', source: DETAIL_IMAGES.tea, label: 'Trà Shan Tuyết Suối Giàng' },
    { id: 'pouch', source: DETAIL_IMAGES.pouch, label: 'Túi trà Shan Tuyết' },
    { id: 'gift', source: DETAIL_IMAGES.gift, label: 'Hộp quà trà Shan Tuyết' },
    { id: 'leaves', source: DETAIL_IMAGES.tea, label: 'Búp trà Shan Tuyết' },
    { id: 'tree', source: DETAIL_IMAGES.ancientTree, label: 'Cây chè cổ thụ Suối Giàng' },
    { id: 'harvest', source: DETAIL_IMAGES.harvest, label: 'Thu hái trà bằng tay' },
  ],
  variants: [
    { id: 'kraft-100', name: 'Hộp Kraft 100g', price: 155000 },
    { id: 'tin-200', name: 'Hộp thiếc 200g', price: 289000 },
    { id: 'gift-500', name: 'Hộp quà gỗ 500g', price: 680000 },
  ],
  vendor: {
    name: 'Hợp Tác Xã Nông Nghiệp Suối Giàng',
    address: 'Xã Suối Giàng, Huyện Văn Chấn, Tỉnh Yên Bái',
    productCount: 12,
    rating: '4.9 / 5.0',
  },
  specifications: [
    { label: 'Tên thương phẩm', value: 'Trà Shan Tuyết Cổ Thụ Suối Giàng Thượng Hạng' },
    { label: 'Vùng nguyên liệu', value: 'Xã Suối Giàng, Văn Chấn, Yên Bái (độ cao 1.400–1.550m)' },
    { label: 'Quy chuẩn hái', value: 'Búp 1 tôm 2 lá non, hái từ sáng sớm sương đọng' },
    { label: 'Chứng nhận OCOP', value: '5 Sao Quốc Gia · Thông tin minh họa', isHighlighted: true },
    { label: 'Tiêu chuẩn an toàn', value: 'HACCP CODEX, VietGAP · Hồ sơ mẫu phục vụ thiết kế' },
    { label: 'Hạn sử dụng', value: '24 tháng kể từ ngày đóng gói (in trên đáy hộp thiếc)' },
  ],
  brewing: [
    {
      title: 'Nhiệt độ nước',
      body: 'Dùng nước sôi hạ nhiệt độ khoảng 85°C–90°C để không làm cháy lớp lông tuyết mịn.',
    },
    {
      title: 'Lượng trà & Tráng trà',
      body: 'Dùng 5g–8g trà cho ấm dung tích 150ml. Đánh thức trà nhanh trong 5 giây rồi rót bỏ.',
    },
    {
      title: 'Thời gian hãm',
      body: 'Hãm nước 1: 20–25 giây. Các nước sau tăng thêm 5–10 giây. Rót cạn ấm vào chén tống.',
    },
  ],
  storage:
    'Đậy kín hộp sau khi sử dụng. Bảo quản nơi khô ráo, thoáng mát, tránh ánh nắng trực tiếp, độ ẩm và các mùi mạnh.',
  story: [
    {
      title: 'Hương vị thời gian từ mây ngàn',
      paragraphs: [
        'Nằm ở độ cao hơn 1.400m so với mực nước biển, xã Suối Giàng (Văn Chấn, Yên Bái) quanh năm mây mù bao phủ. Nơi đây sở hữu quần thể những cây chè Shan Tuyết cổ thụ hàng trăm năm tuổi.',
        'Búp chè ngậm sương sớm, vươn mình chắt lọc tinh hoa của đất trời, tạo nên lớp lông tơ trắng muốt như tuyết – cội nguồn của cái tên “Shan Tuyết”.',
      ],
    },
    {
      title: 'Nghệ thuật sao chè thủ công của đồng bào Mông',
      paragraphs: [
        'Để giữ trọn hương vị nguyên bản, những búp chè được bà con người Mông thu hái thủ công vào lúc sáng sớm, khi sương chưa tan.',
        'Qua đôi bàn tay khéo léo và kinh nghiệm sao chè truyền đời trên chảo gang đượm lửa củi, từng cánh chè săn lại, phủ lớp phấn trắng mờ.',
      ],
    },
    {
      title: 'Hành trình vươn tầm OCOP 5 Sao Quốc gia',
      paragraphs: [
        'Không chỉ là thức uống thượng hạng, mỗi hộp trà Shan Tuyết Suối Giàng còn mang theo câu chuyện sinh kế của cộng đồng địa phương.',
        'Từ bảo tồn giống chè cổ, chuẩn hóa quy trình sản xuất đến chăm chút từng hộp trà, hợp tác xã kết nối tri thức bản địa với một hành trình phát triển bền vững.',
        'Thưởng thức một chén trà Shan Tuyết chính là góp phần gìn giữ di sản văn hóa và nâng tầm giá trị nông sản bản địa.',
      ],
    },
  ],
  tastingNote:
    'Nước trà khi pha có màu vàng óng ánh như mật ong, hương thơm tựa hoa lan rừng, vị chát thanh nơi đầu lưỡi và hậu ngọt sâu lắng kéo dài.',
};

export type DemoReview = {
  id: string;
  name: string;
  initials: string;
  stars: number;
  date: string;
  variant: string;
  body: string;
  images: ImageSourcePropType[];
};

const REVIEW_AUTHORS = [
  { name: 'Minh Anh', initials: 'MA' },
  { name: 'Thu Hà', initials: 'TH' },
  { name: 'Hoàng Nam', initials: 'HN' },
  { name: 'Ngọc Linh', initials: 'NL' },
];
const REVIEW_BODIES = [
  'Trà thơm, nước vàng óng rất đẹp. Đóng gói hộp thiếc sang trọng, mua đi biếu đối tác cực kỳ hợp lý. Giao hàng nhanh, bọc chống sốc cẩn thận nên hộp không bị móp méo.',
  'Mở hộp đã thấy hương trà rất dễ chịu. Pha nước đầu thơm nhẹ, hậu vị ngọt lâu. Mình thích cách đóng gói và sẽ mua thêm hộp quà tặng gia đình.',
  'Hộp đẹp, trà khô sạch và nguyên cánh. Đã thử pha theo hướng dẫn, nước trong và thơm. Một món quà chỉn chu từ đặc sản Việt Nam.',
];

// Every review is a demo record. Counts agree with the filter totals (348).
export const DEMO_REVIEWS: DemoReview[] = Array.from({ length: 348 }, (_, index) => {
  const author = REVIEW_AUTHORS[index % REVIEW_AUTHORS.length] ?? REVIEW_AUTHORS[0];
  return {
    id: `demo-review-${index + 1}`,
    name: author?.name ?? 'Khách hàng mẫu',
    initials: author?.initials ?? 'KH',
    stars: index < 318 ? 5 : index < 342 ? 4 : index < 346 ? 3 : index === 346 ? 2 : 1,
    date: '30-04-2026',
    variant: index % 2 === 0 ? 'Hộp thiếc 200g' : 'Hộp Kraft 100g',
    body:
      index < 342
        ? (REVIEW_BODIES[index % REVIEW_BODIES.length] ?? 'Đánh giá mẫu cho bản xem trước giao diện.')
        : index < 346
          ? 'Trà thơm, hộp đẹp nhưng giao hàng chậm hơn dự kiến. Mong hợp tác xã cải thiện khâu vận chuyển.'
          : 'Hộp trà bị móp khi nhận hàng. Mình đã liên hệ để được hỗ trợ đổi hộp; cần đóng gói chắc chắn hơn.',
    images: [DETAIL_IMAGES.gift, DETAIL_IMAGES.tea, DETAIL_IMAGES.pouch],
  };
});

export const DEMO_RELATED_PRODUCTS = [
  {
    id: 'demo-honey',
    name: 'Mật ong hoa rừng Tam Đảo 500ml',
    image: DETAIL_IMAGES.honey,
    price: 176000,
    origin: 'Đắk Lắk',
    stars: 4,
    sold: '1.2k',
  },
  {
    id: 'demo-tea',
    name: 'Trà Shan Tuyết Cổ Thụ 100g',
    image: DETAIL_IMAGES.pouch,
    price: 155000,
    origin: 'Yên Bái',
    stars: 5,
    sold: '890',
  },
  {
    id: 'demo-gift',
    name: 'Hộp quà trà Shan Tuyết thượng hạng',
    image: DETAIL_IMAGES.gift,
    price: 680000,
    origin: 'Yên Bái',
    stars: 5,
    sold: '426',
  },
];
```
