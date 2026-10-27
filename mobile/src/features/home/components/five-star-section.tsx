import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type FiveStarSectionProps = {
  onViewProduct?: (productId: string) => void;
  onViewRanking?: () => void;
};

export function FiveStarSection({ onViewProduct, onViewRanking }: FiveStarSectionProps) {
  return (
    <View style={styles.container}>
      {/* Introduction */}
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>TINH HOA QUỐC GIA</Text>
        <Text style={styles.sectionTitle}>Sản Phẩm OCOP 5 Sao Tiêu Biểu</Text>
      </View>

      {/* National OCOP Product Big Card */}
      <View style={styles.card}>
        <View style={styles.imageWrapper}>
          <Image
            accessibilityLabel="Bạch Trà Shan Tuyết Cổ Thụ Suối Giàng"
            resizeMode="cover"
            source={require('../../../../assets/images/figma/product_tea_5star.png')}
            style={styles.cardImage}
          />
          <View style={styles.badge5Star}>
            <Ionicons color={COLORS.goldStar} name="star" size={12} />
            <Text style={styles.badge5StarText}>OCOP 5 Sao Quốc Gia</Text>
          </View>
        </View>

        <View style={styles.content}>
          <Text style={styles.productTitle}>Bạch Trà Shan Tuyết Cổ Thụ Suối Giàng</Text>
          <Text style={styles.description}>
            Búp trà phủ lớp tuyết bạc tinh khiết từ cây cổ thụ hơn 300 năm tuổi ở độ cao
            1.400m.
          </Text>

          <View style={styles.tagRow}>
            <View style={styles.tag}>
              <Ionicons color={COLORS.primary} name="location-outline" size={12} />
              <Text style={styles.tagText}>Văn Chấn, Yên Bái</Text>
            </View>
            <View style={styles.tag}>
              <Ionicons color={COLORS.primary} name="business-outline" size={12} />
              <Text style={styles.tagText}>HTX Suối Giàng</Text>
            </View>
          </View>

          <View style={styles.actionRow}>
            <View style={styles.priceContainer}>
              <Text style={styles.priceLabel}>Giá niêm yết</Text>
              <Text style={styles.priceValue}>650.000đ</Text>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => onViewProduct?.('bach-tra-suoi-giang')}
              style={({ pressed }) => [styles.detailButton, pressed && styles.btnPressed]}
            >
              <Text style={styles.detailButtonText}>Chi tiết</Text>
              <Ionicons color={COLORS.surface} name="arrow-forward" size={14} />
            </Pressable>
          </View>
        </View>
      </View>

      {/* Browse action */}
      <Pressable
        accessibilityRole="button"
        onPress={onViewRanking}
        style={({ pressed }) => [styles.browseBtn, pressed && styles.btnPressed]}
      >
        <Text style={styles.browseBtnText}>Xem bảng xếp hạng 5★</Text>
        <Ionicons color={COLORS.primary} name="arrow-forward" size={16} />
      </Pressable>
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
    gap: SPACING.md,
    marginTop: 2,
  },
  tag: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  tagText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  actionRow: {
    alignItems: 'center',
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    paddingTop: SPACING.lg,
  },
  priceContainer: {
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

