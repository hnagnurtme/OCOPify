import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { AiCopilotFloating } from '@/features/ai-assistant';
import { ProductCard } from '@/features/products';
import { ApiError } from '@/services/api-client';
import { useCartStore } from '@/services/cart';
import {
  getBanners,
  getCurrentFlashSale,
  getFeaturedVendors,
  getStories,
} from '@/services/catalog';
import type {
  CurrentFlashSale,
  PublicBanner,
  PublicStorySummary,
  PublicVendorSummary,
} from '@/services/catalog';
import { getProducts } from '@/services/products';
import type { ProductCard as Product } from '@/services/products';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

import { BottomNavigation } from './components/bottom-navigation';
import type { TabKey } from './components/bottom-navigation';
import { CooperativesSection } from './components/cooperatives-section';
import { FiveStarSection } from './components/five-star-section';
import { FlashSaleSection } from './components/flash-sale-section';
import { HeroSection } from './components/hero-section';
import { HomeHeader } from './components/home-header';
import { ProductGridSkeleton } from './components/product-grid-skeleton';
import { RecommendationsSection } from './components/recommendations-section';
import type { ProductFilter } from './components/recommendations-section';
import { StoriesSection } from './components/stories-section';

function getErrorMessage(
  error: unknown,
  fallback = 'Không thể tải dữ liệu. Vui lòng thử lại.',
): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }
  return fallback;
}

