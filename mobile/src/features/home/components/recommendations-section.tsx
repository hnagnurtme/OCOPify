import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

const FILTERS = ['Tất cả', 'Bán chạy nhất', 'Đánh giá 5★'] as const;

const SUGGESTED_PRODUCTS = [
  {
    id: 'sug-1',
    title: 'Mật ong hoa rừng Tam Đảo 500ml',
    location: 'Vĩnh Phúc',
    rating: '4.9',
    ocopBadge: 'OCOP 4★',
    price: '176.000đ',
    sold: 'Đã bán 1.2k',
    image: require('../../../../assets/images/figma/product_honey.png'),
  },
  {
    id: 'sug-2',
    title: 'Cà phê Cầu Đất Arabica 250g',
    location: 'Lâm Đồng',
    rating: '5.0',
    ocopBadge: 'OCOP 5★',
    price: '145.000đ',
    sold: 'Đã bán 890',
    image: require('../../../../assets/images/figma/mini_thumb_2.png'),
  },
  {
    id: 'sug-3',
    title: 'Gạo ST25 Ông Cua Túi 5kg',
    location: 'Sóc Trăng',
    rating: '4.9',
    ocopBadge: 'OCOP 5★',
    price: '195.000đ',
    sold: 'Đã bán 3.4k',
    image: require('../../../../assets/images/figma/mini_thumb_3.png'),
  },
  {
    id: 'sug-4',
    title: 'Trà Oolong Mộc Châu Hộp 150g',
    location: 'Sơn La',
    rating: '4.8',
    ocopBadge: 'OCOP 4★',
    price: '120.000đ',
    sold: 'Đã bán 640',
    image: require('../../../../assets/images/figma/product_tea_5star.png'),
  },
];

type RecommendationsSectionProps = {
  onAddToCart?: (productId: string) => void;
  onViewProduct?: (productId: string) => void;
  onViewMore?: () => void;
};

export function RecommendationsSection({
  onAddToCart,
  onViewProduct,
  onViewMore,
}: RecommendationsSectionProps) {
  const [activeFilter, setActiveFilter] = useState<(typeof FILTERS)[number]>('Tất cả');

  return (
    <View style={styles.container}>
      {/* Section introduction */}
      <View style={styles.intro}>
        <Text style={styles.sectionTitle}>Gợi ý cho bạn</Text>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        {FILTERS.map((tab) => {
          const isActive = tab === activeFilter;
          return (
            <Pressable
              key={tab}
              onPress={() => setActiveFilter(tab)}
              style={[styles.filterChip, isActive && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, isActive && styles.filterTextActive]}>
                {tab}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Product 2-Column Grid */}
      <View style={styles.productGrid}>
        {SUGGESTED_PRODUCTS.map((prod) => (
          <View key={prod.id} style={styles.gridCard}>
            <Pressable
              accessibilityLabel={`Xem chi tiết ${prod.title}`}
              accessibilityRole="button"
              onPress={() => onViewProduct?.(prod.id)}
              style={({ pressed }) => [styles.productDetails, pressed && styles.cardPressed]}
            >
            <View style={styles.imageBox}>
              <Image
                accessibilityLabel={prod.title}
                resizeMode="cover"
                source={prod.image}
                style={styles.productImage}
              />
              <View style={styles.ocopBadge}>
                <Ionicons color={COLORS.primary} name="star" size={10} />
                <Text style={styles.ocopBadgeText}>{prod.ocopBadge}</Text>
              </View>
            </View>

            <Text numberOfLines={1} style={styles.productTitle}>
              {prod.title}
            </Text>

            <View style={styles.metaRow}>
              <View style={styles.locationGroup}>
                <Ionicons color={COLORS.textMuted} name="location-outline" size={12} />
                <Text style={styles.locationText}>{prod.location}</Text>
              </View>
              <View style={styles.ratingGroup}>
                <Ionicons color={COLORS.goldStar} name="star" size={12} />
                <Text style={styles.ratingText}>{prod.rating}</Text>
              </View>
            </View>

            <View style={styles.priceRow}>
              <Text style={styles.priceText}>{prod.price}</Text>
              <Text style={styles.soldText}>{prod.sold}</Text>
            </View>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => onAddToCart?.(prod.id)}
              style={({ pressed }) => [styles.addCartBtn, pressed && styles.btnPressed]}
            >
              <Ionicons color={COLORS.surface} name="cart-outline" size={14} />
              <Text style={styles.addCartText}>Thêm vào giỏ</Text>
            </Pressable>
          </View>
        ))}
      </View>

      {/* Browse action */}
      <Pressable
        accessibilityRole="button"
        onPress={onViewMore}
        style={({ pressed }) => [styles.browseBtn, pressed && styles.btnPressed]}
      >
        <Text style={styles.browseBtnText}>Xem thêm 2.400+ đặc sản OCOP</Text>
        <Ionicons color={COLORS.primary} name="arrow-forward" size={16} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xxxl,
    width: '100%',
  },
  intro: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  filterChip: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    fontWeight: '500',
  },
  filterTextActive: {
    color: COLORS.surface,
    fontWeight: '700',
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.lg,
    justifyContent: 'space-between',
  },
  gridCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    gap: SPACING.sm,
    padding: SPACING.md,
    width: '48%',
  },
  productDetails: {
    gap: SPACING.sm,
  },
  cardPressed: {
    opacity: 0.86,
  },
  imageBox: {
    borderRadius: RADIUS.md,
    height: 145,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  productImage: {
    height: '100%',
    width: '100%',
  },
  ocopBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.badgeOcop4Bg ?? '#EAF7E8',
    borderRadius: RADIUS.xs,
    flexDirection: 'row',
    gap: 2,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
    position: 'absolute',
    right: SPACING.sm,
    top: SPACING.sm,
  },
  ocopBadgeText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  productTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.base,
    fontWeight: '500',
    marginTop: 2,
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  locationGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  locationText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  ratingGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
  },
  ratingText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  priceRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  priceText: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  soldText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  addCartBtn: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    height: 36,
    justifyContent: 'center',
    gap: SPACING.xs,
    marginTop: 2,
  },
  addCartText: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.md,
    fontWeight: '600',
  },
  btnPressed: {
    opacity: 0.9,
  },
  browseBtn: {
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
  browseBtnText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
});
