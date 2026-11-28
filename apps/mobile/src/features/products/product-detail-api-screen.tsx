import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

import { useCartStore } from '@/entities/cart';
import { ApiError, apiRequest } from '@/services/api-client';
import { getProductBySlug, getProducts } from '@/services/products';
import type { ProductCard as Product, ProductDetail, PublicImage } from '@/services/products';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type DetailTab = 'specifications' | 'story' | 'reviews';
interface SpecificationRowProps {
  label: string;
  value: string;
  isLast?: boolean;
}

function firstText(...values: (string | null | undefined)[]): string | undefined {
  return values.find(
    (value): value is string => value !== null && value !== undefined && value !== '',
  );
}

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
        if (isActive)
          setError(reason instanceof Error ? reason.message : 'Không thể tải sản phẩm.');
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
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            router.push('/search');
          }}
          style={styles.discoveryLink}
        >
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
          ListEmptyComponent={
            <Text style={styles.detailSubtitle}>Chưa có sản phẩm khác để khám phá.</Text>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Xem ${item.name}`}
              onPress={() => {
                router.push({ pathname: '/product/[id]', params: { id: item.slug } });
              }}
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
                <Text ellipsizeMode="tail" numberOfLines={2} style={styles.discoveryProductName}>
                  {item.name}
                </Text>
                <Text ellipsizeMode="tail" numberOfLines={1} style={styles.detailSubtitle}>
                  {item.origin?.provinceName ?? item.vendor.displayName}
                </Text>
                <Text style={styles.discoveryPrice}>
                  {formatPrice(item.priceMinor, item.currencyCode)}
                </Text>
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
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);
  const isAddingToCart = useCartStore((state) => state.isAdding);
  const isBuyingNow = useCartStore((state) => state.isBuyingNow);
  const cartActionError = useCartStore((state) => state.error);
  const cartTotalQuantity = useCartStore((state) => state.totalQuantity);
  const addItemToCart = useCartStore((state) => state.addItem);
  const fetchCart = useCartStore((state) => state.fetchCart);
  const selectItemForCheckout = useCartStore((state) => state.selectItemForCheckout);
  const clearCartError = useCartStore((state) => state.clearError);

  const loadProduct = useCallback(
    () =>
      productSlug
        ? getProductBySlug(productSlug)
        : Promise.reject<ProductDetail>(
            new ApiError('Không tìm thấy mã sản phẩm trong đường dẫn.'),
          ),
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

  useEffect(() => {
    clearCartError();
    return () => {
      clearCartError();
    };
  }, [clearCartError, productSlug]);

  useEffect(() => {
    const productId = product?.id;
    if (!productId) return;
    void apiRequest('/api/recommendations/interactions', {
      method: 'POST',
      body: {
        productId,
        action: 'VIEW',
      },
    }).catch(() => undefined);
  }, [product?.id]);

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
  const originalPrice = selectedVariant
    ? selectedVariant.originalPriceMinor
    : product?.originalPriceMinor;
  const resolvedVariantId = selectedVariant?.id ?? product?.defaultVariantId ?? '';
  const isCartBusy = isAddingToCart || isBuyingNow;

  const handleAddToCart = async () => {
    if (!product || isCartBusy) return;
    try {
      await addItemToCart({
        variantId: resolvedVariantId,
        quantity,
        buyNow: false,
        productFallback: {
          id: resolvedVariantId,
          variantId: resolvedVariantId,
          name: product.name,
          variant: selectedVariant?.name ?? product.defaultVariantName,
          priceMinor: displayPrice ?? product.priceMinor,
          oldPriceMinor: originalPrice ?? null,
          thumbnailUrl: images[0]?.url ?? null,
          vendorName: product.vendor.displayName,
        },
      });
    } catch {
      // Unified Toast notification is triggered by useCartStore
    }
  };

  const handleBuyNow = async () => {
    if (!product || isCartBusy) return;
    try {
      await addItemToCart({
        variantId: resolvedVariantId,
        quantity,
        buyNow: true,
        productFallback: {
          id: resolvedVariantId,
          variantId: resolvedVariantId,
          name: product.name,
          variant: selectedVariant?.name ?? product.defaultVariantName,
          priceMinor: displayPrice ?? product.priceMinor,
          oldPriceMinor: originalPrice ?? null,
          thumbnailUrl: images[0]?.url ?? null,
          vendorName: product.vendor.displayName,
        },
      });
      await fetchCart().catch(() => undefined);
      selectItemForCheckout(resolvedVariantId);
      router.push('/checkout');
    } catch {
      // Unified Toast notification is triggered by useCartStore
    }
  };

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
      <View style={[styles.topBar, { minHeight: 48 + insets.top, paddingTop: insets.top }]}>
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
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
          source={require('../../../assets/images/figma/logo_header.png') as ImageSourcePropType}
          style={styles.headerLogo}
        />
        <Pressable
          accessibilityLabel="Mở giỏ hàng"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => {
            router.push('/cart');
          }}
          style={styles.topBarButton}
        >
          <Ionicons color={COLORS.textPrimary} name="cart-outline" size={21} />
          {cartTotalQuantity > 0 ? (
            <View style={styles.topBarCartBadge}>
              <Text style={styles.topBarCartBadgeText}>{cartTotalQuantity}</Text>
            </View>
          ) : null}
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
              key={`gallery-${String(screenWidth)}`}
              initialScrollIndex={Math.min(activeImageIndex, images.length - 1)}
              getItemLayout={(_, index) => ({
                length: screenWidth,
                offset: index * screenWidth,
                index,
              })}
              style={{ height: screenWidth / 1.1, flexGrow: 0 }}
              data={images}
              horizontal
              keyExtractor={(image, index) => `${image.url}-${String(index)}`}
              onMomentumScrollEnd={handleGalleryScroll}
              pagingEnabled
              renderItem={({ item, index }) => (
                <Image
                  accessibilityLabel={item.altText || `${product.name}, hình ${String(index + 1)}`}
                  resizeMode="cover"
                  source={{ uri: item.url }}
                  style={[styles.heroImage, { width: screenWidth, height: screenWidth / 1.1 }]}
                />
              )}
              showsHorizontalScrollIndicator={false}
            />
          ) : (
            <View
              style={[styles.imagePlaceholder, { width: screenWidth, height: screenWidth / 1.1 }]}
            >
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
            keyExtractor={(image, index) => `${image.url}-thumbnail-${String(index)}`}
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityLabel={`Xem hình ${String(index + 1)}`}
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
                <Image
                  resizeMode="cover"
                  source={{ uri: item.url }}
                  style={styles.thumbnailImage}
                />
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
              {product.ratingAverage === null
                ? 'Chưa có đánh giá'
                : product.ratingAverage.toFixed(1)}
            </Text>
            {product.ratingCount > 0 ? (
              <Text style={styles.ratingCount}>({product.ratingCount} đánh giá)</Text>
            ) : null}
            {product.soldCount > 0 ? (
              <>
                <Text style={styles.ratingDivider}>·</Text>
                <Text style={styles.soldText}>Đã bán {product.soldCount}</Text>
              </>
            ) : null}
          </View>
          {product.summary.trim() ? (
            <Text ellipsizeMode="tail" numberOfLines={3} style={styles.summaryText}>
              {product.summary}
            </Text>
          ) : null}
          <View style={styles.pricePanel}>
            <View style={styles.pricePanelHeading}>
              <Text style={styles.priceCaption}>Giá sản phẩm</Text>
              <Text ellipsizeMode="tail" numberOfLines={1} style={styles.priceVariant}>
                {selectedVariant?.name ?? product.defaultVariantName}
              </Text>
            </View>
            <View style={styles.priceRow}>
              {displayPrice !== undefined && displayCurrency ? (
                <Text style={styles.price}>{formatPrice(displayPrice, displayCurrency)}</Text>
              ) : null}
              {typeof originalPrice === 'number' &&
              displayPrice !== undefined &&
              originalPrice > displayPrice ? (
                <>
                  <Text style={styles.originalPrice}>
                    {formatPrice(originalPrice, displayCurrency ?? product.currencyCode)}
                  </Text>
                  <View style={styles.discountBadge}>
                    <Text style={styles.discountLabel}>
                      −{Math.round((1 - displayPrice / originalPrice) * 100)}%
                    </Text>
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
                    onPress={() => {
                      setSelectedVariantId(variant.id);
                    }}
                    style={[styles.variantOption, isSelected && styles.variantOptionSelected]}
                  >
                    <View style={styles.variantDetails}>
                      <View style={styles.variantOptionHeading}>
                        <Text
                          style={[styles.variantLabel, isSelected && styles.variantLabelSelected]}
                        >
                          {variant.name}
                        </Text>
                        {isSelected ? (
                          <Ionicons name="checkmark-circle" size={18} color={COLORS.primary} />
                        ) : null}
                      </View>
                      <Text
                        style={[styles.variantPrice, isSelected && styles.variantLabelSelected]}
                      >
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
                  onPress={() => {
                    setQuantity((previous) => Math.max(1, previous - 1));
                  }}
                  style={styles.quantityButton}
                >
                  <Ionicons color={COLORS.textPrimary} name="remove" size={16} />
                </Pressable>
                <Text style={styles.quantityValue}>{quantity}</Text>
                <Pressable
                  accessibilityLabel="Tăng số lượng"
                  accessibilityRole="button"
                  onPress={() => {
                    setQuantity((previous) => previous + 1);
                  }}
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
              <Text numberOfLines={2} ellipsizeMode="tail" style={styles.vendorName}>
                {product.vendor.displayName}
              </Text>
              <View style={styles.vendorMeta}>
                <Ionicons color={COLORS.textMuted} name="location-outline" size={12} />
                <Text style={styles.originText}>
                  {product.origin?.provinceName ?? 'Hợp tác xã OCOP'}
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.vendorBadges}>
            <View style={styles.vendorCertification}>
              <Ionicons name="ribbon-outline" color={COLORS.primary} size={15} />
              <Text style={styles.vendorRating}>OCOP {product.ocopStarRating} sao</Text>
            </View>
            <Text ellipsizeMode="tail" numberOfLines={1} style={styles.vendorCategory}>
              {product.category.name}
            </Text>
          </View>
          <View style={styles.vendorActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                router.push({ pathname: '/vendor/[id]', params: { id: product.vendor.id } });
              }}
              style={({ pressed }) => [styles.vendorButton, pressed && styles.buttonPressed]}
            >
              <Ionicons name="storefront-outline" size={17} color={COLORS.primary} />
              <Text style={styles.vendorButtonLabel}>Xem gian hàng</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                router.push({
                  pathname: '/chat/[vendorId]',
                  params: {
                    vendorId: product.vendor.id,
                    vendorSlug: product.vendor.slug,
                    vendorName: product.vendor.displayName,
                    productId: product.id,
                    productSlug: product.slug,
                    productName: product.name,
                    productPriceMinor: String(displayPrice ?? product.priceMinor),
                    ...(images[0]?.url ? { productThumbnailUrl: images[0].url } : {}),
                    productStarRating: String(product.ocopStarRating),
                  },
                });
              }}
              style={({ pressed }) => [styles.contactButton, pressed && styles.buttonPressed]}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={17} color={COLORS.primary} />
              <Text style={styles.contactButtonLabel}>Chat với HTX</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.tabs}>
          {(
            [
              ['specifications', 'Thông tin'],
              ['story', 'Câu chuyện'],
              ['reviews', `Đánh giá (${String(product.ratingCount)})`],
            ] as const
          ).map(([tab, label]) => {
            const isSelected = selectedTab === tab;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                key={tab}
                onPress={() => {
                  setSelectedTab(tab);
                }}
                style={[styles.tab, isSelected && styles.tabSelected]}
              >
                <Text style={[styles.tabLabel, isSelected && styles.tabLabelSelected]}>
                  {label}
                </Text>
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
              <SpecificationRow
                label="Phân loại"
                value={selectedVariant?.name ?? product.defaultVariantName}
              />
              <SpecificationRow
                label="Chứng nhận OCOP"
                value={`OCOP ${String(product.certification.starRating)} Sao`}
              />
              <SpecificationRow
                label="Số chứng nhận"
                value={product.certification.certificateNumber}
              />
              <SpecificationRow
                label="Cơ quan cấp"
                value={product.certification.issuingAuthority}
              />
              <SpecificationRow
                label="Thời hạn chứng nhận"
                value={`${product.certification.issuedAt} – ${product.certification.expiresAt}`}
                isLast
              />
            </View>
            {product.certification.documentUrl ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => {
                  const docUrl = product.certification.documentUrl;
                  if (docUrl) {
                    void Linking.openURL(docUrl).catch(() => {
                      useCartStore
                        .getState()
                        .showToast('Không thể mở tài liệu chứng nhận trên thiết bị.', 'error');
                    });
                  }
                }}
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
                  <Text style={styles.storyCaptionText}>
                    {product.origin?.provinceName ?? product.category.name}
                  </Text>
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
              <Text style={styles.detailSubtitle}>
                {product.ratingCount} đánh giá từ khách hàng
              </Text>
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
                              : product.ratingAverage !== null &&
                                  index + 0.5 <= product.ratingAverage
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
                {product.reviews.length > 0 ? (
                  <View style={styles.reviewsList}>
                    {product.reviews.map((rev) => (
                      <View key={rev.id} style={styles.reviewItemCard}>
                        <View style={styles.reviewItemHeader}>
                          <View style={styles.reviewAuthorRow}>
                            <View style={styles.reviewAvatar}>
                              <Text style={styles.reviewAvatarText}>
                                {rev.authorName.slice(0, 1).toUpperCase()}
                              </Text>
                            </View>
                            <View style={styles.reviewAuthorMeta}>
                              <Text style={styles.reviewAuthorName}>{rev.authorName}</Text>
                              <View style={styles.reviewSubRow}>
                                <View style={styles.starsRow}>
                                  {Array.from({ length: 5 }, (_, idx) => (
                                    <Ionicons
                                      key={idx}
                                      name={idx < rev.rating ? 'star' : 'star-outline'}
                                      size={12}
                                      color={COLORS.flashSaleOrange}
                                    />
                                  ))}
                                </View>
                                {rev.isVerifiedPurchase ? (
                                  <View style={styles.verifiedBadge}>
                                    <Ionicons
                                      name="checkmark-circle"
                                      size={12}
                                      color={COLORS.primary}
                                    />
                                    <Text style={styles.verifiedBadgeText}>Đã mua hàng OCOP</Text>
                                  </View>
                                ) : null}
                              </View>
                            </View>
                          </View>
                          <Text style={styles.reviewDateText}>
                            {new Date(rev.createdAt).toLocaleDateString('vi-VN')}
                          </Text>
                        </View>

                        {rev.variantName ? (
                          <Text style={styles.reviewVariantText}>Phân loại: {rev.variantName}</Text>
                        ) : null}

                        {rev.content ? (
                          <Text style={styles.reviewBodyText}>{rev.content}</Text>
                        ) : null}

                        {rev.media.length > 0 ? (
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.reviewMediaRow}
                          >
                            {rev.media.map((m) => (
                              <Pressable
                                key={m.id}
                                accessibilityRole="button"
                                accessibilityLabel="Xem ảnh đánh giá phóng to"
                                onPress={() => {
                                  setLightboxImageUrl(m.url);
                                }}
                                style={styles.reviewMediaThumbWrap}
                              >
                                <Image
                                  source={{ uri: firstText(m.thumbnailUrl) ?? m.url }}
                                  style={styles.reviewMediaThumb}
                                />
                                <View style={styles.reviewMediaZoomBadge}>
                                  <Ionicons name="expand-outline" size={11} color="#FFFFFF" />
                                </View>
                              </Pressable>
                            ))}
                          </ScrollView>
                        ) : null}

                        {rev.vendorReply ? (
                          <View style={styles.vendorReplyBox}>
                            <Text style={styles.vendorReplyTitle}>
                              Phản hồi từ Hợp tác xã ({product.vendor.displayName})
                            </Text>
                            <Text style={styles.vendorReplyBody}>{rev.vendorReply.content}</Text>
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.reviewNotice}>
                    <Ionicons color={COLORS.primary} name="information-circle-outline" size={19} />
                    <Text style={styles.reviewNoticeText}>
                      Điểm tổng hợp từ {product.ratingCount} đánh giá. Nhận xét chi tiết hiện chưa
                      có.
                    </Text>
                  </View>
                )}
              </>
            ) : (
              <View style={styles.noReviews}>
                <Ionicons color={COLORS.textMuted} name="chatbubble-ellipses-outline" size={24} />
                <Text style={styles.noReviewsTitle}>Chưa có đánh giá</Text>
                <Text style={styles.noReviewsText}>
                  Hãy quay lại sau để xem nhận xét từ khách hàng.
                </Text>
              </View>
            )}
          </View>
        )}
        <ProductDiscovery currentId={product.id} />
      </ScrollView>

      <View
        onLayout={(event) => {
          setBottomBarHeight(event.nativeEvent.layout.height);
        }}
        style={[
          styles.bottomBarContainer,
          {
            left: insets.left,
            right: insets.right,
            paddingBottom: Math.max(insets.bottom, SPACING.md),
          },
        ]}
      >
        {cartActionError ? (
          <View accessibilityRole="alert" style={styles.cartErrorBanner}>
            <Ionicons color={COLORS.error} name="alert-circle-outline" size={16} />
            <Text style={styles.cartErrorText}>{cartActionError}</Text>
          </View>
        ) : null}
        <View style={styles.bottomBarRow}>
          <Pressable
            accessibilityLabel="Thêm sản phẩm vào giỏ hàng"
            accessibilityRole="button"
            accessibilityState={{ busy: isAddingToCart, disabled: isCartBusy }}
            disabled={isCartBusy}
            onPress={() => void handleAddToCart()}
            style={({ pressed }) => [
              styles.addButton,
              isCartBusy && styles.buttonDisabled,
              pressed && styles.buttonPressed,
            ]}
          >
            {isAddingToCart ? (
              <ActivityIndicator color={COLORS.primary} size="small" />
            ) : (
              <Ionicons color={COLORS.primary} name="cart-outline" size={18} />
            )}
            <Text style={styles.addButtonLabel}>
              {isAddingToCart ? 'Đang thêm...' : 'Thêm vào giỏ'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityLabel="Mua sản phẩm ngay"
            accessibilityRole="button"
            accessibilityState={{ busy: isBuyingNow, disabled: isCartBusy }}
            disabled={isCartBusy}
            onPress={() => void handleBuyNow()}
            style={({ pressed }) => [
              styles.buyButton,
              isCartBusy && styles.buttonDisabled,
              pressed && styles.buttonPressed,
            ]}
          >
            {isBuyingNow ? <ActivityIndicator color={COLORS.surface} size="small" /> : null}
            <Text style={styles.buyButtonLabel}>{isBuyingNow ? 'Đang xử lý...' : 'Mua ngay'}</Text>
            {!isBuyingNow ? (
              <Ionicons name="arrow-forward" size={18} color={COLORS.surface} />
            ) : null}
          </Pressable>
        </View>
      </View>

      <Modal
        visible={Boolean(lightboxImageUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setLightboxImageUrl(null);
        }}
      >
        <View style={styles.lightboxBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng ảnh phóng to"
            onPress={() => {
              setLightboxImageUrl(null);
            }}
            style={[styles.lightboxCloseBtn, { top: Math.max(insets.top + 12, 24) }]}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
          {lightboxImageUrl ? (
            <Image
              source={{ uri: lightboxImageUrl }}
              resizeMode="contain"
              style={styles.lightboxFullImage}
            />
          ) : null}
        </View>
      </Modal>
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
    paddingVertical: 8,
    alignItems: 'center',
    minHeight: 44,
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
    flexWrap: 'wrap',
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
  bottomBarContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
  },
  bottomBarRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.md,
  },
  cartErrorBanner: {
    alignItems: 'center',
    backgroundColor: '#FFF5F5',
    borderColor: '#F3C6C6',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  cartErrorText: {
    color: COLORS.error,
    flex: 1,
    fontSize: FONT_SIZE.sm,
    lineHeight: 18,
  },
  topBarCartBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.flashSaleOrange,
    borderRadius: 8,
    height: 16,
    justifyContent: 'center',
    minWidth: 16,
    paddingHorizontal: 3,
    position: 'absolute',
    right: 2,
    top: 2,
  },
  topBarCartBadgeText: {
    color: COLORS.surface,
    fontSize: 9,
    fontWeight: '700',
  },
  buttonDisabled: {
    opacity: 0.65,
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
  reviewsList: {
    gap: SPACING.md,
  },
  reviewItemCard: {
    backgroundColor: COLORS.background,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    gap: SPACING.sm,
    padding: SPACING.lg,
  },
  reviewItemHeader: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  reviewAuthorRow: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  reviewAvatar: {
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    borderRadius: 18,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  reviewAvatarText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  reviewAuthorMeta: {
    flex: 1,
    gap: 2,
  },
  reviewAuthorName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  reviewSubRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  verifiedBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.full,
    flexDirection: 'row',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  verifiedBadgeText: {
    color: COLORS.primary,
    fontSize: 10,
    fontWeight: '700',
  },
  reviewDateText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  reviewVariantText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  reviewBodyText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
  },
  reviewMediaRow: {
    gap: SPACING.sm,
    paddingTop: 4,
  },
  reviewMediaThumbWrap: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    height: 76,
    overflow: 'hidden',
    position: 'relative',
    width: 76,
  },
  reviewMediaThumb: {
    height: '100%',
    width: '100%',
  },
  reviewMediaZoomBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    borderRadius: 10,
    bottom: 4,
    height: 20,
    justifyContent: 'center',
    position: 'absolute',
    right: 4,
    width: 20,
  },
  vendorReplyBox: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    gap: 4,
    marginTop: 4,
    padding: SPACING.md,
  },
  vendorReplyTitle: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  vendorReplyBody: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.sm,
    lineHeight: 19,
  },
  lightboxBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(2, 6, 23, 0.92)',
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  lightboxCloseBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    position: 'absolute',
    right: 20,
    width: 44,
    zIndex: 10,
  },
  lightboxFullImage: {
    height: '82%',
    width: '100%',
  },
});
