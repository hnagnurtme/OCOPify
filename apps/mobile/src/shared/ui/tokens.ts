export const COLORS = {
  primary: '#168a5b',
  primaryDark: '#0f6b45',
  background: '#ffffff',
  surface: '#f7f7f5',
  foreground: '#1a1a1a',
  mutedForeground: '#6b6b6b',
  border: '#e0e0e0',
  destructive: '#d3382c',
  success: '#168a5b',
  warning: '#c9871b',
  info: '#2b6db2',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 999,
} as const;

export const FONT_SIZE = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const FONT_WEIGHT = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;
