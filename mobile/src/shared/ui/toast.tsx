import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { COLORS, RADIUS, SPACING } from '@/shared/ui/tokens';

type Tone = 'error' | 'success' | 'info';
const useToast = create<{ message: string; tone: Tone; revision: number }>(() => ({
  message: '',
  tone: 'info',
  revision: 0,
}));
export function showToast(message: string, tone: Tone = 'error') {
  useToast.setState((state) => ({ message, tone, revision: state.revision + 1 }));
}
export function ToastHost() {
  const { message, tone, revision } = useToast();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => useToast.setState({ message: '' }), 5000);
    return () => clearTimeout(timer);
  }, [message, revision]);
  if (!message) return null;
  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + SPACING.sm }]}>
      <Pressable
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        accessibilityLabel={`${message}. Nhấn để đóng.`}
        onPress={() => useToast.setState({ message: '' })}
        style={[styles.toast, { borderColor: tone === 'error' ? COLORS.error : COLORS.primary }]}
      >
        <Text style={styles.message}>{message}</Text>
        <Text style={styles.dismiss}>×</Text>
      </Pressable>
    </View>
  );
}
const styles = StyleSheet.create({
  host: { position: 'absolute', left: SPACING.lg, right: SPACING.lg, zIndex: 1000 },
  toast: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    flexDirection: 'row',
    gap: SPACING.md,
    elevation: 5,
    boxShadow: '0 3px 12px rgba(0,0,0,0.12)',
  },
  message: { color: COLORS.textPrimary, fontSize: 14, lineHeight: 21, flex: 1 },
  dismiss: { color: COLORS.textMuted, fontSize: 22 },
});
