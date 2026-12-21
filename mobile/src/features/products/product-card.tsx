import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useCartStore } from '@/entities/cart/store';
import type { ProductCard as Product } from '@/services/products';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type ProductCardProps = {
  onPress?: () => void;
  onAddToCart?: () => void;
  showAddToCart?: boolean;
  homeLayout?: boolean;
  product: Product;
};

function formatPrice(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function ProductCard({
  onPress,
  onAddToCart,
  showAddToCart = true,
  homeLayout = false,
  product,
}: ProductCardProps) {
  const router = useRouter();
  const addItem = useCartStore((state) => state.addItem);
  const [isAddingLocal, setIsAddingLocal] = useState(false);

  const handlePress = () => {
    if (onPress) {
      onPress();
      return;
    }
    router.push({ pathname: '/product/[id]', params: { id: product.slug || product.id } });
  };

  const handleAddToCartPress = () => {
    if (isAddingLocal) return;
    if (onAddToCart) {
      onAddToCart();
      return;
    }

    const variantId = product.defaultVariantId;
    if (!variantId) {
      handlePress();
      return;
    }
    setIsAddingLocal(true);
    void addItem({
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
    })
      .catch(() => undefined)
      .finally(() => {
        setIsAddingLocal(false);
      });
  };

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityLabel={`Xem chi tiết ${product.name}`}
        accessibilityRole="button"
        onPress={handlePress}
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        <View style={homeLayout ? styles.homeImageWrapper : undefined}>
          {product.thumbnail ? (
            <Image
              accessibilityLabel={product.thumbnail.altText}
              resizeMode="cover"
              source={{ uri: product.thumbnail.url }}
              style={styles.image}
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons color={COLORS.primary} name="leaf-outline" size={28} />
            </View>
          )}
          {homeLayout ? (
            <View style={styles.homeBadge}>
              <Ionicons color={COLORS.textMuted} name="star-outline" size={12} />
              <Text style={styles.homeBadgeLabel}>OCOP {product.ocopStarRating}★</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.content}>
          {!homeLayout ? (
            <View style={styles.badge}>
              <Ionicons color={COLORS.primary} name="star" size={12} />
              <Text style={styles.badgeLabel}>OCOP {product.ocopStarRating}★</Text>
            </View>
          ) : null}
          <Text ellipsizeMode="tail" numberOfLines={2} style={styles.name}>
            {product.name}
          </Text>
          {homeLayout ? (
            <>
              <View style={styles.homeMetaRow}>
                <View style={styles.homeOrigin}>
                  <Ionicons color={COLORS.primary} name="location-outline" size={12} />
                  <Text ellipsizeMode="tail" numberOfLines={1} style={styles.origin}>
                    {product.origin?.provinceName ?? product.vendor.displayName}
                  </Text>
                </View>
                <View style={styles.rating}>
                  <Ionicons color={COLORS.goldStar} name="star" size={12} />
                  <Text style={styles.homeRatingValue}>
                    {product.ratingAverage === null ? '—' : product.ratingAverage.toFixed(1)}
                  </Text>
                </View>
              </View>
              <View style={styles.homePriceRow}>
                <Text style={styles.price}>
                  {formatPrice(product.priceMinor, product.currencyCode)}
                </Text>
                <Text ellipsizeMode="tail" numberOfLines={1} style={styles.sold}>
                  Đã bán {product.soldCount}
                </Text>
              </View>
            </>
          ) : (
            <>
              <Text ellipsizeMode="tail" numberOfLines={1} style={styles.origin}>
                {product.origin?.provinceName ?? product.vendor.displayName}
              </Text>
              <View style={styles.meta}>
                <View style={styles.rating}>
                  <Ionicons color={COLORS.goldStar} name="star" size={13} />
                  <Text style={styles.ratingValue}>
                    {product.ratingAverage === null ? '—' : product.ratingAverage.toFixed(1)}
                  </Text>
                  <Text style={styles.ratingCount}>({product.ratingCount})</Text>
                </View>
                <Text ellipsizeMode="tail" numberOfLines={1} style={styles.sold}>
                  Đã bán {product.soldCount}
                </Text>
              </View>
              <Text style={styles.price}>
                {formatPrice(product.priceMinor, product.currencyCode)}
              </Text>
            </>
          )}
        </View>
      </Pressable>
      {showAddToCart ? (
        <Pressable
          accessibilityLabel={`Thêm ${product.name} vào giỏ hàng`}
          accessibilityRole="button"
          accessibilityState={{ busy: isAddingLocal, disabled: isAddingLocal }}
          disabled={isAddingLocal}
          onPress={handleAddToCartPress}
          style={({ pressed }) => [styles.addToCart, pressed && styles.pressed]}
        >
          {isAddingLocal ? (
            <ActivityIndicator color={COLORS.primary} size="small" />
          ) : (
            <Ionicons color={COLORS.primary} name="cart-outline" size={14} />
          )}
          <Text ellipsizeMode="tail" numberOfLines={1} style={styles.addToCartLabel}>
            {isAddingLocal ? 'Đang thêm...' : 'Thêm vào giỏ'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  image: {
    aspectRatio: 1.05,
    backgroundColor: COLORS.mintContainer,
    width: '100%',
  },
  homeImageWrapper: {
    margin: SPACING.sm,
    marginBottom: 0,
    overflow: 'hidden',
    position: 'relative',
    borderRadius: RADIUS.md,
  },
  homeBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xs,
    flexDirection: 'row',
    gap: 2,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    position: 'absolute',
    right: SPACING.xs,
    top: SPACING.xs,
  },
  homeBadgeLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  imagePlaceholder: {
    alignItems: 'center',
    aspectRatio: 1.05,
    backgroundColor: COLORS.mintContainer,
    justifyContent: 'center',
    width: '100%',
  },
  content: {
    gap: SPACING.xs,
    padding: SPACING.sm,
  },
  badge: {
    maxWidth: '100%',
    flexWrap: 'wrap',
    alignSelf: 'flex-start',
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.full,
    flexDirection: 'row',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  badgeLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  name: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    minHeight: 32,
  },
  origin: {
    color: COLORS.textMuted,
    flexShrink: 1,
    fontSize: FONT_SIZE.xs,
  },
  homeMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  homeOrigin: {
    alignItems: 'center',
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    gap: 2,
  },
  homeRatingValue: {
    color: COLORS.goldStar,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  homePriceRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  meta: {
    flexWrap: 'wrap',
    gap: SPACING.xs,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rating: {
    maxWidth: '100%',
    flexWrap: 'wrap',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  ratingValue: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  ratingCount: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  sold: {
    color: COLORS.textMuted,
    flexShrink: 1,
    fontSize: FONT_SIZE.xs,
    marginLeft: SPACING.xs,
  },
  price: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
  addToCart: {
    alignItems: 'center',
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    gap: SPACING.xs,
    justifyContent: 'center',
    marginHorizontal: SPACING.sm,
    marginBottom: SPACING.sm,
    minHeight: 32,
  },
  addToCartLabel: {
    flexShrink: 1,
    textAlign: 'center',
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.86,
  },
});
