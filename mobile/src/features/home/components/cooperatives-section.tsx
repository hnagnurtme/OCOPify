import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type CooperativesSectionProps = {
  onViewShop?: (shopId: string) => void;
  onViewAll?: () => void;
};

export function CooperativesSection({ onViewShop, onViewAll }: CooperativesSectionProps) {
  return (
    <View style={styles.container}>
      {/* Intro */}
      <View style={styles.intro}>
        <Text style={styles.sectionTitle}>Cửa Hàng Hợp Tác Xã Nổi Bật</Text>
      </View>

      {/* Featured Cooperative Card */}
      <View style={styles.card}>
        {/* Header row */}
        <View style={styles.shopHeader}>
          <Image
            accessibilityLabel="HTX Nông Nghiệp Suối Giàng"
            resizeMode="cover"
            source={require('../../../../assets/images/figma/htx_avatar.png')}
            style={styles.avatar}
          />
          <View style={styles.headerInfo}>
            <Text style={styles.shopName}>HTX Nông Nghiệp Suối Giàng</Text>
            <View style={styles.metaRow}>
              <View style={styles.locationGroup}>
                <Ionicons color={COLORS.textMuted} name="location-outline" size={12} />
                <Text style={styles.metaText}>Yên Bái</Text>
              </View>
              <Text style={styles.dot}>•</Text>
              <View style={styles.ratingGroup}>
                <Ionicons color={COLORS.goldStar} name="star" size={12} />
                <Text style={styles.metaText}>4.9 (420 đánh giá)</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Badges row */}
        <View style={styles.badgesRow}>
          <View style={styles.badgeOcop}>
            <Text style={styles.badgeOcopText}>18 Sản phẩm OCOP</Text>
          </View>
          <View style={styles.badgeStar}>
            <Text style={styles.badgeStarText}>2 Sản phẩm 5 Sao</Text>
          </View>
        </View>

        {/* 3 Mini Product Thumbnails */}
        <View style={styles.thumbsRow}>
          <View style={styles.thumbBox}>
            <Image
              resizeMode="cover"
              source={require('../../../../assets/images/figma/mini_thumb_1.png')}
              style={styles.thumbImage}
            />
          </View>
          <View style={styles.thumbBox}>
            <Image
              resizeMode="cover"
              source={require('../../../../assets/images/figma/mini_thumb_2.png')}
              style={styles.thumbImage}
            />
          </View>
          <View style={styles.thumbBox}>
            <Image
              resizeMode="cover"
              source={require('../../../../assets/images/figma/mini_thumb_3.png')}
              style={styles.thumbImage}
            />
          </View>
        </View>

        {/* Bottom CTA */}
        <Pressable
          accessibilityRole="button"
          onPress={() => onViewShop?.('htx-suoi-giang')}
          style={({ pressed }) => [styles.viewShopRow, pressed && styles.btnPressed]}
        >
          <Text style={styles.viewShopText}>Xem gian hàng</Text>
          <Ionicons color={COLORS.primary} name="arrow-forward" size={14} />
        </Pressable>
      </View>

      {/* Browse action */}
      <Pressable
        accessibilityRole="button"
        onPress={onViewAll}
        style={({ pressed }) => [styles.browseBtn, pressed && styles.btnPressed]}
      >
        <Text style={styles.browseBtnText}>Xem tất cả 450+ HTX</Text>
        <Ionicons color={COLORS.primary} name="arrow-forward" size={16} />
      </Pressable>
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
  headerInfo: {
    flex: 1,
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
    gap: SPACING.xs,
  },
  locationGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
  },
  ratingGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
  },
  metaText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  dot: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  badgesRow: {
    flexDirection: 'row',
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
  thumbsRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  thumbBox: {
    borderRadius: RADIUS.md,
    flex: 1,
    height: 74,
    overflow: 'hidden',
  },
  thumbImage: {
    height: '100%',
    width: '100%',
  },
  viewShopRow: {
    alignItems: 'center',
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.xs,
    paddingTop: SPACING.md,
  },
  viewShopText: {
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

