import { colors } from '../../theme/colors';

export const COLORS = {
  primary: colors.primary,
  primaryDark: colors.primaryDark,
  primaryLight: colors.primaryLight,
  mintBanner: colors.mintBanner,
  mintContainer: colors.mintContainer,
  background: colors.background,
  surface: colors.surface,
  border: colors.border,
  divider: colors.divider,
  text: colors.text,
  textPrimary: colors.textPrimary,
  textBody: colors.textBody,
  textMuted: colors.textMuted,
  textLight: colors.textLight,
  placeholder: '#9CA3AF',
  error: colors.error,
  flashSaleBg: colors.flashSaleBg,
  flashSaleOrange: colors.flashSaleOrange,
  flashSaleTrack: colors.flashSaleTrack,
  flashSaleDark: colors.flashSaleDark,
  goldBg: colors.goldBg,
  goldStar: colors.goldStar,
  goldBorder: colors.goldBorder,
  badgeOcop4Bg: colors.badgeOcop4Bg,
} as const;

export const SPACING = {
  xs: 4,
  sm: 6,
  md: 8,
  base: 10,
  lg: 12,
  xl: 16,
  xxl: 18,
  xxxl: 24,
} as const;

export const RADIUS = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 10,
  xl: 12,
  xxl: 16,
  full: 9999,
} as const;

export const FONT_SIZE = {
  xs: 10,
  sm: 11,
  md: 12,
  base: 13,
  lg: 14,
  xl: 16,
  xxl: 22,
  xxxl: 26,
} as const;
