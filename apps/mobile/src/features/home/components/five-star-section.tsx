import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ProductCard as Product } from '@/services/products';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

interface FiveStarSectionProps {
  product: Product | undefined;
  onViewProduct: (productId: string) => void;
  onViewRanking?: () => void;
}

function formatPrice(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function FiveStarSection({ product, onViewProduct, onViewRanking }: FiveStarSectionProps) {
  return (
    <View style={styles.container}>
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>TINH HOA QUỐC GIA</Text>
        <Text style={styles.sectionTitle}>Sản Phẩm OCOP 5 Sao Tiêu Biểu</Text>
      </View>

      {!product ? (
        <View style={styles.emptyCard}>
          <Ionicons color={COLORS.flashSaleDark} name="ribbon-outline" size={28} />
          <Text style={styles.emptyTitle}>Chưa có dữ liệu sản phẩm 5 sao</Text>
          <Text style={styles.emptySubtitle}>
            Hiện chưa có sản phẩm đạt chứng nhận OCOP 5 sao trong danh mục.
          </Text>
        </View>
      ) : (
        <>
          <Pressable
            accessibilityLabel={`Xem chi tiết ${product.name}`}
            accessibilityRole="button"
            onPress={() => {
              onViewProduct(product.slug || product.id);
            }}
            style={({ pressed }) => [styles.card, pressed && styles.btnPressed]}
          >
            <View style={styles.imageWrapper}>
              {product.thumbnail ? (
                <Image
                  accessibilityLabel={product.thumbnail.altText}
                  resizeMode="cover"
                  source={{ uri: product.thumbnail.url }}
                  style={styles.cardImage}
                />
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Ionicons color={COLORS.primary} name="leaf-outline" size={36} />
                </View>
              )}
              <View style={styles.badge5Star}>
                <Ionicons color={COLORS.goldStar} name="star" size={12} />
                <Text style={styles.badge5StarText}>OCOP 5 Sao Quốc Gia</Text>
              </View>
            </View>

            <View style={styles.content}>
              <Text ellipsizeMode="tail" numberOfLines={2} style={styles.productTitle}>
                {product.name}
              </Text>
              <Text ellipsizeMode="tail" numberOfLines={3} style={styles.description}>
                {product.summary}
              </Text>

              <View style={styles.tagRow}>
                <View style={styles.tag}>
                  <Ionicons color={COLORS.primary} name="location-outline" size={12} />
                  <Text ellipsizeMode="tail" numberOfLines={1} style={styles.tagText}>
                    {product.origin?.provinceName ?? 'Đặc sản Việt Nam'}
                  </Text>
                </View>
                <View style={styles.tag}>
                  <Ionicons color={COLORS.primary} name="business-outline" size={12} />
                  <Text ellipsizeMode="tail" numberOfLines={1} style={styles.tagText}>
                    {product.vendor.displayName}
                  </Text>
                </View>
              </View>

              <View style={styles.actionRow}>
                <View style={styles.priceContainer}>
                  <Text style={styles.priceLabel}>Giá niêm yết</Text>
                  <Text style={styles.priceValue}>
                    {formatPrice(product.priceMinor, product.currencyCode)}
                  </Text>
                </View>

                <View style={styles.detailButton}>
                  <Text style={styles.detailButtonText}>Chi tiết</Text>
                  <Ionicons color={COLORS.surface} name="arrow-forward" size={14} />
                </View>
              </View>
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={onViewRanking}
            style={({ pressed }) => [styles.browseBtn, pressed && styles.btnPressed]}
          >
            <Text style={styles.browseBtnText}>Xem bảng xếp hạng 5★</Text>
            <Ionicons color={COLORS.primary} name="arrow-forward" size={16} />
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.goldBg,
    gap: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xxxl,
    width: '100%',
  },
  intro: {
    gap: SPACING.xs,
  },
  eyebrow: {
    color: COLORS.flashSaleDark,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.goldBorder,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    gap: SPACING.sm,
    padding: SPACING.xxl,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  emptySubtitle: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
    lineHeight: 18,
    textAlign: 'center',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.goldBorder,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  imageWrapper: {
    height: 190,
    position: 'relative',
    width: '100%',
  },
  cardImage: {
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
  badge5Star: {
    alignItems: 'center',
    backgroundColor: COLORS.goldBg,
    borderColor: COLORS.goldBorder,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    left: SPACING.lg,
    paddingHorizontal: SPACING.base,
    paddingVertical: SPACING.xs,
    position: 'absolute',
    top: SPACING.lg,
  },
  badge5StarText: {
    color: COLORS.flashSaleDark,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  content: {
    gap: SPACING.base,
    padding: SPACING.xl,
  },
  productTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    lineHeight: 24,
  },
  description: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
    marginTop: 2,
  },
  tag: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
    gap: 4,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  tagText: {
    flexShrink: 1,
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  actionRow: {
    alignItems: 'center',
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    gap: SPACING.md,
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    paddingTop: SPACING.lg,
  },
  priceContainer: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    gap: 2,
  },
  priceLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  priceValue: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  detailButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    gap: SPACING.xs,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.base,
  },
  detailButtonText: {
    flexShrink: 1,
    color: COLORS.surface,
    fontSize: FONT_SIZE.base,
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
    minHeight: 44,
    justifyContent: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
  },
  browseBtnText: {
    flexShrink: 1,
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
  },
});
