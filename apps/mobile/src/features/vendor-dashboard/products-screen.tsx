import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { getVendorProducts, updateVendorVariantStock } from '@/services/vendor-service';
import { AppButton } from '@/shared/ui/app-button';
import { COLORS } from '@/shared/ui/tokens';
import type { VendorProduct } from '@/types/vendor';

import { VENDOR_ASSETS } from './vendor-assets';
import { formatApiError, formatVnd, stockVariant } from './vendor-format';
import { styles, VendorEmptyState, VendorScreen } from './vendor-screen';

// The product create/edit screens are not built yet; the routes they used to push did not exist.
function showProductFormPending(): void {
  Alert.alert(
    'Sắp ra mắt',
    'Tính năng đăng và chỉnh sửa sản phẩm trên ứng dụng đang được phát triển.',
  );
}

const FILTERS = ['Đang bán', 'Chờ duyệt', 'Tạm ẩn', 'Hết hàng'] as const;

function matchesFilter(product: VendorProduct, filter: string): boolean {
  if (filter === 'Đang bán') return product.status === 'PUBLISHED' && product.availableStock > 0;
  if (filter === 'Chờ duyệt') return product.status === 'PENDING_REVIEW';
  if (filter === 'Tạm ẩn') return product.status === 'DRAFT';
  return product.availableStock === 0;
}

export function VendorProductsScreen() {
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<(typeof FILTERS)[number]>('Đang bán');
  const [products, setProducts] = useState<VendorProduct[]>([]);
  const [requestState, setRequestState] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);

  const loadProducts = useCallback(async () => {
    setRequestState('loading');
    setError(null);
    try {
      const response = await getVendorProducts({
        page: 1,
        limit: 50,
        search: query.trim() || undefined,
      });
      setProducts(response.data);
      setRequestState('success');
    } catch (reason: unknown) {
      setRequestState('error');
      setError(formatApiError(reason));
    }
  }, [query]);

  useEffect(() => {
    void Promise.resolve().then(loadProducts);
  }, [loadProducts]);

  const updateStock = async (product: VendorProduct, delta: number, forceInactive = false) => {
    const variant = stockVariant(product.defaultVariant);
    if (!variant) return;
    const nextQuantity = forceInactive ? 0 : Math.max(0, variant.stockQuantity + delta);
    const nextActive = forceInactive ? false : nextQuantity > 0;
    setSavingVariantId(variant.id);
    try {
      const updated = await updateVendorVariantStock(variant.id, nextQuantity, nextActive);
      setProducts((current) =>
        current.map((item) =>
          item.id === product.id
            ? {
                ...item,
                availableStock: Math.max(
                  0,
                  item.availableStock - variant.stockQuantity + updated.stockQuantity,
                ),
                defaultVariant: updated,
              }
            : item,
        ),
      );
    } catch (reason: unknown) {
      setError(formatApiError(reason));
    } finally {
      setSavingVariantId(null);
    }
  };

  const filteredProducts = products.filter((product) => matchesFilter(product, activeFilter));
  return (
    <VendorScreen title="Sản phẩm & quản lý kho" subtitle="HTX của bạn">
      <AppButton
        label="Đăng sản phẩm mới"
        onPress={() => {
          showProductFormPending();
        }}
      />
      <View style={styles.filters}>
        {FILTERS.map((label) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityState={{ selected: activeFilter === label }}
            onPress={() => {
              setActiveFilter(label);
            }}
            style={[styles.filter, activeFilter === label && styles.selectedFilter]}
          >
            <Text style={[styles.filterText, activeFilter === label && styles.selectedFilterText]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.search}>
        <Image source={VENDOR_ASSETS.search} style={styles.searchIcon} />
        <TextInput
          accessibilityLabel="Tìm tên sản phẩm hoặc SKU"
          placeholder="Tìm tên SP, SKU..."
          placeholderTextColor={COLORS.textMuted}
          value={query}
          onChangeText={setQuery}
          style={styles.searchInput}
        />
      </View>
      <Pressable
        accessibilityRole="link"
        onPress={() => {
          router.push('/(vendor)/inventory');
        }}
        style={styles.banner}
      >
        <Text style={styles.heading}>Cập nhật tồn kho nhanh</Text>
        <Text style={styles.body}>Điều chỉnh số lượng khả dụng theo từng biến thể.</Text>
      </Pressable>
      {requestState === 'loading' ? <ActivityIndicator color={COLORS.primary} /> : null}
      {requestState === 'error' ? (
        <View style={styles.errorCard}>
          <Text style={styles.body}>{error}</Text>
          <AppButton label="Thử lại" variant="outline" onPress={() => void loadProducts()} />
        </View>
      ) : null}
      {requestState === 'success' && filteredProducts.length === 0 ? (
        <VendorEmptyState
          icon="cube-outline"
          title="Không có sản phẩm"
          description="Không có sản phẩm phù hợp với bộ lọc hiện tại."
        />
      ) : null}
      {filteredProducts.map((product) => {
        const variant = stockVariant(product.defaultVariant);
        const isSaving = variant?.id === savingVariantId;
        return (
          <View key={product.id} style={styles.card}>
            <View style={styles.productHeader}>
              <View style={styles.productThumb}>
                <Text style={styles.productThumbText}>OC</Text>
              </View>
              <View style={styles.productInfo}>
                <Text style={styles.productName}>{product.name}</Text>
                <Text style={styles.caption}>{variant?.sku ?? 'Chưa có SKU'}</Text>
              </View>
              <Text style={styles.statusText}>{product.status}</Text>
            </View>
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Giá bán</Text>
              <Text style={styles.detailValue}>
                {typeof product.minPriceMinor === 'number' ? formatVnd(product.minPriceMinor) : '—'}
              </Text>
            </View>
            <View style={styles.stockControls}>
              <Text style={styles.detailLabel}>Tồn khả dụng: {variant?.stockQuantity ?? 0} sp</Text>
              <View style={styles.stockButtons}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Giảm tồn kho"
                  disabled={isSaving || !variant || variant.stockQuantity <= 0}
                  onPress={() => void updateStock(product, -1)}
                  style={styles.stockButton}
                >
                  <Text style={styles.stockButtonText}>−</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Tăng tồn kho"
                  disabled={isSaving || !variant}
                  onPress={() => void updateStock(product, 1)}
                  style={styles.stockButton}
                >
                  <Text style={styles.stockButtonText}>+</Text>
                </Pressable>
                <Switch
                  accessibilityLabel="Tạm hết hàng"
                  disabled={isSaving || !variant}
                  value={variant ? !variant.isActive : false}
                  onValueChange={(value) => {
                    void updateStock(product, value ? 0 : 1, value);
                  }}
                  trackColor={{ false: COLORS.border, true: COLORS.flashSaleOrange }}
                  thumbColor={COLORS.surface}
                />
              </View>
            </View>
            <AppButton
              label="Chỉnh sửa"
              variant="outline"
              onPress={() => {
                showProductFormPending();
              }}
            />
          </View>
        );
      })}
    </VendorScreen>
  );
}
