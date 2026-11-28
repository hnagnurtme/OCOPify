import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSessionStore } from '@/entities/session';
import type { TabKey } from '@/features/home';
import { BottomNavigation } from '@/features/home';
import { HomeHeader } from '@/features/home';
import { ProfileHeader } from '@/features/profile/components/profile-header';
import { getInitials, resolveProfileUser, useProfileStore } from '@/features/profile/profile-store';
import { apiRequest } from '@/services/api-client';
import { COLORS } from '@/shared/ui/tokens';

interface MenuItem {
  section: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const MENU_ITEMS: MenuItem[] = [
  { section: 'orders', label: 'Đơn mua', icon: 'cube-outline' },
  { section: 'chat', label: 'Tin nhắn Gian hàng (HTX)', icon: 'chatbubbles-outline' },
  { section: 'notifications', label: 'Thông báo', icon: 'notifications-outline' },
  { section: 'vouchers', label: 'Kho Voucher', icon: 'ticket-outline' },
  { section: 'map', label: 'Bản đồ số OCOP 34 Tỉnh Thành', icon: 'map-outline' },
  { section: 'payments', label: 'Ngân hàng & Thẻ', icon: 'business-outline' },
  { section: 'addresses', label: 'Địa chỉ của tôi', icon: 'location-outline' },
  { section: 'change-password', label: 'Đổi mật khẩu', icon: 'lock-closed-outline' },
  {
    section: 'support',
    label: 'Trợ giúp & Chính sách Bảo vệ 72h',
    icon: 'shield-checkmark-outline',
  },
];

export function ProfileScreen() {
  const router = useRouter();
  const accessToken = useSessionStore((state) => state.accessToken);
  const sessionUser = useSessionStore((state) => state.user);
  const clearAuth = useSessionStore((state) => state.clearAuth);
  const profile = useProfileStore((state) => state.profile);
  const isLoading = useProfileStore((state) => state.isLoading);
  const error = useProfileStore((state) => state.error);
  const fetchProfile = useProfileStore((state) => state.fetchProfile);
  const resetProfile = useProfileStore((state) => state.reset);

  const user = resolveProfileUser(profile, sessionUser);

  useEffect(() => {
    void fetchProfile();
  }, [accessToken, fetchProfile]);

  const openSection = (section: string) => {
    if (section === 'orders') router.push('/profile/orders');
    else if (section === 'chat') router.push('/chat');
    else if (section === 'notifications') router.push('/profile/notifications');
    else if (section === 'vouchers') router.push('/profile/vouchers');
    else if (section === 'map') router.push('/map');
    else if (section === 'payments' || section === 'payment') router.push('/profile/payments');
    else if (section === 'addresses') router.push('/profile/addresses');
    else if (section === 'change-password' || section === 'settings')
      router.push('/profile/change-password');
    else if (section === 'help' || section === 'support') router.push('/support');
    else router.push({ pathname: '/profile/[section]', params: { section } });
  };

  const handleTab = (tab: TabKey) => {
    if (tab === 'home') router.navigate('/');
    else if (tab === 'catalog') router.push('/search');
    else if (tab === 'cart') router.push('/cart');
  };

  const logout = () => {
    void apiRequest('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    clearAuth();
    resetProfile();
    router.replace('/login');
  };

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
      <ProfileHeader
        title="Hồ sơ của tôi"
        rightIcon="settings-outline"
        rightAccessibilityLabel="Cài đặt và chỉnh sửa hồ sơ"
        onRightPress={() => {
          router.push('/profile/edit');
        }}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {isLoading && !user ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.emptySubtitle}>Đang tải thông tin hồ sơ...</Text>
          </View>
        ) : !user ? (
          <View style={styles.emptyCard}>
            <Ionicons name="person-circle-outline" size={48} color={COLORS.primary} />
            <Text style={styles.emptyTitle}>Chưa có dữ liệu hồ sơ</Text>
            <Text style={styles.emptySubtitle}>
              {error ?? 'Vui lòng đăng nhập để xem và quản lý thông tin tài khoản của bạn.'}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                router.replace('/login');
              }}
              style={({ pressed }) => [styles.loginButton, pressed && styles.pressed]}
            >
              <Text style={styles.loginLabel}>Đăng nhập</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.userProfileHero}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Chỉnh sửa ảnh đại diện và hồ sơ"
              onPress={() => {
                router.push('/profile/edit');
              }}
              style={({ pressed }) => [styles.avatarShadowWrap, pressed && styles.pressed]}
            >
              <View style={styles.avatar}>
                {user.avatarUrl ? (
                  <Image
                    source={{ uri: user.avatarUrl }}
                    resizeMode="cover"
                    style={styles.avatarImage}
                  />
                ) : (
                  <Text maxFontSizeMultiplier={1.15} style={styles.avatarText}>
                    {getInitials(user.fullName || user.username || user.email)}
                  </Text>
                )}
              </View>
            </Pressable>

            <View style={styles.avatarCopy}>
              <Text ellipsizeMode="tail" numberOfLines={1} style={styles.username}>
                {user.fullName || user.username || 'Khách hàng OCOPify'}
              </Text>
              <Text ellipsizeMode="tail" numberOfLines={1} style={styles.userSubMeta}>
                {[user.phoneNumber, user.maskedPhoneNumber].find(Boolean) ??
                  'Chưa cập nhật số điện thoại'}
              </Text>
              {user.email || user.maskedEmail ? (
                <Text ellipsizeMode="tail" numberOfLines={1} style={styles.userEmailMuted}>
                  {user.email || user.maskedEmail}
                </Text>
              ) : null}
              {error ? <Text style={styles.errorBanner}>{error}</Text> : null}
            </View>
          </View>
        )}

        <View style={styles.accountSectionHeader}>
          <Text style={styles.accountTitle}>Tài khoản của tôi</Text>
        </View>
        <View style={styles.menuGrid}>
          {MENU_ITEMS.map((item) => (
            <Pressable
              key={item.section}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => {
                openSection(item.section);
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.menuPressed]}
            >
              <Ionicons name={item.icon} size={25} color={COLORS.primary} />
              <Text ellipsizeMode="tail" numberOfLines={2} style={styles.menuLabel}>
                {item.label}
              </Text>
              <Ionicons name="chevron-forward" size={20} color={COLORS.textMuted} />
            </Pressable>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            router.push('/vendor/register');
          }}
          style={({ pressed }) => [styles.vendorBanner, pressed && styles.pressed]}
        >
          <View style={styles.vendorBannerIcon}>
            <Ionicons name="storefront-outline" size={24} color={COLORS.primary} />
          </View>
          <View style={styles.vendorBannerCopy}>
            <Text ellipsizeMode="tail" numberOfLines={1} style={styles.vendorBannerTitle}>
              Đăng ký trở thành Người bán
            </Text>
            <Text ellipsizeMode="tail" numberOfLines={2} style={styles.vendorBannerText}>
              Mở gian hàng và bắt đầu bán đặc sản OCOP
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={COLORS.primary} />
        </Pressable>

        <Pressable onPress={logout} style={styles.logout}>
          <Ionicons name="log-out-outline" size={19} color={COLORS.error} />
          <Text style={styles.logoutLabel}>Đăng xuất</Text>
        </Pressable>
      </ScrollView>
      <BottomNavigation activeTab="profile" onTabChange={handleTab} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, gap: 14, paddingBottom: 28 },
  emptyCard: {
    alignItems: 'center',
    gap: 12,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  emptyTitle: { color: COLORS.textPrimary, fontSize: 18, fontWeight: '700' },
  emptySubtitle: {
    color: COLORS.textMuted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  errorBanner: {
    color: COLORS.error,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
    textAlign: 'center',
  },
  userProfileHero: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 12,
    paddingBottom: 4,
    paddingHorizontal: 16,
    gap: 12,
  },
  avatarShadowWrap: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: COLORS.surface,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAF5EC',
    borderWidth: 2,
    borderColor: '#CDE5CF',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 88,
    height: 88,
    borderRadius: 44,
  },
  avatarText: { color: COLORS.primary, fontSize: 28, fontWeight: '800' },
  avatarCopy: {
    width: '100%',
    flexShrink: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  username: {
    flexShrink: 1,
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  userSubMeta: {
    flexShrink: 1,
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  userEmailMuted: {
    flexShrink: 1,
    color: COLORS.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  loginButton: {
    minHeight: 48,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  loginLabel: { color: COLORS.surface, fontSize: 16, fontWeight: '700' },
  accountSectionHeader: {
    marginTop: 18,
    marginBottom: 2,
  },
  accountTitle: { color: COLORS.textPrimary, fontSize: 20, fontWeight: '700' },
  vendorBanner: {
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#CDE5CF',
    backgroundColor: COLORS.primaryLight,
  },
  vendorBannerIcon: {
    width: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surface,
  },
  vendorBannerCopy: { flex: 1, minWidth: 0, gap: 3 },
  vendorBannerTitle: { color: COLORS.primary, fontSize: 16, fontWeight: '700' },
  vendorBannerText: { color: COLORS.textMuted, fontSize: 13, lineHeight: 18 },
  menuGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  menuItem: {
    width: '48%',
    minHeight: 74,
    flexGrow: 1,
    flexBasis: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  menuLabel: {
    flex: 1,
    minWidth: 0,
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  menuPressed: { backgroundColor: COLORS.primaryLight },
  logout: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F3C6C6',
    backgroundColor: '#FFF5F5',
  },
  logoutLabel: { color: COLORS.error, fontSize: 15, fontWeight: '700' },
  pressed: { opacity: 0.75 },
});
