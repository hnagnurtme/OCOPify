import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/services/api-client';
import { getProductBySlug } from '@/services/products';
import type { ProductDetail, PublicImage } from '@/services/products';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

function formatPrice(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function ProductDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const galleryRef = useRef<FlatList<PublicImage> | null>(null);
  const [product, setProduct] = useState<ProductDetail>();
  const [selectedVariantId, setSelectedVariantId] = useState<string>();
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();

  const loadProduct = useCallback(
    () =>
      id
        ? getProductBySlug(id)
        : Promise.reject<ProductDetail>(
            new ApiError('Không tìm thấy mã sản phẩm trong đường dẫn.'),
          ),
    [id],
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

    loadProduct()
      .then((result) => {
        if (isActive) {
          applyProduct(result);
        }
      })
      .catch((error: unknown) => {
        if (isActive) {
          handleLoadError(error);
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
    setIsLoading(true);
    setLoadError(undefined);
    void loadProduct()
      .then(applyProduct)
      .catch(handleLoadError)
      .finally(() => setIsLoading(false));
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

  return (
    <View style={styles.screen}>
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
        <Text numberOfLines={1} style={styles.headerTitle}>
          Chi tiết sản phẩm
        </Text>
        <Pressable
          accessibilityLabel="Chia sẻ sản phẩm"
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => Alert.alert('Chia sẻ', 'Tính năng chia sẻ chưa được kết nối.')}
          style={styles.topBarButton}
        >
          <Ionicons color={COLORS.textPrimary} name="share-social-outline" size={21} />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {images.length > 0 ? (
          <FlatList
            ref={galleryRef}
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
                style={styles.heroImage}
              />
            )}
            showsHorizontalScrollIndicator={false}
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <Ionicons color={COLORS.primary} name="image-outline" size={36} />
            <Text style={styles.imagePlaceholderText}>Chưa có hình ảnh sản phẩm</Text>
          </View>
        )}

        {images.length > 1 ? (
          <View style={styles.galleryFooter}>
            <View style={styles.thumbnailRow}>
              {images.map((image, index) => (
                <Pressable
                  accessibilityLabel={`Xem hình ${index + 1}`}
                  accessibilityRole="button"
                  key={`${image.url}-thumbnail`}
                  onPress={() => {
                    galleryRef.current?.scrollToIndex({ index, animated: true });
                    setActiveImageIndex(index);
                  }}
                  style={[styles.thumbnail, activeImageIndex === index && styles.thumbnailActive]}
                >
                  <Image resizeMode="cover" source={{ uri: image.url }} style={styles.thumbnailImage} />
                </Pressable>
              ))}
            </View>
            <Text style={styles.imageCounter}>
              {activeImageIndex + 1}/{images.length}
            </Text>
          </View>
        ) : null}

        <View style={styles.summary}>
          <View style={styles.tagRow}>
            <View style={styles.softTag}>
              <Text style={styles.softTagText}>OCOP {product.ocopStarRating}★</Text>
            </View>
            <Text style={styles.categoryText}>{product.category.name}</Text>
          </View>
          <Text style={styles.productName}>{product.name}</Text>
          <View style={styles.ratingRow}>
            <Ionicons color={COLORS.goldStar} name="star" size={15} />
            <Text style={styles.ratingValue}>
              {product.ratingAverage === null ? 'Chưa có đánh giá' : product.ratingAverage.toFixed(1)}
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
          {displayPrice !== undefined && displayCurrency ? (
            <Text style={styles.price}>{formatPrice(displayPrice, displayCurrency)}</Text>
          ) : null}
        </View>

        {product.variants.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Chọn phân loại</Text>
            <View style={styles.variantList}>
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
                      <Text style={[styles.variantLabel, isSelected && styles.variantLabelSelected]}>
                        {variant.name}
                      </Text>
                      <Text style={styles.variantSku}>{variant.sku}</Text>
                    </View>
                    <View style={styles.variantDetailsRight}>
                      <Text style={[styles.variantPrice, isSelected && styles.variantLabelSelected]}>
                        {formatPrice(variant.priceMinor, variant.currencyCode)}
                      </Text>
                      <Text style={styles.stockLabel}>Còn {variant.stockQuantity}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.vendorCard}>
          <View style={styles.vendorIcon}>
            <Ionicons color={COLORS.primary} name="business-outline" size={20} />
          </View>
          <View style={styles.vendorDetails}>
            <Text style={styles.vendorCaption}>Gian hàng OCOP</Text>
            <Text style={styles.vendorName}>{product.vendor.displayName}</Text>
            {product.origin ? (
              <Text style={styles.originText}>{product.origin.provinceName}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mô tả sản phẩm</Text>
          <Text style={styles.bodyText}>{product.description}</Text>
        </View>

        <View style={styles.certificationCard}>
          <View style={styles.certificationHeading}>
            <Ionicons color={COLORS.primary} name="ribbon-outline" size={20} />
            <Text style={styles.sectionTitle}>Chứng nhận OCOP</Text>
          </View>
          <Text style={styles.certificationRating}>
            OCOP {product.certification.starRating} sao
          </Text>
          <Text style={styles.certificationText}>
            Số chứng nhận: {product.certification.certificateNumber}
          </Text>
          <Text style={styles.certificationText}>
            Cơ quan cấp: {product.certification.issuingAuthority}
          </Text>
          <Text style={styles.certificationText}>
            Hiệu lực: {product.certification.issuedAt} – {product.certification.expiresAt}
          </Text>
          {product.certification.documentUrl ? (
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                Alert.alert(
                  'Chứng nhận',
                  `Tài liệu chứng nhận: ${product.certification.documentUrl}`,
                )
              }
            >
              <Text style={styles.documentLink}>Xem tài liệu chứng nhận</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.reviewSection}>
          <Text style={styles.sectionTitle}>Đánh giá sản phẩm</Text>
          {product.ratingCount > 0 ? (
            <View style={styles.reviewSummary}>
              <Text style={styles.reviewScore}>
                {product.ratingAverage === null ? '—' : product.ratingAverage.toFixed(1)}
              </Text>
              <View style={styles.reviewSummaryDetails}>
                <View style={styles.starsRow}>
                  {Array.from({ length: 5 }, (_, index) => (
                    <Ionicons
                      color={COLORS.goldStar}
                      key={index}
                      name="star"
                      size={15}
                    />
                  ))}
                </View>
                <Text style={styles.reviewCount}>{product.ratingCount} đánh giá</Text>
              </View>
            </View>
          ) : (
            <Text style={styles.bodyText}>Sản phẩm chưa có đánh giá.</Text>
          )}
        </View>
      </ScrollView>

      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, SPACING.md) }]}>
        <Pressable
          accessibilityLabel="Nhắn tin cho gian hàng"
          accessibilityRole="button"
          onPress={() => Alert.alert('Nhắn tin', 'Tính năng nhắn tin chưa được kết nối.')}
          style={styles.contactButton}
        >
          <Ionicons color={COLORS.primary} name="chatbubble-ellipses-outline" size={21} />
          <Text style={styles.contactLabel}>Chat</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Thêm sản phẩm vào giỏ hàng"
          accessibilityRole="button"
          onPress={() => Alert.alert('Giỏ hàng', 'Giỏ hàng chưa được kết nối với máy chủ.')}
          style={({ pressed }) => [styles.addButton, pressed && styles.buttonPressed]}
        >
          <Ionicons color={COLORS.surface} name="cart-outline" size={19} />
          <Text style={styles.addButtonLabel}>Thêm vào giỏ</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: COLORS.surface,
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
    fontSize: FONT_SIZE.base,
  },
  errorText: {
    color: COLORS.error,
    fontSize: FONT_SIZE.base,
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
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  backLink: {
    padding: SPACING.md,
  },
  backLinkText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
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
  headerTitle: {
    color: COLORS.textPrimary,
    flex: 1,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    marginHorizontal: SPACING.md,
    textAlign: 'center',
  },
  content: {
    paddingBottom: SPACING.xxxl,
  },
  heroImage: {
    aspectRatio: 1.12,
    backgroundColor: COLORS.mintContainer,
    width: '100%',
  },
  imagePlaceholder: {
    alignItems: 'center',
    aspectRatio: 1.12,
    backgroundColor: COLORS.mintContainer,
    gap: SPACING.md,
    justifyContent: 'center',
  },
  imagePlaceholderText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  galleryFooter: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
  },
  thumbnailRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  thumbnail: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    height: 54,
    overflow: 'hidden',
    width: 58,
  },
  thumbnailActive: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  thumbnailImage: {
    height: '100%',
    width: '100%',
  },
  imageCounter: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  summary: {
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xl,
  },
  tagRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.md,
  },
  softTag: {
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  softTagText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  categoryText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  productName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
    lineHeight: 29,
  },
  ratingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  ratingValue: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  ratingCount: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  ratingDivider: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  soldText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  price: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xxxl,
    fontWeight: '700',
  },
  section: {
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xl,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  variantList: {
    gap: SPACING.md,
  },
  variantOption: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 54,
    paddingHorizontal: SPACING.md,
  },
  variantOptionSelected: {
    backgroundColor: COLORS.mintContainer,
    borderColor: COLORS.primary,
  },
  variantDetails: {
    gap: 2,
  },
  variantDetailsRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  variantLabel: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
  },
  variantLabelSelected: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  variantSku: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  variantPrice: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  stockLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  vendorCard: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.xl,
    flexDirection: 'row',
    gap: SPACING.md,
    marginHorizontal: SPACING.xl,
    marginTop: SPACING.xl,
    padding: SPACING.lg,
  },
  vendorIcon: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  vendorDetails: {
    flex: 1,
    gap: 2,
  },
  vendorCaption: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  vendorName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  originText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  bodyText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    lineHeight: 21,
  },
  certificationCard: {
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.xl,
    gap: SPACING.md,
    marginHorizontal: SPACING.xl,
    marginTop: SPACING.xl,
    padding: SPACING.lg,
  },
  certificationHeading: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.md,
  },
  certificationRating: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  certificationText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.sm,
  },
  documentLink: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  reviewSection: {
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xl,
  },
  reviewSummary: {
    alignItems: 'center',
    backgroundColor: COLORS.goldBg,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    gap: SPACING.lg,
    padding: SPACING.md,
  },
  reviewScore: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  reviewSummaryDetails: {
    gap: SPACING.xs,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 2,
  },
  reviewCount: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  bottomBar: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
  },
  contactButton: {
    alignItems: 'center',
    borderColor: COLORS.primary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    height: 48,
    justifyContent: 'center',
    width: 64,
  },
  contactLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  addButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    flex: 1,
    flexDirection: 'row',
    gap: SPACING.md,
    height: 48,
    justifyContent: 'center',
  },
  addButtonLabel: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  buttonPressed: {
    opacity: 0.86,
  },
});
