import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type StoriesSectionProps = {
  onReadStory?: (storyId: string) => void;
  onViewMoreStories?: () => void;
};

export function StoriesSection({ onReadStory, onViewMoreStories }: StoriesSectionProps) {
  return (
    <View style={styles.container}>
      {/* Introduction */}
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>HỒN ĐẤT - HỒN NGƯỜI</Text>
        <Text style={styles.sectionTitle}>Câu Chuyện</Text>
      </View>

      {/* Featured Story Card */}
      <View style={styles.card}>
        <Image
          accessibilityLabel="Hành trình 300 năm trà Suối Giàng"
          resizeMode="cover"
          source={require('../../../../assets/images/figma/story_suoigiang.png')}
          style={styles.storyImage}
        />

        <View style={styles.content}>
          <View style={styles.metaRow}>
            <View style={styles.locationGroup}>
              <Ionicons color={COLORS.primary} name="location-outline" size={12} />
              <Text style={styles.metaText}>Yên Bái</Text>
            </View>
            <Text style={styles.dot}>•</Text>
            <Text style={styles.metaText}>12 phút đọc</Text>
          </View>

          <Text style={styles.storyTitle}>
            Hành trình 300 năm của những gốc trà cổ thụ trên đỉnh mây Suối Giàng
          </Text>

          <Text numberOfLines={3} style={styles.storyExcerpt}>
            Những cây trà cổ thụ đứng sừng sững giữa ngàn mây mù quanh năm, nuôi dưỡng bởi sương
            núi và bàn tay cần mẫn của bao thế hệ đồng bào H’Mông gìn giữ từng búp non tinh khiết...
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => onReadStory?.('tra-suoi-giang-300-nam')}
            style={({ pressed }) => [styles.readMoreRow, pressed && styles.btnPressed]}
          >
            <Text style={styles.readMoreText}>Khám phá câu chuyện</Text>
            <Ionicons color={COLORS.primary} name="arrow-forward" size={14} />
          </Pressable>
        </View>
      </View>

      {/* Browse action */}
      <Pressable
        accessibilityRole="button"
        onPress={onViewMoreStories}
        style={({ pressed }) => [styles.browseBtn, pressed && styles.btnPressed]}
      >
        <Text style={styles.browseBtnText}>Đọc thêm ký sự nông sản</Text>
        <Ionicons color={COLORS.primary} name="arrow-forward" size={16} />
      </Pressable>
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

