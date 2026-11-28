import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from './tokens';

interface ApiFeedbackProps {
  error?: string | undefined;
  loading: boolean;
  onRetry: () => void;
}

export function ApiFeedback({ error, loading, onRetry }: ApiFeedbackProps) {
  if (loading) {
    return (
      <View accessibilityRole="progressbar" style={styles.container}>
        <ActivityIndicator color={COLORS.primary} size="large" />
        <Text style={styles.message}>Đang tải dữ liệu...</Text>
      </View>
    );
  }

  if (!error) {
    return null;
  }

  return (
    <View style={styles.container}>
      <Text accessibilityRole="alert" style={styles.error}>
        {error}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
      >
        <Text style={styles.retryLabel}>Thử lại</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: SPACING.md,
    justifyContent: 'center',
    minHeight: 150,
    padding: SPACING.xl,
  },
  message: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.sm,
  },
  error: {
    color: COLORS.error,
    fontSize: FONT_SIZE.base,
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
  },
  retryLabel: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
