import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { BottomNavigation } from './components/bottom-navigation';
import type { TabKey } from './components/bottom-navigation';
import { HomeHeader } from './components/home-header';
import { ProductCard } from '@/features/products/product-card';
import { ApiError } from '@/services/api-client';
import { getProducts } from '@/services/products';
import type { ProductCard as Product } from '@/services/products';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }
  return 'Không thể tải sản phẩm. Vui lòng thử lại.';
}

export function HomeScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    setLoadError(undefined);

    try {
      const page = await getProducts();
      setProducts(page.data);
    } catch (error: unknown) {
      setProducts([]);
      setLoadError(getErrorMessage(error));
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
    setActiveTab(tab);
    if (tab === 'profile') {
      router.push('/login');
    } else if (tab === 'cart') {
      Alert.alert('Giỏ hàng', 'Giỏ hàng chưa được kết nối với máy chủ.');
    } else if (tab === 'qr') {
      Alert.alert('Quét QR', 'Tính năng quét mã QR chưa được kết nối.');
    } else if (tab === 'catalog') {
      Alert.alert('Danh mục', 'Hãy dùng thanh tìm kiếm để tìm sản phẩm OCOP.');
    }
  };

  return (
    <View style={styles.container}>
      <HomeHeader
        onNotificationsPress={() =>
          Alert.alert('Thông báo', 'Thông báo chưa được kết nối với máy chủ.')
        }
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
            onPress={() =>
              router.push({ pathname: '/product/[id]', params: { id: item.slug } })
            }
            product={item}
          />
        )}
        showsVerticalScrollIndicator={false}
      />

      <BottomNavigation
        activeTab={activeTab}
        cartCount={0}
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
