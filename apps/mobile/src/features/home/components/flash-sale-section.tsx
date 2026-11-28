import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ProductCard as Product } from '@/services/products';
import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

interface FlashSaleSectionProps {
  products: Product[];
  endsAt: string | null;
  serverTime: string | null;
  receivedAt: number;
  isLoading: boolean;
  hasError: boolean;
  onAddToCart: (product: Product) => void;
  onViewProduct: (productId: string) => void;
  onViewAll: () => void;
}

function formatPrice(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function FlashSaleSection({
  products,
  endsAt,
  serverTime,
  receivedAt,
  isLoading,
  hasError,
  onAddToCart,
  onViewProduct,
  onViewAll,
}: FlashSaleSectionProps) {
  const { contentWidth } = useResponsiveLayout();
  const [now, setNow] = useState<number | null>(null);
  const saleProducts = products.filter(
    (product) =>
      typeof product.originalPriceMinor === 'number' &&
      product.originalPriceMinor > product.priceMinor,
  );

  useEffect(() => {
    if (!endsAt) return;
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [endsAt]);

  const deadline = endsAt ? Date.parse(endsAt) : NaN;
  const serverClock = serverTime ? Date.parse(serverTime) : NaN;
  const currentTime = Number.isFinite(serverClock)
    ? serverClock + (now === null ? 0 : now - receivedAt)
    : now;
  const secondsLeft =
    Number.isFinite(deadline) && currentTime !== null
      ? Math.max(0, Math.floor((deadline - currentTime) / 1000))
      : null;
  const hours = secondsLeft === null ? '' : String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const minutes =
    secondsLeft === null ? '' : String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const seconds = secondsLeft === null ? '' : String(secondsLeft % 60).padStart(2, '0');

  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <View style={styles.titleRow}>
          <Ionicons color={COLORS.flashSaleOrange} name="flash" size={18} />
          <Text style={styles.sectionTitle}>Flash Sale Mùa Vụ</Text>
        </View>
        {saleProducts.length > 0 && secondsLeft !== null ? (
          <View style={styles.countdownRow}>
            <Text style={styles.countdownLabel}>Kết thúc sau</Text>
            <Text style={styles.timeUnit}>{hours}</Text>
            <Text style={styles.separator}>:</Text>
            <Text style={styles.timeUnit}>{minutes}</Text>
            <Text style={styles.separator}>:</Text>
            <Text style={styles.timeUnit}>{seconds}</Text>
          </View>
        ) : null}
      </View>

      {isLoading || hasError || saleProducts.length === 0 ? (
        <Text style={styles.emptyMessage}>
          {isLoading
            ? 'Đang tải ưu đãi...'
            : hasError
              ? 'Không thể tải ưu đãi.'
              : 'Chưa có sản phẩm đang giảm giá.'}
        </Text>
      ) : (
        <FlatList
          contentContainerStyle={styles.carousel}
          data={saleProducts}
          horizontal
          keyExtractor={(product) => product.id}
          renderItem={({ item }) => {
            const originalPrice = item.originalPriceMinor;
            if (typeof originalPrice !== 'number' || originalPrice <= item.priceMinor) {
              return null;
            }
            const discount = Math.round(((originalPrice - item.priceMinor) / originalPrice) * 100);

            return (
              <View style={[styles.productCard, { width: Math.min(220, contentWidth) }]}>
                <Pressable
                  accessibilityLabel={`Xem chi tiết ${item.name}`}
                  accessibilityRole="button"
                  onPress={() => {
                    onViewProduct(item.slug || item.id);
                  }}
                  style={({ pressed }) => [styles.productLink, pressed && styles.pressed]}
                >
                  <View style={styles.imageWrapper}>
                    {item.thumbnail ? (
                      <Image
                        accessibilityLabel={item.thumbnail.altText}
                        resizeMode="cover"
                        source={{ uri: item.thumbnail.url }}
                        style={styles.productImage}
                      />
                    ) : (
                      <View style={styles.imagePlaceholder}>
                        <Ionicons color={COLORS.primary} name="leaf-outline" size={28} />
                      </View>
                    )}
                    <Text style={styles.saleBadge}>-{discount}%</Text>
                    <Text style={styles.ocopBadge}>☆ OCOP {item.ocopStarRating}★</Text>
                  </View>
                  <Text ellipsizeMode="tail" numberOfLines={1} style={styles.productTitle}>
                    {item.name}
                  </Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.currentPrice}>
                      {formatPrice(item.priceMinor, item.currencyCode)}
                    </Text>
                    <Text style={styles.originalPrice}>
                      {formatPrice(originalPrice, item.currencyCode)}
                    </Text>
                  </View>
                  <Text style={styles.soldCount}>Đã bán {item.soldCount}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onAddToCart(item);
                  }}
                  style={({ pressed }) => [styles.addButton, pressed && styles.pressed]}
                >
                  <Ionicons color={COLORS.surface} name="cart-outline" size={13} />
                  <Text style={styles.addButtonLabel}>Thêm vào giỏ</Text>
                </Pressable>
              </View>
            );
          }}
          showsHorizontalScrollIndicator={false}
        />
      )}

      <Pressable
        accessibilityRole="button"
        onPress={onViewAll}
        style={({ pressed }) => [styles.browseButton, pressed && styles.pressed]}
      >
        <Text style={styles.browseLabel}>Xem tất cả Flash Sale</Text>
        <Ionicons color={COLORS.primary} name="arrow-forward" size={15} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.flashSaleBg,
    gap: SPACING.md,
    paddingVertical: SPACING.xl,
    width: '100%',
  },
  heading: {
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  countdownRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  countdownLabel: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.xs,
    marginRight: SPACING.xs,
  },
  timeUnit: {
    backgroundColor: COLORS.flashSaleOrange,
    borderRadius: RADIUS.xs,
    color: COLORS.surface,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    overflow: 'hidden',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  separator: {
    color: COLORS.flashSaleOrange,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  emptyMessage: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  carousel: {
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
  },
  productCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.sm,
    padding: SPACING.sm,
    width: 168,
  },
  productLink: {
    gap: SPACING.xs,
  },
  imageWrapper: {
    aspectRatio: 1,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  productImage: {
    height: '100%',
    width: '100%',
  },
  imagePlaceholder: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    height: '100%',
    justifyContent: 'center',
    width: '100%',
  },
  saleBadge: {
    backgroundColor: COLORS.flashSaleOrange,
    borderRadius: RADIUS.xs,
    color: COLORS.surface,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
    left: SPACING.xs,
    overflow: 'hidden',
    paddingHorizontal: SPACING.xs,
    paddingVertical: 2,
    position: 'absolute',
    top: SPACING.xs,
  },
  ocopBadge: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
    overflow: 'hidden',
    paddingHorizontal: SPACING.xs,
    position: 'absolute',
    right: SPACING.xs,
    top: SPACING.xs,
  },
  productTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '500',
  },
  priceRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  currentPrice: {
    color: COLORS.flashSaleDark,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  originalPrice: {
    color: COLORS.textLight,
    fontSize: FONT_SIZE.xs,
    textDecorationLine: 'line-through',
  },
  soldCount: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  addButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    gap: SPACING.xs,
    minHeight: 30,
    paddingVertical: SPACING.xs,
    justifyContent: 'center',
  },
  addButtonLabel: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  browseButton: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    minHeight: 42,
    paddingVertical: SPACING.md,
    justifyContent: 'center',
    marginHorizontal: SPACING.xl,
  },
  browseLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.88,
  },
});
