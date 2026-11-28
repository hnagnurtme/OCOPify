import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSearchDiscoveryStore } from '@/features/search/search-discovery-store';
import { getCategories, getTrendingSearches } from '@/services/catalog';
import type { PublicCategory, TrendingSearchTerm } from '@/services/catalog';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

function useAsyncList<T>(loader: () => Promise<T[]>, fallbackError: string) {
  const [data, setData] = useState<T[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);

  const retry = useCallback(() => {
    setIsLoading(true);
    setError(undefined);
    setRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let isActive = true;
    void loader()
      .then((result) => {
        if (isActive) {
          setData(result);
          setError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (isActive) {
          setData([]);
          setError(reason instanceof Error ? reason.message : fallbackError);
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [fallbackError, loader, revision]);

  return { data, isLoading, error, retry };
}

export function SearchDiscovery({ onSearch }: { onSearch: (query: string) => void }) {
  const router = useRouter();
  const recentSearches = useSearchDiscoveryStore((state) => state.recentSearches);
  const remove = useSearchDiscoveryStore((state) => state.remove);
  const clear = useSearchDiscoveryStore((state) => state.clear);

  const trendsState = useAsyncList<TrendingSearchTerm>(
    getTrendingSearches,
    'Không thể tải xu hướng tìm kiếm.',
  );
  const categoriesState = useAsyncList<PublicCategory>(getCategories, 'Không thể tải danh mục.');

  return (
    <View style={styles.discovery}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          router.push('/map');
        }}
        style={styles.mapQuickBtn}
      >
        <View style={styles.mapQuickIcon}>
          <Ionicons name="map-outline" size={22} color="#FFFFFF" />
        </View>
        <View style={styles.flex}>
          <Text style={styles.mapQuickTitle}>Bản đồ số OCOP 34 Tỉnh Thành</Text>
          <Text style={styles.mapQuickSub}>Tra cứu đặc sản & Hợp tác xã theo từng địa phương</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={COLORS.primary} />
      </Pressable>

      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <Text accessibilityRole="header" style={styles.title}>
            Tìm kiếm gần đây
          </Text>
          {recentSearches.length > 0 ? (
            <Pressable accessibilityRole="button" onPress={clear} style={styles.clearButton}>
              <Text style={styles.link}>Xóa tất cả</Text>
            </Pressable>
          ) : null}
        </View>
        {recentSearches.length > 0 ? (
          <View style={styles.chips}>
            {recentSearches.map((term) => (
              <View key={term} style={styles.chip}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Tìm ${term}`}
                  onPress={() => {
                    onSearch(term);
                  }}
                  style={styles.chipSearch}
                >
                  <Text style={styles.chipLabel}>{term}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xóa ${term} khỏi lịch sử`}
                  onPress={() => {
                    remove(term);
                  }}
                  style={styles.removeButton}
                  hitSlop={4}
                >
                  <Ionicons name="close" size={16} color={COLORS.textMuted} />
                </Pressable>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.muted}>Chưa có dữ liệu tìm kiếm gần đây.</Text>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.trendHeading}>
          <Ionicons name="trending-up" size={22} color={COLORS.primary} />
          <Text accessibilityRole="header" style={[styles.title, styles.flex]}>
            Xu hướng tìm kiếm OCOP hôm nay
          </Text>
        </View>
        {trendsState.isLoading || trendsState.error ? (
          <ApiFeedback
            loading={trendsState.isLoading}
            error={trendsState.error}
            onRetry={trendsState.retry}
          />
        ) : trendsState.data.length === 0 ? (
          <Text style={styles.muted}>Chưa có dữ liệu xu hướng tìm kiếm.</Text>
        ) : (
          <View style={styles.trends}>
            {trendsState.data.map((item, index) => (
              <Pressable
                key={item.term}
                accessibilityRole="button"
                accessibilityLabel={`Tìm ${item.term}`}
                onPress={() => {
                  onSearch(item.term);
                }}
                style={[styles.trendRow, index === 0 && styles.topTrend]}
              >
                <View style={[styles.rank, index === 0 && styles.topRank]}>
                  <Text style={[styles.rankText, index === 0 && styles.white]}>{index + 1}</Text>
                </View>
                <Text style={styles.trendLabel}>{item.term}</Text>
                {item.growthPercent !== null ? (
                  <Text style={styles.growth}>+{item.growthPercent}%</Text>
                ) : (
                  <Ionicons
                    name="arrow-up-outline"
                    size={17}
                    color={COLORS.textMuted}
                    style={styles.trendArrow}
                  />
                )}
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.title}>
          Khám phá danh mục OCOP
        </Text>
        {categoriesState.isLoading || categoriesState.error ? (
          <ApiFeedback
            loading={categoriesState.isLoading}
            error={categoriesState.error}
            onRetry={categoriesState.retry}
          />
        ) : categoriesState.data.length === 0 ? (
          <Text style={styles.muted}>Chưa có dữ liệu danh mục.</Text>
        ) : (
          <View style={styles.categories}>
            {categoriesState.data.map((category) => (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                accessibilityLabel={`Khám phá ${category.name}`}
                onPress={() => {
                  onSearch(category.name);
                }}
                style={styles.category}
              >
                <Ionicons name="chevron-forward" size={18} color={COLORS.primary} />
                <Text style={styles.categoryLabel}>{category.name}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  discovery: { gap: SPACING.xxxl * 1.5, paddingTop: SPACING.md },
  mapQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
  },
  mapQuickIcon: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapQuickTitle: {
    fontSize: FONT_SIZE.lg,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  mapQuickSub: {
    fontSize: FONT_SIZE.sm,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  section: { gap: SPACING.lg },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    lineHeight: 25,
    fontWeight: '700',
    flexShrink: 1,
  },
  clearButton: { minHeight: 44, justifyContent: 'center' },
  link: { color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: '600' },
  muted: { color: COLORS.textMuted, fontSize: FONT_SIZE.base, lineHeight: 20 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '100%',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
  },
  chipSearch: {
    flexShrink: 1,
    minHeight: 36,
    justifyContent: 'center',
    paddingLeft: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  chipLabel: { color: COLORS.textPrimary, fontSize: FONT_SIZE.base, lineHeight: 19 },
  removeButton: {
    width: 28,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trendHeading: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  flex: { flex: 1 },
  white: { color: COLORS.surface },
  trends: { gap: SPACING.xs },
  trendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.lg,
    minHeight: 48,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADIUS.xl,
  },
  topTrend: { backgroundColor: COLORS.mintContainer },
  rank: {
    width: 28,
    minHeight: 28,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topRank: { backgroundColor: COLORS.primary },
  rankText: { color: COLORS.textMuted, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  trendLabel: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.lg,
    lineHeight: 21,
    fontWeight: '600',
  },
  growth: { color: COLORS.primary, fontSize: FONT_SIZE.base, fontWeight: '700' },
  trendArrow: { transform: [{ rotate: '45deg' }] },
  categories: { gap: SPACING.md },
  category: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.mintContainer,
    borderRadius: RADIUS.lg,
  },
  categoryLabel: {
    flex: 1,
    color: COLORS.primary,
    fontSize: FONT_SIZE.lg,
    lineHeight: 21,
    fontWeight: '500',
  },
});
