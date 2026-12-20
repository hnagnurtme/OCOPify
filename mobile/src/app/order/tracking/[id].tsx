import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';

import { COLORS, RADIUS, SPACING } from '@/shared/ui/tokens';

const STEPS = ['Đã đặt hàng', 'Chờ xác nhận', 'Đang vận chuyển', 'Giao thành công'];

export default function OrderTrackingScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="Quay lại" onPress={() => router.back()}>
          <Ionicons color={COLORS.textPrimary} name="chevron-back" size={26} />
        </Pressable>
        <Text style={styles.headerTitle}>Theo dõi đơn hàng</Text>
      </View>
      <View style={styles.content}>
        <View style={styles.successIcon}>
          <Ionicons color={COLORS.surface} name="checkmark" size={34} />
        </View>
        <Text style={styles.title}>Đặt hàng thành công</Text>
        <Text style={styles.orderCode}>Mã đơn: {id ?? 'OCOP-NEW-ORDER'}</Text>
        <View style={styles.card}>
          {STEPS.map((step, index) => (
            <View key={step} style={styles.stepRow}>
              <View style={[styles.stepDot, index === 0 && styles.stepDotActive]} />
              {index < STEPS.length - 1 ? <View style={styles.stepLine} /> : null}
              <Text style={[styles.stepText, index === 0 && styles.stepTextActive]}>{step}</Text>
            </View>
          ))}
        </View>
        <Pressable onPress={() => router.replace('/')} style={styles.homeButton}>
          <Text style={styles.homeButtonText}>Về trang chủ</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: COLORS.background, flex: 1 },
  header: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
  },
  headerTitle: { color: COLORS.textPrimary, fontSize: 21, fontWeight: '700' },
  content: { alignItems: 'center', padding: SPACING.xl },
  successIcon: {
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 34,
    height: 68,
    justifyContent: 'center',
    marginTop: SPACING.xxxl,
    width: 68,
  },
  title: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '800', marginTop: SPACING.xl },
  orderCode: { color: COLORS.textMuted, fontSize: 14, marginTop: SPACING.sm },
  card: {
    alignSelf: 'stretch',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    marginTop: SPACING.xxxl,
    padding: SPACING.xl,
  },
  stepRow: { alignItems: 'center', flexDirection: 'row', minHeight: 52, position: 'relative' },
  stepDot: { backgroundColor: COLORS.border, borderRadius: 7, height: 14, width: 14 },
  stepDotActive: { backgroundColor: COLORS.primary },
  stepLine: {
    backgroundColor: COLORS.border,
    height: 38,
    left: 6,
    position: 'absolute',
    top: 31,
    width: 2,
  },
  stepText: { color: COLORS.textMuted, fontSize: 15, marginLeft: SPACING.lg },
  stepTextActive: { color: COLORS.primary, fontWeight: '700' },
  homeButton: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    marginTop: SPACING.xxxl,
    paddingHorizontal: 42,
    paddingVertical: SPACING.md,
  },
  homeButtonText: { color: COLORS.surface, fontSize: 15, fontWeight: '700' },
});
