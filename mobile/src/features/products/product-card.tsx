import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRef, useState } from 'react';

import type { ProductCard as Product } from '@/services/products';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type ProductCardProps = {
  onPress: () => void;
  product: Product;
  onAddToCart?: () => void | Promise<void>;
};

function formatPrice(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function ProductCard({ onPress, product, onAddToCart }: ProductCardProps) {
  const [isAdding, setIsAdding] = useState(false);
  const isPending = useRef(false);
  const handleAdd = async () => {
    if (!onAddToCart || isPending.current) return;
    isPending.current = true;
    setIsAdding(true);
    try {
      await onAddToCart();
    } finally {
      isPending.current = false;
      setIsAdding(false);
    }
  };
  return (
    <Pressable
      accessibilityLabel={`Xem chi tiết ${product.name}`}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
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
      <View style={styles.content}>
        <View style={styles.badge}>
          <Ionicons color={COLORS.primary} name="star" size={12} />
          <Text style={styles.badgeLabel}>OCOP {product.ocopStarRating}★</Text>
        </View>
        <Text numberOfLines={2} style={styles.name}>
          {product.name}
        </Text>
        <Text numberOfLines={1} style={styles.origin}>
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
          <Text numberOfLines={1} style={styles.sold}>
            Đã bán {product.soldCount}
          </Text>
        </View>
        <Text style={styles.price}>{formatPrice(product.priceMinor, product.currencyCode)}</Text>
        {onAddToCart ? (
          <Pressable
            accessibilityLabel={`Thêm ${product.name} vào giỏ hàng`}
            disabled={isAdding}
            accessibilityState={{ busy: isAdding }}
            onPress={(event) => {
              event.stopPropagation();
              void handleAdd();
            }}
            style={styles.cartButton}
          >
            {isAdding ? (
              <ActivityIndicator color={COLORS.primary} size="small" />
            ) : (
              <Ionicons color={COLORS.primary} name="cart-outline" size={15} />
            )}
            <Text style={styles.cartButtonText}>Thêm vào giỏ</Text>
          </Pressable>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    flex: 1,
    overflow: 'hidden',
  },
  image: {
    aspectRatio: 1.25,
    backgroundColor: COLORS.mintContainer,
    width: '100%',
  },
  imagePlaceholder: {
    alignItems: 'center',
    aspectRatio: 1.25,
    backgroundColor: COLORS.mintContainer,
    justifyContent: 'center',
    width: '100%',
  },
  content: {
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  badge: {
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
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    minHeight: 36,
  },
  origin: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  meta: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rating: {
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
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.86,
  },
  cartButton: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    gap: SPACING.xs,
    justifyContent: 'center',
    paddingVertical: SPACING.sm,
  },
  cartButtonText: { color: COLORS.primary, fontSize: FONT_SIZE.sm, fontWeight: '700' },
});
