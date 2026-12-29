import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { env } from '@/config/env';

import { COLORS, FONT_SIZE, SPACING } from './tokens';

/**
 * Tells every user that orders, reviews and sales are simulated (plan/17 §2,
 * DR-0070). The strip covers the status bar area, so the app below gets its own
 * `SafeAreaProvider`: it measures insets against its own frame and the screens
 * do not leave the notch gap a second time.
 */
export function DemoNoticeFrame({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  if (!env.EXPO_PUBLIC_DEMO_NOTICE) return children;

  return (
    <View style={styles.frame}>
      <View style={[styles.strip, { paddingTop: insets.top + SPACING.xs }]}>
        <Text style={styles.label}>
          Bản demo đồ án: đơn hàng, đánh giá và lượt bán là dữ liệu mô phỏng.
        </Text>
      </View>
      <SafeAreaProvider style={styles.frame}>{children}</SafeAreaProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { flex: 1 },
  strip: {
    backgroundColor: COLORS.goldBg,
    borderBottomColor: COLORS.goldBorder,
    borderBottomWidth: 1,
    paddingBottom: SPACING.xs,
    paddingHorizontal: SPACING.lg,
  },
  label: {
    color: COLORS.textPrimary,
    fontSize: FONT_SIZE.sm,
    fontWeight: '600',
    textAlign: 'center',
  },
});
