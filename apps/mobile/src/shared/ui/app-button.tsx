import type { ComponentProps } from 'react';
import type { PressableProps } from 'react-native';
import { Pressable, StyleSheet } from 'react-native';

import { COLORS, RADIUS, SPACING } from './tokens';

export interface AppButtonProps extends PressableProps {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost';
  isLoading?: boolean;
}

export function AppButton({
  variant = 'primary',
  isLoading = false,
  style,
  disabled,
  children,
  ...props
}: AppButtonProps) {
  const isDisabled = disabled ?? isLoading;
  const variants = {
    primary: { backgroundColor: COLORS.primary },
    secondary: { backgroundColor: COLORS.surface },
    outline: { backgroundColor: 'transparent' },
    ghost: { backgroundColor: 'transparent' },
  } as const;

  const resolvedStyle: ComponentProps<typeof Pressable>['style'] | undefined =
    typeof style === 'function'
      ? undefined
      : [styles.base, variants[variant], isDisabled && styles.disabled, style];

  return (
    <Pressable
      aria-busy={isLoading}
      aria-disabled={isDisabled}
      disabled={isDisabled}
      style={resolvedStyle}
      {...props}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  disabled: { opacity: 0.5 },
});
