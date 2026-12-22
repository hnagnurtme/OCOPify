import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';

import { useSessionStore } from '@/entities/session/store';
import { isVendorSession } from '@/navigation/session-routing';
import { COLORS, FONT_SIZE } from '@/shared/ui/tokens';

export const unstable_settings = { anchor: 'index' };

export default function VendorLayout() {
  const { accessToken, user, isHydrated } = useSessionStore();
  if (!isHydrated || (accessToken !== null && user === null)) return null;
  if (!isVendorSession(accessToken, user?.role))
    return <Redirect href={accessToken ? '/home' : '/login'} />;

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: { backgroundColor: COLORS.surface, borderTopColor: COLORS.border },
        tabBarLabelStyle: { fontSize: FONT_SIZE.md, fontWeight: '600' },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Trang chủ',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="grid-outline"
              color={focused ? COLORS.primary : COLORS.textMuted}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Đơn hàng',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="receipt-outline"
              color={focused ? COLORS.primary : COLORS.textMuted}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: 'Sản phẩm',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="cube-outline"
              color={focused ? COLORS.primary : COLORS.textMuted}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Thêm',
          tabBarIcon: ({ focused, size }) => (
            <Ionicons
              name="person-circle-outline"
              color={focused ? COLORS.primary : COLORS.textMuted}
              size={size}
            />
          ),
        }}
      />
      <Tabs.Screen name="revenue" options={{ href: null }} />
      <Tabs.Screen name="promotions" options={{ href: null }} />
      <Tabs.Screen name="support" options={{ href: null }} />
      <Tabs.Screen name="certifications" options={{ href: null }} />
      <Tabs.Screen name="store-settings" options={{ href: null }} />
      <Tabs.Screen name="inventory" options={{ href: null }} />
      <Tabs.Screen name="dashboard" options={{ href: null }} />
      <Tabs.Screen name="products/create" options={{ href: null }} />
      <Tabs.Screen name="products/[id]/edit" options={{ href: null }} />
      <Tabs.Screen name="order/[subOrderCode]" options={{ href: null }} />
    </Tabs>
  );
}
