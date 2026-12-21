import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { PublicVendorSummary } from '@/services/catalog';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type CooperativesSectionProps = {
  vendors: PublicVendorSummary[];
  isLoading?: boolean;
  error?: string;
  onRetry?: () => void;
  onViewShop?: (shopId: string) => void;
  onViewAll?: () => void;
};

export function CooperativesSection({
  vendors,
  isLoading = false,
  error,
  onRetry,
  onViewShop,
  onViewAll,
}: CooperativesSectionProps) {
  return (
    <View style={styles.container}>
      <View style={styles.intro}>
        <Text style={styles.sectionTitle}>Cửa Hàng Hợp Tác Xã Nổi Bật</Text>
      </View>

      {isLoading || error ? (
        <ApiFeedback loading={isLoading} error={error} onRetry={onRetry ?? (() => undefined)} />
      ) : vendors.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons color={COLORS.primary} name="storefront-outline" size={28} />
          <Text style={styles.emptyTitle}>Chưa có dữ liệu hợp tác xã</Text>
          <Text style={styles.emptySubtitle}>
            Hiện chưa có cửa hàng hợp tác xã nổi bật nào được đăng ký.
          </Text>
        </View>
      ) : (
        vendors.slice(0, 3).map((vendor) => (
          <View key={vendor.id} style={styles.card}>
            <View style={styles.shopHeader}>
              {vendor.logoUrl ? (
                <Image
                  accessibilityLabel={vendor.displayName}
                  resizeMode="cover"
                  source={{ uri: vendor.logoUrl }}
                  style={styles.avatar}
                />
              ) : (
                <View style={[styles.avatar, styles.avatarPlaceholder]}>
                  <Ionicons color={COLORS.primary} name="storefront-outline" size={22} />
                </View>
              )}
              <View style={styles.headerInfo}>
                <Text ellipsizeMode="tail" numberOfLines={1} style={styles.shopName}>
                  {vendor.displayName}
                </Text>
                <View style={styles.metaRow}>
                  {vendor.provinceName ? (
                    <View style={styles.locationGroup}>
                      <Ionicons color={COLORS.textMuted} name="location-outline" size={12} />
                      <Text ellipsizeMode="tail" numberOfLines={1} style={styles.metaText}>
                        {vendor.provinceName}
                      </Text>
                    </View>
                  ) : null}
                  {vendor.ratingAverage !== null ? (
                    <>
                      {vendor.provinceName ? <Text style={styles.dot}>•</Text> : null}
                      <View style={styles.ratingGroup}>
                        <Ionicons color={COLORS.goldStar} name="star" size={12} />
                        <Text ellipsizeMode="tail" numberOfLines={1} style={styles.metaText}>
                          {vendor.ratingAverage.toFixed(1)} ({vendor.ratingCount} đánh giá)
                        </Text>
                      </View>
                    </>
                  ) : null}
                </View>
              </View>
            </View>

            <View style={styles.badgesRow}>
              <View style={styles.badgeOcop}>
                <Text style={styles.badgeOcopText}>
                  {vendor.publishedProductCount} Sản phẩm OCOP
                </Text>
              </View>
              {vendor.fiveStarProductCount > 0 ? (
                <View style={styles.badgeStar}>
                  <Text style={styles.badgeStarText}>
                    {vendor.fiveStarProductCount} Sản phẩm 5 Sao
                  </Text>
                </View>
              ) : null}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => onViewShop?.(vendor.slug || vendor.id)}
              style={({ pressed }) => [styles.viewShopRow, pressed && styles.btnPressed]}
            >
              <Text style={styles.viewShopText}>Xem gian hàng</Text>
              <Ionicons color={COLORS.primary} name="arrow-forward" size={14} />
            </Pressable>
          </View>
        ))
      )}

      {vendors.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onViewAll}
          style={({ pressed }) => [styles.browseBtn, pressed && styles.btnPressed]}
        >
          <Text style={styles.browseBtnText}>Xem tất cả hợp tác xã</Text>
          <Ionicons color={COLORS.primary} name="arrow-forward" size={16} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.background,
    gap: SPACING.xl,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xxxl,
    width: '100%',
  },
  intro: {
    gap: SPACING.xs,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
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
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    gap: SPACING.lg,
    padding: SPACING.xl,
  },
  shopHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.lg,
  },
  avatar: {
    backgroundColor: COLORS.mintContainer,
    borderRadius: 24,
    height: 48,
    width: 48,
  },
  avatarPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    gap: 3,
  },
  shopName: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  locationGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    gap: 2,
  },
  ratingGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    gap: 2,
  },
  metaText: {
    flexShrink: 1,
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  dot: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  badgeOcop: {
    backgroundColor: COLORS.badgeOcop4Bg ?? '#EAF7E8',
    borderRadius: RADIUS.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: 3,
  },
  badgeOcopText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  badgeStar: {
    backgroundColor: COLORS.goldBg,
    borderRadius: RADIUS.xs,
    paddingHorizontal: SPACING.md,
    paddingVertical: 3,
  },
  badgeStarText: {
    color: COLORS.flashSaleDark,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  viewShopRow: {
    alignItems: 'center',
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xs,
    paddingTop: SPACING.md,
    paddingVertical: SPACING.md,
  },
  viewShopText: {
    flexShrink: 1,
    color: COLORS.primary,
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
