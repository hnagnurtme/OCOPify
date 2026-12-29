import { AntDesign, Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { useCartStore } from '@/entities/cart';
import { CartToastHost } from '@/entities/cart';
import { useSessionStore } from '@/entities/session';
import { isVendorSession } from '@/navigation/session-routing';
import {
  setAccessTokenProvider,
  setRefreshSessionHandler,
  setUnauthorizedHandler,
} from '@/services/api-client';
import { refreshAuthSession } from '@/services/auth';
import { DemoNoticeFrame } from '@/shared/ui/demo-notice-frame';

const ICON_FONTS = {
  ...Ionicons.font,
  ...AntDesign.font,
};

setAccessTokenProvider(() => useSessionStore.getState().accessToken);
setUnauthorizedHandler((failedToken) => {
  const session = useSessionStore.getState();
  if (failedToken && session.accessToken === failedToken) session.clearAuth();
});
setRefreshSessionHandler(async () => {
  const { refreshToken, persistAuthSession } = useSessionStore.getState();
  if (!refreshToken) {
    return null;
  }
  try {
    const refreshed = await refreshAuthSession(refreshToken);
    await persistAuthSession({
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken ?? refreshToken,
      user: refreshed.user,
    });
    return refreshed.accessToken;
  } catch {
    return null;
  }
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(ICON_FONTS);
  const accessToken = useSessionStore((state) => state.accessToken);
  const user = useSessionStore((state) => state.user);
  const isVendor = isVendorSession(accessToken, user?.role);
  const isHydrated = useSessionStore((state) => state.isHydrated);
  const isSessionConsistent = !accessToken || user !== null;
  const checkAuth = useSessionStore((state) => state.checkAuth);
  const fetchCart = useCartStore((state) => state.fetchCart);
  const fetchAddresses = useCartStore((state) => state.fetchAddresses);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  const userId = user?.id;
  useEffect(() => {
    useCartStore.getState().reset();
  }, [userId]);

  useEffect(() => {
    if (isHydrated && accessToken && !isVendor) {
      void fetchCart().catch(() => undefined);
      void fetchAddresses().catch(() => undefined);
    }
  }, [accessToken, fetchAddresses, fetchCart, isHydrated, isVendor]);

  if (fontError) {
    throw fontError;
  }

  // Do not let protected groups evaluate during the small window where the
  // token has been restored but the serialized user is not available yet.
  // Expo Router would otherwise unmount /(vendor) and fall back to /home.
  if (!fontsLoaded || !isHydrated || !isSessionConsistent) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator accessibilityLabel="Đang tải ứng dụng" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <DemoNoticeFrame>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Protected guard={isVendor}>
            <Stack.Screen name="(vendor)" />
          </Stack.Protected>
          <Stack.Protected guard={!isVendor}>
            <Stack.Screen name="forgot-password" />
            <Stack.Screen name="home" />
            <Stack.Screen name="login" />
            <Stack.Screen name="order/tracking/[id]" />
            <Stack.Screen name="product/[id]" />
            <Stack.Screen name="profile/[section]" />
            <Stack.Screen name="profile/addresses" />
            <Stack.Screen name="profile/change-password" />
            <Stack.Screen name="profile/edit" />
            <Stack.Screen name="profile/notifications" />
            <Stack.Screen name="profile/orders" />
            <Stack.Screen name="profile/payments" />
            <Stack.Screen name="profile/vouchers" />
            <Stack.Screen name="map" />
            <Stack.Screen name="register" />
            <Stack.Screen name="search" />
            <Stack.Screen name="story/[slug]" />
            <Stack.Screen name="vendor/[id]" />
            <Stack.Screen name="vendor/register" />
            <Stack.Screen name="chat/index" />
            <Stack.Screen name="chat/[vendorId]" />
            <Stack.Screen name="messages" />
            <Stack.Screen name="cart/index" />
            <Stack.Screen name="checkout/index" />
            <Stack.Screen name="profile/index" />
          </Stack.Protected>
          <Stack.Screen name="support" />
        </Stack>
        {!isVendor && <CartToastHost />}
      </DemoNoticeFrame>
    </SafeAreaProvider>
  );
}
