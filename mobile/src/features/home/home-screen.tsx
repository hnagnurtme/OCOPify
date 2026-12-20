import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { BottomNavigation } from './components/bottom-navigation';
import type { TabKey } from './components/bottom-navigation';
import { HomeHeader } from './components/home-header';
import { ProductCard } from '@/features/products/product-card';
import { ApiError } from '@/services/api-client';
import { getProducts } from '@/services/products';
import type { ProductCard as Product } from '@/services/products';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { showToast } from '@/shared/ui/toast';
import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';
import { selectCartCount, useCartStore } from '@/entities/cart/store';
import { useSessionStore } from '@/entities/session/store';

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }
  return 'Không thể tải sản phẩm. Vui lòng thử lại.';
}

export function HomeScreen() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const cartItems = useCartStore((state) => state.items);
  const addVariant = useCartStore((state) => state.addVariant);
  const accessToken = useSessionStore((state) => state.accessToken);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    setLoadError(undefined);

    try {
      const page = await getProducts();
      setProducts(page.data);
    } catch (error: unknown) {
      setProducts([]);
      setLoadError(getErrorMessage(error));
      showToast(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;

    getProducts()
      .then((page) => {
        if (isActive) {
          setProducts(page.data);
          setLoadError(undefined);
        }
      })
      .catch((error: unknown) => {
        if (isActive) {
          setProducts([]);
          setLoadError(getErrorMessage(error));
          showToast(getErrorMessage(error));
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
  }, []);

  const retryProducts = () => {
    setIsLoading(true);
    void loadProducts();
  };

  const handleTabChange = (tab: TabKey) => {
    if (tab === 'profile') {
      router.push('/profile');
    } else if (tab === 'cart') {
      router.push('/cart');
    } else if (tab === 'qr') {
      router.push('/qr');
    } else if (tab === 'catalog') {
      router.push('/catalog');
    }
  };

  return (
    <View style={styles.container}>
      <HomeHeader
        onNotificationsPress={() => router.push('/profile/notifications')}
        onSearchPress={() => router.push('/search')}
      />

      <FlatList
        columnWrapperStyle={styles.productRow}
        contentContainerStyle={styles.listContent}
        data={isLoading || loadError ? [] : products}
        keyExtractor={(product) => product.id}
        ListEmptyComponent={
          isLoading || loadError ? (
            <ApiFeedback error={loadError} loading={isLoading} onRetry={retryProducts} />
          ) : (
            <Text style={styles.emptyText}>Chưa có sản phẩm nào được đăng bán.</Text>
          )
        }
        ListHeaderComponent={
          <View style={styles.heading}>
            <Text style={styles.title}>Sản phẩm OCOP</Text>
            <Text style={styles.subtitle}>Khám phá sản phẩm từ các gian hàng OCOP.</Text>
          </View>
        }
        numColumns={2}
        renderItem={({ item }) => (
          <ProductCard
            onPress={() => router.push({ pathname: '/product/[id]', params: { id: item.slug } })}
            onAddToCart={async () => {
              try {
                await addVariant(item.defaultVariantId, 1, accessToken ?? undefined);
                showToast('Đã thêm sản phẩm vào giỏ.', 'success');
              } catch (error: unknown) {
                showToast(getErrorMessage(error));
              }
            }}
            product={item}
          />
        )}
        showsVerticalScrollIndicator={false}
      />

      <BottomNavigation
        activeTab="home"
        cartCount={selectCartCount(cartItems)}
        onTabChange={handleTabChange}
      />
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
    gap: SPACING.md,
    paddingBottom: SPACING.xl,
    paddingHorizontal: SPACING.xl,
  },
  heading: {
    gap: SPACING.xs,
    paddingBottom: SPACING.sm,
    paddingTop: SPACING.xl,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  productRow: {
    gap: SPACING.md,
    paddingBottom: SPACING.md,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    paddingVertical: SPACING.xl,
    textAlign: 'center',
  },
});
