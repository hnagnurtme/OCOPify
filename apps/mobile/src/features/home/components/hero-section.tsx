import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';

import type { PublicBanner } from '@/services/catalog';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

interface HeroSectionProps {
  banners: PublicBanner[];
  isLoading?: boolean;
  error?: string;
  onRetry?: () => void;
  onExplorePress?: () => void;
  onStandardPress?: () => void;
}

const HERO_IMAGE =
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
  require('../../../../assets/images/figma/hero_tea_harvest.png') as ImageSourcePropType;

function firstText(...values: (string | null | undefined)[]): string | undefined {
  return values.find(
    (value): value is string => value !== null && value !== undefined && value !== '',
  );
}

export function HeroSection({
  banners,
  isLoading = false,
  error,
  onRetry,
  onExplorePress,
  onStandardPress,
}: HeroSectionProps) {
  const activeBanner = banners[0];

  return (
    <View style={styles.container}>
      <View style={styles.banner}>
        {activeBanner?.imageUrl ? (
          <Image
            accessibilityLabel={activeBanner.altText || activeBanner.title}
            resizeMode="cover"
            source={{ uri: activeBanner.imageUrl }}
            style={styles.image}
          />
        ) : (
          <Image
            accessibilityLabel="Nông dân thu hái chè trên đồi chè Việt Nam"
            resizeMode="cover"
            source={HERO_IMAGE}
            style={styles.image}
          />
        )}
        <View style={styles.message}>
          <View style={styles.authorityRow}>
            <Ionicons color={COLORS.primary} name="shield-checkmark" size={14} />
            <Text style={styles.authorityLabel}>Sàn Thương Mại OCOP Chính Thức</Text>
          </View>
          <Text style={styles.title}>
            {firstText(activeBanner?.title) ?? 'Khám phá đặc sản OCOP Việt Nam'}
          </Text>
          <Text style={styles.description}>
            {firstText(activeBanner?.description) ??
              'Cùng khám phá những sản vật tinh túy và câu chuyện của từng vùng đất, trải nghiệm tinh hoa từ bàn tay người nông dân.'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onExplorePress}
            style={({ pressed }) => [styles.exploreButton, pressed && styles.pressed]}
          >
            <Text style={styles.exploreLabel}>
              {firstText(activeBanner?.ctaLabel) ?? 'Khám phá ngay'}
            </Text>
            <Ionicons color={COLORS.surface} name="arrow-forward" size={15} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onStandardPress}
            style={styles.standardLink}
          >
            <Text style={styles.standardLabel}>Tìm hiểu chuẩn OCOP</Text>
          </Pressable>
          {error && !isLoading ? (
            <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retryLink}>
              <Text style={styles.retryLabel}>Không tải được banner mới · Thử lại</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  banner: {
    backgroundColor: COLORS.mintBanner,
    overflow: 'hidden',
    width: '100%',
  },
  image: {
    height: 164,
    width: '100%',
  },
  message: {
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.xl,
  },
  authorityRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  authorityLabel: {
    flexShrink: 1,
    color: COLORS.primary,
    fontSize: FONT_SIZE.xs,
    fontWeight: '600',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
    lineHeight: 27,
  },
  description: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.sm,
    lineHeight: 18,
  },
  exploreButton: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    gap: SPACING.sm,
    minHeight: 44,
    paddingVertical: SPACING.md,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  exploreLabel: {
    flexShrink: 1,
    color: COLORS.surface,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.88,
  },
  standardLink: {
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  standardLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  retryLink: {
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  retryLabel: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
});
