import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProductCard } from '@/features/products/product-card';
import { ApiError } from '@/services/api-client';
import { getProducts } from '@/services/products';
import type { ProductCard as Product } from '@/services/products';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { AppTextInput } from '@/shared/ui/app-text-input';
import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';

export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchError, setSearchError] = useState<string>();

  const searchProducts = useCallback(async () => {
    const searchTerm = query.trim();
    if (!searchTerm) {
      setProducts([]);
      setHasSearched(false);
      setSearchError('Nhập từ khóa để tìm sản phẩm.');
      return;
    }

    setIsLoading(true);
    setSearchError(undefined);
    setHasSearched(true);

    try {
      const page = await getProducts(searchTerm);
      setProducts(page.data);
    } catch (error: unknown) {
      setProducts([]);
      setSearchError(
        error instanceof ApiError
          ? error.message
          : error instanceof Error
            ? error.message
            : 'Không thể tìm sản phẩm. Vui lòng thử lại.',
      );
    } finally {
      setIsLoading(false);
    }
  }, [query]);

  const clearSearch = () => {
    setQuery('');
    setProducts([]);
    setSearchError(undefined);
    setHasSearched(false);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Quay lại"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/');
            }
          }}
          style={styles.backButton}
        >
          <Ionicons color={COLORS.textPrimary} name="arrow-back" size={23} />
        </Pressable>
        <Image
          accessibilityLabel="OCOPify"
          resizeMode="contain"
          source={require('../../assets/images/figma/logo_header.png')}
          style={styles.logo}
        />
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.searchArea}>
        <AppTextInput
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus
          onChangeText={(text) => {
            setQuery(text);
            if (searchError) {
              setSearchError(undefined);
            }
          }}
          onSubmitEditing={() => void searchProducts()}
          placeholder="Tìm đặc sản, HTX, tỉnh thành"
          returnKeyType="search"
          value={query}
          rightIcon={
            query.length > 0 ? (
              <Pressable
                accessibilityLabel="Xóa nội dung tìm kiếm"
                accessibilityRole="button"
                hitSlop={10}
                onPress={clearSearch}
                style={styles.inputAction}
              >
                <Ionicons color={COLORS.textMuted} name="close-circle" size={20} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityLabel="Quét mã QR"
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => Alert.alert('Quét mã QR', 'Tính năng quét mã QR chưa được kết nối.')}
                style={styles.inputAction}
              >
                <Ionicons color={COLORS.textPrimary} name="qr-code-outline" size={20} />
              </Pressable>
            )
          }
        />
        <Pressable
          accessibilityRole="button"
          disabled={isLoading}
          onPress={() => void searchProducts()}
          style={({ pressed }) => [styles.searchButton, pressed && styles.buttonPressed]}
        >
          <Text style={styles.searchButtonLabel}>Tìm kiếm</Text>
        </Pressable>
      </View>

      <FlatList
        columnWrapperStyle={styles.productRow}
        contentContainerStyle={styles.results}
        data={isLoading || searchError ? [] : products}
        keyboardShouldPersistTaps="handled"
        keyExtractor={(product) => product.id}
        ListEmptyComponent={
          isLoading || searchError ? (
            <ApiFeedback
              error={searchError}
              loading={isLoading}
              onRetry={() => void searchProducts()}
            />
          ) : hasSearched ? (
            <Text style={styles.emptyText}>Không tìm thấy sản phẩm phù hợp.</Text>
          ) : (
            <Text style={styles.hintText}>
              Nhập từ khóa để tìm sản phẩm OCOP, gian hàng hoặc tỉnh thành.
            </Text>
          )
        }
        ListHeaderComponent={
          hasSearched && !isLoading && !searchError ? (
            <Text style={styles.resultsTitle}>Kết quả tìm kiếm</Text>
          ) : undefined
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    flex: 1,
  },
  header: {
    alignItems: 'center',
    borderBottomColor: COLORS.divider,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    height: 54,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
  },
  backButton: {
    alignItems: 'center',
    height: 40,
    justifyContent: 'center',
    width: 32,
  },
  logo: {
    height: 40,
    width: 112,
  },
  headerSpacer: {
    width: 32,
  },
  searchArea: {
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
  },
  inputAction: {
    alignItems: 'center',
    height: 32,
    justifyContent: 'center',
    width: 28,
  },
  searchButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 44,
  },
  searchButtonLabel: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  results: {
    flexGrow: 1,
    gap: SPACING.md,
    paddingBottom: SPACING.xxxl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
  },
  resultsTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    paddingBottom: SPACING.sm,
  },
  productRow: {
    gap: SPACING.md,
    paddingBottom: SPACING.md,
  },
  hintText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
    textAlign: 'center',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    paddingVertical: SPACING.xl,
    textAlign: 'center',
  },
  buttonPressed: {
    opacity: 0.85,
  },
});