function useAsyncData<T>(loader: () => Promise<T>, initialData: T) {
  const initialDataRef = useRef(initialData);
  const [data, setData] = useState<T>(initialData);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);

  const retry = useCallback(() => {
    setIsLoading(true);
    setError(undefined);
    setRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isActive = true;
    void loader()
      .then((result) => {
        if (isActive) {
          setData(result);
          setError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (isActive) {
          setData(initialDataRef.current);
          setError(getErrorMessage(reason));
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [loader, revision]);

  return { data, isLoading, error, retry };
}

async function fetchProductList(): Promise<Product[]> {
  const page = await getProducts();
  return page.data;
}

export function HomeScreen() {
  const router = useRouter();
  const { insets, columns, cardWidth } = useResponsiveLayout();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [activeFilter, setActiveFilter] = useState<ProductFilter>('Tất cả');

  const bannersState = useAsyncData<PublicBanner[]>(getBanners, []);
  const productsState = useAsyncData<Product[]>(fetchProductList, []);
  const flashSaleState = useAsyncData<CurrentFlashSale>(getCurrentFlashSale, {
    products: [],
    endsAt: null,
    serverTime: null,
    receivedAt: 0,
  });
  const vendorsState = useAsyncData<PublicVendorSummary[]>(getFeaturedVendors, []);
  const storiesState = useAsyncData<PublicStorySummary[]>(getStories, []);

  const products = productsState.data;
  const visibleProducts = products
    .filter((product) => activeFilter !== 'Đánh giá 5★' || product.ratingAverage === 5)
    .sort((left, right) =>
      activeFilter === 'Bán chạy nhất' ? right.soldCount - left.soldCount : 0,
    );
  const fiveStarProduct = products.find((product) => product.ocopStarRating === 5);

  const handleTabChange = (tab: TabKey) => {
    setActiveTab(tab);
    if (tab === 'profile') {
      router.push('/profile');
    } else if (tab === 'cart') {
      router.push('/cart');
    } else if (tab === 'catalog') {
      router.push('/search');
    }
  };

  const addCartItemToServer = useCartStore((state) => state.addItem);

  const handleAddToCart = async (product: Product) => {
    const variantId = product.defaultVariantId;
    if (!variantId) {
      router.push({ pathname: '/product/[id]', params: { id: product.slug || product.id } });
      return;
    }
    try {
      await addCartItemToServer({
        variantId,
        quantity: 1,
        buyNow: false,
        productFallback: {
          id: variantId,
          variantId,
          name: product.name,
          variant: 'Tiêu chuẩn',
          priceMinor: product.priceMinor,
          oldPriceMinor: product.originalPriceMinor,
          thumbnailUrl: product.thumbnail?.url ?? null,
          vendorName: product.vendor.displayName,
        },
      });
    } catch {
      // Error toast is already displayed by useCartStore
    }
  };

  return (
    <View style={[styles.container, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <HomeHeader
        onNotificationsPress={() => {
          router.push('/profile/notifications');
        }}
        onSearchPress={() => {
          router.push('/search');
        }}
      />
      <FlatList
        key={`home-grid-${String(columns)}`}
        columnWrapperStyle={columns > 1 ? styles.productRow : undefined}
        contentContainerStyle={styles.listContent}
        data={productsState.isLoading || productsState.error ? [] : visibleProducts}
        keyExtractor={(product) => product.id}
        ListEmptyComponent={
          productsState.isLoading ? (
            <ProductGridSkeleton />
          ) : productsState.error ? (
            <ApiFeedback
              error={productsState.error}
              loading={false}
              onRetry={productsState.retry}
            />
          ) : (
            <View style={styles.emptyProductCard}>
              <Ionicons color={COLORS.primary} name="cube-outline" size={28} />
              <Text style={styles.emptyProductTitle}>Chưa có dữ liệu sản phẩm</Text>
              <Text style={styles.emptyText}>
                {activeFilter === 'Đánh giá 5★'
                  ? 'Chưa có sản phẩm phù hợp với bộ lọc này.'
                  : 'Chưa có sản phẩm nào được đăng bán.'}
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          <View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                router.push('/search');
              }}
              style={({ pressed }) => [styles.browseButton, pressed && styles.pressed]}
            >
              <Text style={styles.browseButtonLabel}>Xem thêm đặc sản OCOP</Text>
              <Text style={styles.browseArrow}>→</Text>
            </Pressable>
            <FiveStarSection
              onViewProduct={(slug) => {
                router.push({ pathname: '/product/[id]', params: { id: slug } });
              }}
              onViewRanking={() => {
                router.push('/search');
              }}
              product={fiveStarProduct}
            />
            <CooperativesSection
              vendors={vendorsState.data}
              isLoading={vendorsState.isLoading}
              {...(vendorsState.error ? { error: vendorsState.error } : {})}
              onRetry={vendorsState.retry}
              onViewAll={() => {
                router.push('/search');
              }}
              onViewShop={(vendorId) => {
                router.push({ pathname: '/vendor/[id]', params: { id: vendorId } });
              }}
            />
            <StoriesSection
              stories={storiesState.data}
              isLoading={storiesState.isLoading}
              {...(storiesState.error ? { error: storiesState.error } : {})}
              onRetry={storiesState.retry}
              onReadStory={(slug) => {
                router.push({ pathname: '/story/[slug]', params: { slug } });
              }}
              onViewMoreStories={() => {
                router.push('/search');
              }}
            />
          </View>
        }
        ListHeaderComponent={
          <View>
            <HeroSection
              banners={bannersState.data}
              isLoading={bannersState.isLoading}
              {...(bannersState.error ? { error: bannersState.error } : {})}
              onRetry={bannersState.retry}
              onExplorePress={() => {
                router.push('/map');
              }}
              onStandardPress={() => {
                router.push('/support');
              }}
            />

            <Pressable
              accessibilityRole="button"
              onPress={() => {
                router.push('/map');
              }}
              style={({ pressed }) => [styles.mapBannerCard, pressed && styles.pressed]}
            >
              <View style={styles.mapBannerIconBox}>
                <Ionicons color="#FFFFFF" name="map" size={20} />
              </View>
              <View style={styles.mapBannerTextWrap}>
                <Text numberOfLines={1} style={styles.mapBannerEyebrow}>
                  BẢN ĐỒ SỐ ĐẶC SẢN 34 TỈNH THÀNH
                </Text>
                <Text numberOfLines={2} style={styles.mapBannerTitle}>
                  Khám phá nông sản OCOP theo từng vùng miền Việt Nam
                </Text>
              </View>
              <View style={styles.mapBannerArrowCircle}>
                <Ionicons color={COLORS.primary} name="chevron-forward" size={18} />
              </View>
            </Pressable>

            <FlashSaleSection
              endsAt={flashSaleState.data.endsAt}
              hasError={Boolean(flashSaleState.error)}
              isLoading={flashSaleState.isLoading}
              onAddToCart={(product) => {
                void handleAddToCart(product);
              }}
              onViewAll={() => {
                router.push('/search');
              }}
              onViewProduct={(slug) => {
                router.push({ pathname: '/product/[id]', params: { id: slug } });
              }}
              products={flashSaleState.data.products}
              receivedAt={flashSaleState.data.receivedAt}
              serverTime={flashSaleState.data.serverTime}
            />
            <RecommendationsSection onFilterChange={setActiveFilter} />
          </View>
        }
        numColumns={columns}
        renderItem={({ item }) => (
          <View style={[{ width: cardWidth }, columns === 1 && styles.singleProduct]}>
            <ProductCard
              homeLayout
              onPress={() => {
                router.push({ pathname: '/product/[id]', params: { id: item.slug || item.id } });
              }}
              product={item}
            />
          </View>
        )}
        showsVerticalScrollIndicator={false}
      />
      <AiCopilotFloating bottomOffset={76} />
      <BottomNavigation activeTab={activeTab} onTabChange={handleTabChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.background,
    flex: 1,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xl,
  },
  singleProduct: { marginHorizontal: SPACING.xl, marginBottom: SPACING.md },
  productRow: {
    gap: SPACING.md,
    paddingBottom: SPACING.md,
    paddingHorizontal: SPACING.xl,
  },
  emptyProductCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    gap: SPACING.xs,
    marginHorizontal: SPACING.xl,
    marginVertical: SPACING.md,
    padding: SPACING.xxl,
  },
  emptyProductTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
    textAlign: 'center',
  },
  browseButton: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    minHeight: 42,
    paddingVertical: SPACING.md,
    justifyContent: 'center',
    marginHorizontal: SPACING.xl,
    marginVertical: SPACING.sm,
  },
  browseButtonLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  browseArrow: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.lg,
  },
  pressed: {
    opacity: 0.88,
  },
  mapBannerCard: {
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 0,
    borderWidth: 0,
    flexDirection: 'row',
    gap: SPACING.md,
    justifyContent: 'space-between',
    marginHorizontal: 0,
    marginVertical: 0,
    minHeight: 74,
    paddingHorizontal: 16,
    paddingVertical: 14,
    width: '100%',
  },
  mapBannerIconBox: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.lg,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  mapBannerTextWrap: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
    gap: 3,
  },
  mapBannerEyebrow: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  mapBannerTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
    lineHeight: 19,
  },
  mapBannerArrowCircle: {
    alignItems: 'center',
    backgroundColor: '#D1FAE5',
    borderRadius: 16,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
});
