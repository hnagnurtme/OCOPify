import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, SPACING } from '@/shared/ui/tokens';

type HomeHeaderProps = {
  onSearchPress?: () => void;
  onNotificationsPress?: () => void;
  hasUnreadNotifications?: boolean;
};

export function HomeHeader({
  onSearchPress,
  onNotificationsPress,
  hasUnreadNotifications = true,
}: HomeHeaderProps) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, 44);

  return (
    <View style={[styles.wrapper, { paddingTop: topInset }]}>
      <View style={styles.header}>
        {/* Brand Logo */}
        <Image
          accessibilityLabel="OCOPify"
          resizeMode="contain"
          source={require('../../../../assets/images/figma/logo_header.png')}
          style={styles.logo}
        />

        {/* App utilities */}
        <View style={styles.utilities}>
          <Pressable
            accessibilityLabel="Tìm kiếm đặc sản"
            accessibilityRole="button"
            hitSlop={8}
            onPress={onSearchPress}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.btnPressed]}
          >
            <Ionicons color={COLORS.textPrimary} name="search-outline" size={22} />
          </Pressable>

          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            hitSlop={8}
            onPress={onNotificationsPress}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.btnPressed]}
          >
            <Ionicons color={COLORS.textPrimary} name="notifications-outline" size={22} />
            {hasUnreadNotifications ? <View style={styles.unreadDot} /> : null}
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: COLORS.surface,
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    zIndex: 10,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 64,
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
  },
  logo: {
    height: 48,
    width: 130,
  },
  utilities: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  iconBtn: {
    alignItems: 'center',
    borderRadius: 22,
    height: 44,
    justifyContent: 'center',
    position: 'relative',
    width: 44,
  },
  btnPressed: {
    backgroundColor: COLORS.background,
  },
  unreadDot: {
    backgroundColor: COLORS.flashSaleOrange,
    borderColor: COLORS.surface,
    borderRadius: 4,
    borderWidth: 1.5,
    height: 8,
    position: 'absolute',
    right: 10,
    top: 10,
    width: 8,
  },
});

