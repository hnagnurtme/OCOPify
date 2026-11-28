import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

export const PRODUCT_FILTERS = ['Tất cả', 'Bán chạy nhất', 'Đánh giá 5★'] as const;
export type ProductFilter = (typeof PRODUCT_FILTERS)[number];

interface RecommendationsSectionProps {
  onFilterChange: (filter: ProductFilter) => void;
}

export function RecommendationsSection({ onFilterChange }: RecommendationsSectionProps) {
  const [activeFilter, setActiveFilter] = useState<ProductFilter>('Tất cả');

  const selectFilter = (filter: ProductFilter) => {
    setActiveFilter(filter);
    onFilterChange(filter);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.sectionTitle}>Gợi ý cho bạn</Text>
      <View style={styles.filterRow}>
        {PRODUCT_FILTERS.map((filter) => {
          const isActive = filter === activeFilter;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              key={filter}
              onPress={() => {
                selectFilter(filter);
              }}
              style={[styles.filterChip, isActive && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, isActive && styles.filterTextActive]}>{filter}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.md,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
  },
  filterRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  filterChip: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.xs,
    fontWeight: '500',
  },
  filterTextActive: {
    color: COLORS.surface,
    fontWeight: '700',
  },
});
