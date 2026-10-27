import { useEffect, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

const FLASH_PRODUCTS = [
  {
    id: 'honey-tam-dao-1',
    title: 'Mật ong hoa rừng Tam Đảo 500ml',
    discount: '-20%',
    ocopBadge: 'OCOP 4★',
    currentPrice: '176.000đ',
    originalPrice: '220.000đ',
    soldCount: 'Đã bán 1.2k',
    soldPercent: 65,
    image: require('../../../../assets/images/figma/product_honey.png'),
  },
  {
    id: 'tea-shan-tuyet-flash',
    title: 'Trà Shan Tuyết Cổ Thụ 200g',
    discount: '-15%',
    ocopBadge: 'OCOP 5★',
    currentPrice: '280.000đ',
    originalPrice: '330.000đ',
    soldCount: 'Đã bán 860',
    soldPercent: 78,
    image: require('../../../../assets/images/figma/product_tea_5star.png'),
  },
  {
    id: 'honey-tam-dao-2',
    title: 'Hạt điều rang muối Bình Phước 500g',
    discount: '-25%',
    ocopBadge: 'OCOP 4★',
    currentPrice: '165.000đ',
    originalPrice: '220.000đ',
    soldCount: 'Đã bán 2.1k',
    soldPercent: 92,
    image: require('../../../../assets/images/figma/mini_thumb_1.png'),
  },
];

type FlashSaleSectionProps = {
  onAddToCart?: (productId: string) => void;
  onViewProduct?: (productId: string) => void;
  onViewAll?: () => void;
};

export function FlashSaleSection({
  onAddToCart,
  onViewProduct,
  onViewAll,
}: FlashSaleSectionProps) {
  const [secondsLeft, setSecondsLeft] = useState(2 * 3600 + 35 * 60 + 18);

  useEffect(() => {
    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const hours = String(Math.floor(secondsLeft / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, '0');
  const seconds = String(secondsLeft % 60).padStart(2, '0');

  return (
    <View style={styles.container}>
      {/* Heading */}
      <View style={styles.headingContainer}>
        <View style={styles.introRow}>
          <Ionicons color={COLORS.flashSaleOrange} name="flash" size={20} />
          <Text style={styles.sectionTitle}>Flash Sale Mùa Vụ</Text>
        </View>

        <View style={styles.countdownRow}>
          <Text style={styles.countdownLabel}>Kết thúc sau</Text>
          <View style={styles.timeUnit}>
            <Text style={styles.timeValue}>{hours}</Text>
          </View>
          <Text style={styles.timeSeparator}>:</Text>
          <View style={styles.timeUnit}>
            <Text style={styles.timeValue}>{minutes}</Text>
          </View>
          <Text style={styles.timeSeparator}>:</Text>
          <View style={styles.timeUnit}>
            <Text style={styles.timeValue}>{seconds}</Text>
          </View>
        </View>
      </View>

      {/* Product Carousel */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.carouselContent}
      >
        {FLASH_PRODUCTS.map((item) => (
          <View key={item.id} style={styles.productCard}>
            <Pressable
              accessibilityLabel={`Xem chi tiết ${item.title}`}
              accessibilityRole="button"
              onPress={() => onViewProduct?.(item.id)}
              style={({ pressed }) => [styles.productDetails, pressed && styles.cardPressed]}
            >
            {/* Image & Badges */}
            <View style={styles.imageWrapper}>
              <Image
                accessibilityLabel={item.title}
                resizeMode="cover"
                source={item.image}
                style={styles.productImage}
              />
              <View style={styles.saleBadge}>
                <Text style={styles.saleBadgeText}>{item.discount}</Text>
              </View>
              <View style={styles.ocopBadge}>
                <Ionicons color={COLORS.primary} name="star" size={10} />
                <Text style={styles.ocopBadgeText}>{item.ocopBadge}</Text>
              </View>
            </View>

            {/* Info */}
            <Text numberOfLines={1} style={styles.productTitle}>
              {item.title}
            </Text>

            <View style={styles.priceRow}>
              <Text style={styles.currentPrice}>{item.currentPrice}</Text>
              <Text style={styles.originalPrice}>{item.originalPrice}</Text>
              <Text style={styles.soldCount}>{item.soldCount}</Text>
            </View>
            </Pressable>

            {/* Add to cart */}
            <Pressable
              accessibilityRole="button"
              onPress={() => onAddToCart?.(item.id)}
              style={({ pressed }) => [styles.addCartButton, pressed && styles.buttonPressed]}
            >
              <Ionicons color={COLORS.surface} name="cart-outline" size={14} />
              <Text style={styles.addCartText}>Thêm vào giỏ</Text>
            </Pressable>

            {/* Sold Progress Bar */}
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${item.soldPercent}%` }]} />
              <Text style={styles.progressText}>ĐÃ BÁN {item.soldPercent}%</Text>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Browse action */}
      <View style={styles.browseWrapper}>
        <Pressable
          accessibilityRole="button"
          onPress={onViewAll}
          style={({ pressed }) => [styles.browseButton, pressed && styles.buttonPressed]}
        >
          <Text style={styles.browseButtonText}>Xem tất cả Flash Sale</Text>
          <Ionicons color={COLORS.primary} name="arrow-forward" size={16} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.flashSaleBg,
    paddingVertical: SPACING.xxxl,
    width: '100%',
  },
  headingContainer: {
    gap: SPACING.base,
    marginBottom: SPACING.lg,
    paddingHorizontal: SPACING.xl,
  },
  introRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  countdownRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  countdownLabel: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.md,
  },
  timeUnit: {
    alignItems: 'center',
    backgroundColor: COLORS.flashSaleOrange,
    borderRadius: RADIUS.sm,
    height: 28,
    justifyContent: 'center',
    width: 30,
  },
  timeValue: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  timeSeparator: {
    color: COLORS.flashSaleOrange,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
  },
  carouselContent: {
    gap: SPACING.lg,
    paddingHorizontal: SPACING.xl,
  },
  productCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    gap: SPACING.base,
    padding: SPACING.md,
    width: 230,
  },
  productDetails: {
    gap: SPACING.base,
  },
  cardPressed: {
    opacity: 0.86,
  },
  imageWrapper: {
    borderRadius: RADIUS.md,
    height: 214,
    overflow: 'hidden',
    position: 'relative',
    width: 214,
  },
  productImage: {
    height: 214,
    width: 214,
  },
  saleBadge: {
    backgroundColor: COLORS.flashSaleOrange,
    borderRadius: RADIUS.xs,
    left: SPACING.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    position: 'absolute',
    top: SPACING.md,
  },
  saleBadgeText: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  ocopBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.badgeOcop4Bg ?? '#EAF7E8',
    borderRadius: RADIUS.xs,
    flexDirection: 'row',
    gap: 3,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    position: 'absolute',
    right: SPACING.md,
    top: SPACING.md,
  },
  ocopBadgeText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  productTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '500',
    marginTop: 2,
  },
  priceRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  currentPrice: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  originalPrice: {
    color: COLORS.textLight,
    fontSize: FONT_SIZE.sm,
    textDecorationLine: 'line-through',
  },
  soldCount: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    marginLeft: 'auto',
  },
  addCartButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    height: 36,
    justifyContent: 'center',
    gap: SPACING.xs,
  },
  addCartText: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
  },
  buttonPressed: {
    opacity: 0.9,
  },
  progressTrack: {
    alignItems: 'center',
    backgroundColor: COLORS.flashSaleTrack,
    borderRadius: RADIUS.full,
    height: 20,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  progressFill: {
    backgroundColor: COLORS.flashSaleOrange,
    bottom: 0,
    left: 0,
    position: 'absolute',
    top: 0,
  },
  progressText: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.xs,
    fontWeight: '700',
  },
  browseWrapper: {
    marginTop: SPACING.xl,
    paddingHorizontal: SPACING.xl,
  },
  browseButton: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    flexDirection: 'row',
    height: 44,
    justifyContent: 'center',
    gap: SPACING.md,
  },
  browseButtonText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
});
