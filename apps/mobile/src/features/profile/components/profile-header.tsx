import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';

export function ProfileHeader({
  title,
  rightIcon = 'menu',
  rightAccessibilityLabel = 'Mở menu hồ sơ',
  onRightPress,
}: {
  title: string;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  rightAccessibilityLabel?: string;
  onRightPress?: () => void;
}) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quay lại"
        hitSlop={8}
        onPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/');
          }
        }}
        style={styles.backButton}
      >
        <Ionicons name="arrow-back" size={24} color={COLORS.textPrimary} />
      </Pressable>
      <Text accessibilityRole="header" ellipsizeMode="tail" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={rightAccessibilityLabel}
        hitSlop={8}
        onPress={() => {
          if (onRightPress) {
            onRightPress();
          } else {
            router.push('/profile');
          }
        }}
        style={styles.menuButton}
      >
        <Ionicons name={rightIcon} size={24} color={COLORS.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 56,
    paddingVertical: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.xl,
    backgroundColor: COLORS.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: {
    flex: 1,
    minWidth: 0,
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.xl + 2,
    fontWeight: '700',
  },
  menuButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: COLORS.primaryLight,
  },
});
