import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSessionStore } from '@/entities/session';
import { getCustomerConversations } from '@/services/chat';
import { getUnreadNotificationCount } from '@/services/notifications';
import { COLORS, SPACING } from '@/shared/ui/tokens';

interface HomeHeaderProps {
  onSearchPress?: () => void;
  onMessagesPress?: () => void;
  onNotificationsPress?: () => void;
  hasUnreadMessages?: boolean;
  hasUnreadNotifications?: boolean;
}

export function HomeHeader({
  onSearchPress,
  onMessagesPress,
  onNotificationsPress,
  hasUnreadMessages,
  hasUnreadNotifications,
}: HomeHeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topInset = insets.top;
  const isAuthenticated = useSessionStore((state) => Boolean(state.accessToken));
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!isAuthenticated) {
        setUnreadNotificationsCount(0);
        setUnreadChatCount(0);
        return;
      }
      let active = true;
      void getUnreadNotificationCount().then((count) => {
        if (active) setUnreadNotificationsCount(count);
      });
      void getCustomerConversations()
        .then((res) => {
          if (active) setUnreadChatCount(res.totalUnreadCount);
        })
        .catch(() => {
          // Ignore silent background header poll errors
        });
      return () => {
        active = false;
      };
    }, [isAuthenticated]),
  );

  const showChatBadge = hasUnreadMessages ?? unreadChatCount > 0;
  const showNoticeBadge = hasUnreadNotifications ?? unreadNotificationsCount > 0;

  const handleSearchPress = () => {
    if (onSearchPress) {
      onSearchPress();
      return;
    }
    router.push('/search');
  };

  const handleMessagesPress = () => {
    if (onMessagesPress) {
      onMessagesPress();
      return;
    }
    router.push('/chat');
  };

  const handleNotificationsPress = () => {
    if (onNotificationsPress) {
      onNotificationsPress();
      return;
    }
    router.push('/profile/notifications');
  };

  return (
    <View style={[styles.wrapper, { paddingTop: topInset }]}>
      <View style={styles.header}>
        {/* Brand Logo */}
        <Image
          accessibilityLabel="OCOPify"
          resizeMode="contain"
          // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro static asset
          source={require('../../../../assets/images/figma/logo_header.png') as ImageSourcePropType}
          style={styles.logo}
        />

        {/* App utilities */}
        <View style={styles.utilities}>
          <Pressable
            accessibilityLabel="Bản đồ số đặc sản OCOP 34 tỉnh thành"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              router.push('/map');
            }}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.btnPressed]}
          >
            <Ionicons color={COLORS.primary} name="map-outline" size={22} />
          </Pressable>

          <Pressable
            accessibilityLabel="Tìm kiếm đặc sản"
            accessibilityRole="button"
            hitSlop={8}
            onPress={handleSearchPress}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.btnPressed]}
          >
            <Ionicons color={COLORS.textPrimary} name="search-outline" size={22} />
          </Pressable>

          <Pressable
            accessibilityLabel="Tin nhắn"
            accessibilityRole="button"
            hitSlop={8}
            onPress={handleMessagesPress}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.btnPressed]}
          >
            <Ionicons color={COLORS.textPrimary} name="chatbubble-ellipses-outline" size={22} />
            {unreadChatCount > 0 ? (
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </Text>
              </View>
            ) : showChatBadge ? (
              <View style={styles.unreadDot} />
            ) : null}
          </Pressable>

          <Pressable
            accessibilityLabel="Thông báo"
            accessibilityRole="button"
            hitSlop={8}
            onPress={handleNotificationsPress}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.btnPressed]}
          >
            <Ionicons color={COLORS.textPrimary} name="notifications-outline" size={22} />
            {unreadNotificationsCount > 0 ? (
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>
                  {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                </Text>
              </View>
            ) : showNoticeBadge ? (
              <View style={styles.unreadDot} />
            ) : null}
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
    minHeight: 64,
    paddingVertical: SPACING.xs,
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
  countBadge: {
    alignItems: 'center',
    backgroundColor: COLORS.flashSaleOrange,
    borderColor: COLORS.surface,
    borderRadius: 9,
    borderWidth: 1.5,
    height: 17,
    justifyContent: 'center',
    minWidth: 17,
    paddingHorizontal: 3,
    position: 'absolute',
    right: 4,
    top: 5,
  },
  countBadgeText: {
    color: COLORS.surface,
    fontSize: 9,
    fontWeight: '800',
  },
});
