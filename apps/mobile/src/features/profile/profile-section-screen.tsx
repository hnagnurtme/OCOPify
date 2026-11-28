import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfileHeader } from '@/features/profile/components/profile-header';
import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

type IconName = keyof typeof Ionicons.glyphMap;

const SECTIONS: Record<string, { title: string; icon: IconName; description: string }> = {
  orders: {
    title: 'Đơn mua',
    icon: 'receipt-outline',
    description: 'Theo dõi đơn chờ xác nhận, đang giao và đã hoàn thành.',
  },
  addresses: {
    title: 'Sổ địa chỉ',
    icon: 'location-outline',
    description: 'Thêm, chỉnh sửa và chọn địa chỉ nhận hàng mặc định.',
  },
  payment: {
    title: 'Phương thức thanh toán',
    icon: 'card-outline',
    description: 'Liên kết ngân hàng, thẻ và ví điện tử để thanh toán nhanh hơn.',
  },
  settings: {
    title: 'Cài đặt',
    icon: 'settings-outline',
    description: 'Thông báo, bảo mật tài khoản và đổi mật khẩu.',
  },
  help: {
    title: 'Trợ giúp',
    icon: 'help-circle-outline',
    description: 'Câu hỏi thường gặp và kênh liên hệ đội ngũ hỗ trợ OCOPify.',
  },
  cart: {
    title: 'Giỏ hàng',
    icon: 'cart-outline',
    description: 'Giỏ hàng sẽ hiển thị các sản phẩm OCOP bạn đã chọn.',
  },
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'Chờ xác nhận',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  review: 'Đánh giá',
};

export function ProfileSectionScreen({ section, status }: { section: string; status?: string }) {
  const router = useRouter();
  const config = SECTIONS[section] ?? {
    title: 'Không tìm thấy trang',
    icon: 'alert-circle-outline' as IconName,
    description: 'Trang bạn yêu cầu không tồn tại.',
  };
  const statusLabel = status ? ORDER_STATUS_LABELS[status] : undefined;

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={styles.screen}>
      <ProfileHeader title={statusLabel ? `${config.title} · ${statusLabel}` : config.title} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <View style={styles.iconCircle}>
            <Ionicons name={config.icon} size={32} color={COLORS.primary} />
          </View>
          <Text style={styles.title}>{config.title}</Text>
          <Text style={styles.description}>{config.description}</Text>
          <Text style={styles.badge}>Đang phát triển</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              } else {
                router.replace('/profile');
              }
            }}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          >
            <Text style={styles.buttonLabel}>Quay lại hồ sơ</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: SPACING.xl },
  card: {
    alignItems: 'center',
    gap: SPACING.lg,
    padding: SPACING.xxxl,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
  },
  title: { color: COLORS.textPrimary, fontSize: FONT_SIZE.xl + 2, fontWeight: '700' },
  description: {
    color: COLORS.textBody,
    fontSize: FONT_SIZE.lg,
    lineHeight: 21,
    textAlign: 'center',
  },
  badge: {
    overflow: 'hidden',
    color: COLORS.flashSaleDark,
    backgroundColor: COLORS.goldBg,
    fontSize: FONT_SIZE.md,
    fontWeight: '700',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
  },
  button: {
    alignSelf: 'stretch',
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primary,
  },
  buttonLabel: { color: COLORS.surface, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  pressed: { opacity: 0.8 },
});
