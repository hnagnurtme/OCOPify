import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from '@/shared/ui/tokens';

import { VENDOR_ASSETS } from './vendor-assets';

type IconName = ComponentProps<typeof Ionicons>['name'];

export function VendorScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.headerSurface}>
          <View style={styles.appBar}>
            <Image source={VENDOR_ASSETS.logo} style={styles.logo} accessibilityLabel="OCOPify" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Thông báo của Hợp tác xã"
              onPress={() => {
                Alert.alert(
                  'Thông báo',
                  'Thông báo của Hợp tác xã chưa khả dụng trong phiên bản này.',
                );
              }}
              style={styles.notificationButton}
            >
              <Image source={VENDOR_ASSETS.bell} style={styles.smallIcon} />
            </Pressable>
          </View>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <View style={styles.vendorMeta}>
              <View style={styles.vendorIdentity}>
                <Text style={styles.vendorName}>{subtitle}</Text>
                <Text style={styles.vendorRating}>☆ OCOP 5 Sao</Text>
              </View>
              <View style={styles.activeBadge}>
                <Text style={styles.activeBadgeText}>Đang hoạt động</Text>
              </View>
            </View>
          </View>
        </View>
        <View style={styles.content}>{children}</View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function VendorEmptyState({
  icon,
  title,
  description,
}: {
  icon: IconName;
  title: string;
  description: string;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.icon}>
        <Ionicons name={icon} size={28} color={COLORS.primary} />
      </View>
      <Text style={styles.heading}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.surface },
  page: { flexGrow: 1, backgroundColor: COLORS.background },
  headerSurface: {
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderColor: COLORS.border,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.md,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  logo: { width: 128, height: 47, resizeMode: 'contain' },
  notificationButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallIcon: { width: 20, height: 20 },
  content: {
    padding: SPACING.xl,
    gap: SPACING.xl,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingBottom: SPACING.xxxl,
  },
  header: {
    gap: SPACING.base,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  eyebrow: { color: COLORS.primary, fontSize: FONT_SIZE.sm, fontWeight: '600' },
  title: { color: COLORS.text, fontSize: SPACING.xxxl, lineHeight: 36, fontWeight: '600' },
  vendorMeta: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg },
  vendorIdentity: { flex: 1, gap: SPACING.xs },
  vendorName: { color: COLORS.textMuted, fontSize: FONT_SIZE.sm },
  vendorRating: { color: COLORS.flashSaleOrange, fontSize: FONT_SIZE.xs },
  activeBadge: {
    backgroundColor: '#E6F0E8',
    borderRadius: RADIUS.full,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xs,
  },
  activeBadgeText: { color: COLORS.primary, fontSize: FONT_SIZE.xs, fontWeight: '600' },
  heading: { color: COLORS.text, fontSize: FONT_SIZE.xl, fontWeight: '600' },
  body: { color: COLORS.textMuted, fontSize: FONT_SIZE.lg, lineHeight: 22 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  banner: {
    backgroundColor: COLORS.goldBg,
    borderRadius: RADIUS.md,
    padding: SPACING.xl,
    gap: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.goldBorder,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACING.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.base },
  metric: {
    flexGrow: 1,
    flexBasis: '44%',
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    gap: SPACING.md,
  },
  value: { color: COLORS.text, fontSize: FONT_SIZE.xxxl, fontWeight: '700' },
  empty: { alignItems: 'center', paddingVertical: SPACING.xxxl, gap: SPACING.lg },
  emptyDescription: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZE.lg,
    lineHeight: 22,
    textAlign: 'center',
  },
  icon: { backgroundColor: COLORS.primaryLight, padding: SPACING.xl, borderRadius: RADIUS.full },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.md },
  filter: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  selectedFilter: { backgroundColor: COLORS.primaryLight, borderColor: COLORS.primary },
  filterText: { color: COLORS.textBody, fontSize: FONT_SIZE.md },
  selectedFilterText: { color: COLORS.primary, fontWeight: '600' },
  greeting: { color: COLORS.text, fontSize: FONT_SIZE.xxl, fontWeight: '600', lineHeight: 30 },
  caption: { color: COLORS.textMuted, fontSize: FONT_SIZE.md, lineHeight: 18 },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg },
  detailLabel: { flex: 1, color: COLORS.textMuted, fontSize: FONT_SIZE.md, lineHeight: 18 },
  detailValue: { color: COLORS.primary, fontSize: FONT_SIZE.base, fontWeight: '600' },
  warningContent: { flex: 1, gap: SPACING.xs },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.base,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    minHeight: 46,
  },
  searchIcon: { width: 18, height: 18 },
  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    color: COLORS.text,
    fontSize: FONT_SIZE.base,
  },
  sectionLink: { minHeight: 44, justifyContent: 'center' },
  linkText: { color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: '600' },
  errorCard: {
    backgroundColor: '#FEF2F2',
    borderRadius: RADIUS.md,
    padding: SPACING.xl,
    gap: SPACING.md,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  productHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACING.lg },
  productThumb: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productThumbText: { color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  productInfo: { flex: 1, gap: SPACING.xs },
  productName: { color: COLORS.text, fontSize: FONT_SIZE.lg, fontWeight: '600', lineHeight: 20 },
  statusText: { color: COLORS.primary, fontSize: FONT_SIZE.xs, fontWeight: '600' },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.md,
  },
  orderCode: { color: COLORS.primary, fontSize: FONT_SIZE.lg, fontWeight: '700' },
  orderStatus: { fontSize: FONT_SIZE.sm, fontWeight: '600' },
  slaText: { color: COLORS.flashSaleOrange, fontSize: FONT_SIZE.sm },
  barcodeText: {
    color: COLORS.text,
    fontSize: FONT_SIZE.xl,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 1,
  },
  stockControls: { gap: SPACING.md },
  stockButtons: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  stockButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stockButtonText: {
    color: COLORS.primary,
    fontSize: FONT_SIZE.xxl,
    lineHeight: 28,
    fontWeight: '600',
  },
});
