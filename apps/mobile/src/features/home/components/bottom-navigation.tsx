import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCartStore } from '@/entities/cart';
import { COLORS, FONT_SIZE, SPACING } from '@/shared/ui/tokens';

export type TabKey = 'home' | 'catalog' | 'cart' | 'profile';

interface BottomNavigationProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  cartCount?: number;
}

interface TabItem {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const TABS: TabItem[] = [
  { key: 'home', label: 'Trang chủ', icon: 'home-outline', activeIcon: 'home' },
  { key: 'catalog', label: 'Danh mục', icon: 'grid-outline', activeIcon: 'grid' },
  { key: 'cart', label: 'Giỏ hàng', icon: 'cart-outline', activeIcon: 'cart' },
  { key: 'profile', label: 'Tài khoản', icon: 'person-outline', activeIcon: 'person' },
];

export function BottomNavigation({ activeTab, onTabChange, cartCount }: BottomNavigationProps) {
  const insets = useSafeAreaInsets();
  const storeCartCount = useCartStore((state) => state.totalQuantity);
  const resolvedCartCount = cartCount ?? storeCartCount;

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, SPACING.xs) }]}>
      <View style={styles.tabRow}>
        {TABS.map((tab) => {
          const isActive = tab.key === activeTab;
          const iconColor = isActive ? COLORS.primary : COLORS.textMuted;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                onTabChange(tab.key);
              }}
              style={styles.tabItem}
            >
              <View style={styles.iconWrapper}>
                <Ionicons color={iconColor} name={isActive ? tab.activeIcon : tab.icon} size={22} />
                {tab.key === 'cart' && resolvedCartCount > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{resolvedCartCount}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.divider,
    borderTopWidth: 1,
  },
  tabRow: {
    alignItems: 'center',
    flexDirection: 'row',
    minHeight: 58,
    paddingVertical: SPACING.xs,
    justifyContent: 'space-around',
  },
  tabItem: {
    minWidth: 0,
    alignItems: 'center',
    flex: 1,
    gap: 3,
    justifyContent: 'center',
    paddingVertical: SPACING.xs,
  },
  iconWrapper: {
    position: 'relative',
  },
  tabLabel: {
    maxWidth: '100%',
    textAlign: 'center',
    flexShrink: 1,
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.xs,
    fontWeight: '500',
  },
  tabLabelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  badge: {
    alignItems: 'center',
    backgroundColor: COLORS.flashSaleOrange,
    borderRadius: 8,
    height: 16,
    justifyContent: 'center',
    minWidth: 16,
    paddingHorizontal: 3,
    position: 'absolute',
    right: -8,
    top: -4,
  },
  badgeText: {
    color: COLORS.surface,
    fontSize: 9,
    fontWeight: '700',
  },
});
