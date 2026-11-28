import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import type { PublicStorySummary } from '@/services/catalog';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

interface StoriesSectionProps {
  stories: PublicStorySummary[];
  isLoading?: boolean;
  error?: string;
  onRetry?: () => void;
  onReadStory?: (storyId: string) => void;
  onViewMoreStories?: () => void;
}

export function StoriesSection({
  stories,
  isLoading = false,
  error,
  onRetry,
  onReadStory,
  onViewMoreStories,
}: StoriesSectionProps) {
  return (
    <View style={styles.container}>
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>HỒN ĐẤT - HỒN NGƯỜI</Text>
        <Text style={styles.sectionTitle}>Câu Chuyện</Text>
      </View>

      {isLoading || error ? (
        <ApiFeedback loading={isLoading} error={error} onRetry={onRetry ?? (() => undefined)} />
      ) : stories.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons color={COLORS.primary} name="book-outline" size={28} />
          <Text style={styles.emptyTitle}>Chưa có dữ liệu câu chuyện</Text>
          <Text style={styles.emptySubtitle}>
            Chưa có bài viết ký sự nông sản nào được xuất bản.
          </Text>
        </View>
      ) : (
        stories.slice(0, 2).map((story) => (
          <View key={story.id} style={styles.card}>
            {story.coverUrl ? (
              <Image
                accessibilityLabel={story.title}
                resizeMode="cover"
                source={{ uri: story.coverUrl }}
                style={styles.storyImage}
              />
            ) : (
              <View style={[styles.storyImage, styles.storyImagePlaceholder]}>
                <Ionicons color={COLORS.primary} name="leaf-outline" size={32} />
              </View>
            )}

            <View style={styles.content}>
              <View style={styles.metaRow}>
                {story.provinceName ? (
                  <>
                    <View style={styles.locationGroup}>
                      <Ionicons color={COLORS.primary} name="location-outline" size={12} />
                      <Text ellipsizeMode="tail" numberOfLines={1} style={styles.metaText}>
                        {story.provinceName}
                      </Text>
                    </View>
                    <Text style={styles.dot}>•</Text>
                  </>
                ) : null}
                <Text style={styles.metaText}>{story.readingTimeMinutes} phút đọc</Text>
              </View>

              <Text ellipsizeMode="tail" numberOfLines={2} style={styles.storyTitle}>
                {story.title}
              </Text>

              {story.excerpt ? (
                <Text ellipsizeMode="tail" numberOfLines={3} style={styles.storyExcerpt}>
                  {story.excerpt}
                </Text>
              ) : null}

              <Pressable
                accessibilityRole="button"
                onPress={() => onReadStory?.(story.slug || story.id)}
                style={({ pressed }) => [styles.readMoreRow, pressed && styles.btnPressed]}
              >
                <Text style={styles.readMoreText}>Khám phá câu chuyện</Text>
                <Ionicons color={COLORS.primary} name="arrow-forward" size={14} />
              </Pressable>
            </View>
          </View>
        ))
      )}

      {stories.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onViewMoreStories}
          style={({ pressed }) => [styles.browseBtn, pressed && styles.btnPressed]}
        >
          <Text style={styles.browseBtnText}>Đọc thêm ký sự nông sản</Text>
          <Ionicons color={COLORS.primary} name="arrow-forward" size={16} />
        </Pressable>
      ) : null}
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
    gap: SPACING.xs,
  },
  eyebrow: {
    color: COLORS.primary,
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
    overflow: 'hidden',
  },
  storyImage: {
    height: 180,
    width: '100%',
  },
  storyImagePlaceholder: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    justifyContent: 'center',
  },
  content: {
    gap: SPACING.base,
    padding: SPACING.xl,
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  locationGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  metaText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  dot: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
  },
  storyTitle: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    lineHeight: 22,
  },
  storyExcerpt: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
  },
  readMoreRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.xs,
    marginTop: 4,
  },
  readMoreText: {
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
