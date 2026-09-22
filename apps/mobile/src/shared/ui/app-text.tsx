import type { TextProps } from 'react-native';
import { Text } from 'react-native';

import { COLORS, FONT_SIZE, FONT_WEIGHT } from './tokens';

export interface AppTextProps extends TextProps {
  variant?: 'title' | 'heading' | 'body' | 'caption' | 'muted' | 'error';
}

export function AppText({ variant = 'body', style, ...props }: AppTextProps) {
  const fontStyles = {
    title: { fontSize: FONT_SIZE.xxl, fontWeight: FONT_WEIGHT.semibold },
    heading: { fontSize: FONT_SIZE.lg, fontWeight: FONT_WEIGHT.semibold },
    body: { fontSize: FONT_SIZE.md, fontWeight: FONT_WEIGHT.regular },
    caption: { fontSize: FONT_SIZE.xs, fontWeight: FONT_WEIGHT.regular },
    muted: {
      fontSize: FONT_SIZE.sm,
      fontWeight: FONT_WEIGHT.regular,
      color: COLORS.mutedForeground,
    },
    error: { fontSize: FONT_SIZE.sm, fontWeight: FONT_WEIGHT.medium, color: COLORS.destructive },
  } as const;

  return <Text style={[fontStyles[variant], style]} {...props} />;
}
