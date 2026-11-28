import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HomeHeader } from '@/features/home';
import { ProfileHeader } from '@/features/profile';
import { apiRequest, isRecord } from '@/services/api-client';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

interface StoryDetail {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverUrl: string | null;
  provinceName: string;
  vendorName: string;
  vendorId: string | null;
  readingTimeMinutes: number;
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function parseStoryDetail(payload: unknown): StoryDetail | null {
  const root = isRecord(payload) && isRecord(payload['data']) ? payload['data'] : payload;
  if (!isRecord(root)) return null;

  const cover = isRecord(root['cover']) ? root['cover'] : null;
  const location = isRecord(root['location']) ? root['location'] : null;
  const vendor = isRecord(root['vendor']) ? root['vendor'] : null;

  return {
    id: readString(root['id']),
    slug: readString(root['slug']),
    title: readString(root['title'], 'Câu chuyện OCOP'),
    excerpt: readString(root['excerpt'] ?? root['summary']),
    content: readString(root['content'] ?? root['body'] ?? root['excerpt']),
    coverUrl:
      typeof cover?.['url'] === 'string'
        ? cover['url']
        : typeof root['coverUrl'] === 'string'
          ? root['coverUrl']
          : null,
    provinceName: readString(location?.['provinceName'] ?? root['provinceName']),
    vendorName: readString(vendor?.['displayName'] ?? root['vendorName']),
    vendorId: typeof vendor?.['id'] === 'string' ? vendor['id'] : null,
    readingTimeMinutes:
      typeof root['readingTimeMinutes'] === 'number' ? root['readingTimeMinutes'] : 5,
  };
}

export default function StoryDetailRoute() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug?: string | string[] }>();
  const storySlug = Array.isArray(slug) ? slug[0] : slug;

  const [story, setStory] = useState<StoryDetail | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(storySlug));
  const [error, setError] = useState<string>();
  const [revision, setRevision] = useState(0);

  const retry = useCallback(() => {
    setIsLoading(true);
    setError(undefined);
    setRevision((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!storySlug) return;
    let isActive = true;
    void apiRequest(`/api/v1/stories/${encodeURIComponent(storySlug)}`)
      .then((payload) => {
        if (isActive) {
          setStory(parseStoryDetail(payload));
          setError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (isActive) {
          setStory(null);
          setError(
            reason instanceof Error ? reason.message : 'Không thể tải nội dung câu chuyện OCOP.',
          );
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [revision, storySlug]);

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <HomeHeader
        onNotificationsPress={() => {
          router.push('/profile/notifications');
        }}
        onSearchPress={() => {
          router.push('/search');
        }}
      />
      <ProfileHeader title={story?.title ?? 'Câu chuyện OCOP'} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isLoading || error ? (
          <ApiFeedback loading={isLoading} {...(error ? { error } : {})} onRetry={retry} />
        ) : !story ? (
          <View style={styles.emptyCard}>
            <Ionicons color={COLORS.primary} name="book-outline" size={32} />
            <Text style={styles.emptyTitle}>Chưa có dữ liệu câu chuyện</Text>
            <Text style={styles.emptySubtitle}>
              Câu chuyện bạn đang tìm kiếm hiện chưa có hoặc đã ngừng xuất bản.
            </Text>
          </View>
        ) : (
          <View style={styles.storyCard}>
            {story.coverUrl ? (
              <Image
                resizeMode="cover"
                source={{ uri: story.coverUrl }}
                style={styles.coverImage}
              />
            ) : null}
            <View style={styles.storyBody}>
              <Text style={styles.metaText}>
                {[
                  story.provinceName,
                  story.vendorName,
                  `${String(story.readingTimeMinutes)} phút đọc`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              <Text style={styles.title}>{story.title}</Text>
              {story.excerpt ? <Text style={styles.excerpt}>{story.excerpt}</Text> : null}
              <Text style={styles.contentText}>{story.content}</Text>
              {story.vendorId ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    router.push({
                      pathname: '/vendor/[id]',
                      params: { id: story.vendorId ?? '' },
                    });
                  }}
                  style={styles.vendorButton}
                >
                  <Ionicons color={COLORS.primary} name="storefront-outline" size={18} />
                  <Text style={styles.vendorButtonLabel}>Xem gian hàng {story.vendorName}</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: COLORS.background,
    flex: 1,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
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
    textAlign: 'center',
  },
  emptySubtitle: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.base,
    lineHeight: 20,
    textAlign: 'center',
  },
  storyCard: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    overflow: 'hidden',
  },
  coverImage: {
    aspectRatio: 1.6,
    backgroundColor: COLORS.mintContainer,
    width: '100%',
  },
  storyBody: {
    gap: SPACING.md,
    padding: SPACING.xl,
  },
  metaText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xxl,
    fontWeight: '700',
    lineHeight: 28,
  },
  excerpt: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    lineHeight: 22,
  },
  contentText: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.base,
    lineHeight: 24,
  },
  vendorButton: {
    alignItems: 'center',
    borderColor: COLORS.primary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    justifyContent: 'center',
    marginTop: SPACING.sm,
    minHeight: 46,
    paddingHorizontal: SPACING.lg,
  },
  vendorButtonLabel: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.base,
    fontWeight: '700',
  },
});
