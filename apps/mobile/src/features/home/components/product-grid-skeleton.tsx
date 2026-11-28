import { StyleSheet, View } from 'react-native';

import { useResponsiveLayout } from '@/shared/hooks/use-responsive-layout';
import { COLORS, RADIUS, SPACING } from '@/shared/ui/tokens';

const SKELETON_CARDS = ['first', 'second', 'third', 'fourth'] as const;

export function ProductGridSkeleton() {
  const { cardWidth } = useResponsiveLayout();
  return (
    <View
      accessibilityLabel="Đang tải sản phẩm"
      accessibilityRole="progressbar"
      style={styles.grid}
    >
      {SKELETON_CARDS.map((card) => (
        <View key={card} style={[styles.card, { width: cardWidth }]}>
          <View style={styles.image} />
          <View style={styles.details}>
            <View style={styles.badge} />
            <View style={styles.nameLine} />
            <View style={styles.shortLine} />
            <View style={styles.priceLine} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  image: {
    aspectRatio: 1.25,
    backgroundColor: COLORS.mintContainer,
  },
  details: {
    gap: SPACING.md,
    padding: SPACING.md,
  },
  badge: {
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.full,
    height: 18,
    width: 72,
  },
  nameLine: {
    backgroundColor: COLORS.border,
    borderRadius: RADIUS.xs,
    height: 14,
    width: '92%',
  },
  shortLine: {
    backgroundColor: COLORS.border,
    borderRadius: RADIUS.xs,
    height: 12,
    width: '58%',
  },
  priceLine: {
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.xs,
    height: 18,
    marginTop: SPACING.xs,
    width: '64%',
  },
});
