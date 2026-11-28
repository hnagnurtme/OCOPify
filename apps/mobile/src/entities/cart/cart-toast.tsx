import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

import { useCartStore } from './store';

export function CartToastHost(): React.JSX.Element | null {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useCartStore((state) => state.toast);
  const hideToast = useCartStore((state) => state.hideToast);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(-16));

  useEffect(() => {
    if (!toast) {
      return;
    }

    opacity.setValue(0);
    translateY.setValue(-16);

    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: -12,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start(() => {
        if (useCartStore.getState().toast?.id === toast.id) hideToast();
      });
    }, 2600);

    return () => {
      clearTimeout(timer);
      opacity.stopAnimation();
      translateY.stopAnimation();
    };
  }, [hideToast, opacity, toast, translateY]);

  if (!toast) {
    return null;
  }

  const isError = toast.type === 'error';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          top: Math.max(insets.top + 8, 44),
          left: Math.max(insets.left + SPACING.lg, SPACING.lg),
          right: Math.max(insets.right + SPACING.lg, SPACING.lg),
        },
      ]}
    >
      <Animated.View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={[
          styles.toastCard,
          isError ? styles.toastCardError : styles.toastCardSuccess,
          {
            opacity,
            transform: [{ translateY }],
          },
        ]}
      >
        <Ionicons
          color={COLORS.surface}
          name={isError ? 'alert-circle' : 'checkmark-circle'}
          size={20}
        />
        <Text numberOfLines={3} ellipsizeMode="tail" style={styles.toastMessage}>
          {toast.message}
        </Text>
        {!isError && toast.message === 'Đã thêm sản phẩm vào giỏ hàng' ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              hideToast();
              router.push('/cart');
            }}
            style={styles.actionButton}
          >
            <Text style={styles.actionLabel}>Xem giỏ</Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityLabel="Đóng thông báo"
            accessibilityRole="button"
            hitSlop={8}
            onPress={hideToast}
          >
            <Ionicons color={COLORS.surface} name="close" size={18} />
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: 'center',
    position: 'absolute',
    zIndex: 9999,
  },
  toastCard: {
    alignItems: 'center',
    borderRadius: RADIUS.xl,
    elevation: 6,
    flexDirection: 'row',
    gap: SPACING.sm,
    maxWidth: 520,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    width: '100%',
  },
  toastCardSuccess: {
    backgroundColor: COLORS.primary,
  },
  toastCardError: {
    backgroundColor: COLORS.error,
  },
  toastMessage: {
    color: COLORS.surface,
    flex: 1,
    fontSize: FONT_SIZE.base,
    fontWeight: '600',
    lineHeight: 20,
  },
  actionButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
  },
  actionLabel: {
    color: COLORS.surface,
    fontSize: FONT_SIZE.sm,
    fontWeight: '700',
  },
});
