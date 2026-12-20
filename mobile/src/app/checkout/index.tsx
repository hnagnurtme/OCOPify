import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useCartStore, selectCartTotal } from '@/entities/cart/store';
import { useSessionStore } from '@/entities/session/store';
import { COLORS, RADIUS, SPACING } from '@/shared/ui/tokens';

const formatVnd = (value: number): string => `${value.toLocaleString('vi-VN')}đ`;
const PAYMENT_OPTIONS = [
  { id: 'vietqr', title: 'Chuyển khoản VietQR', subtitle: 'Nhanh chóng và khuyên dùng' },
  { id: 'momo', title: 'Ví điện tử MoMo', subtitle: 'Thanh toán qua ứng dụng MoMo' },
  { id: 'zalopay', title: 'Ví điện tử ZaloPay', subtitle: 'Thanh toán bằng ZaloPay QR hoặc ví' },
  {
    id: 'cod',
    title: 'Thanh toán khi nhận hàng',
    subtitle: 'Thanh toán tiền mặt cho người giao hàng',
  },
] as const;

export default function CheckoutScreen() {
  const items = useCartStore((state) => state.items);
  const shippingFee = useCartStore((state) => state.shippingFee);
  const discount = useCartStore((state) => state.discount);
  const totalPayable = useCartStore((state) => state.totalPayable);
  const deliveryAddress = useCartStore((state) => state.deliveryAddress);
  const hydrate = useCartStore((state) => state.hydrate);
  const accessToken = useSessionStore((state) => state.accessToken);
  useEffect(() => {
    void hydrate(accessToken ?? undefined);
  }, [accessToken, hydrate]);
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAYMENT_OPTIONS)[number]['id']>('vietqr');
  const subtotal = selectCartTotal(items);
  const total = totalPayable || Math.max(0, subtotal + shippingFee - discount);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="Quay lại" onPress={() => router.back()}>
          <Ionicons color={COLORS.textPrimary} name="chevron-back" size={26} />
        </Pressable>
        <Text style={styles.headerTitle}>Thanh toán</Text>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.cardHeadingRow}>
            <Text style={styles.cardTitle}>Địa chỉ nhận nông sản</Text>
            <Pressable onPress={() => undefined}>
              <Text style={styles.changeText}>Thay đổi</Text>
            </Pressable>
          </View>
          <Text style={styles.addressName}>
            {deliveryAddress
              ? `${deliveryAddress.recipientName} • ${deliveryAddress.recipientPhone}`
              : 'Chưa có địa chỉ nhận hàng'}
          </Text>
          <Text style={styles.addressText}>
            {deliveryAddress?.fullAddressText ?? 'Vui lòng thêm địa chỉ trước khi đặt hàng.'}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Sản phẩm đang thanh toán</Text>
          {items
            .filter((item) => item.isSelected)
            .map((item) => (
              <View key={item.id} style={styles.productRow}>
                <View style={styles.productNameBlock}>
                  <Text style={styles.productName}>{item.name}</Text>
                  <Text style={styles.productMeta}>
                    {item.variant} × {item.quantity}
                  </Text>
                </View>
                <Text style={styles.productPrice}>{formatVnd(item.price * item.quantity)}</Text>
              </View>
            ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Phương thức vận chuyển</Text>
          <View style={styles.shippingOption}>
            <Ionicons color={COLORS.primary} name="checkmark-circle" size={22} />
            <View style={styles.productNameBlock}>
              <Text style={styles.productName}>Giao hàng tiêu chuẩn</Text>
              <Text style={styles.productMeta}>Dự kiến nhận hàng trong 3–5 ngày</Text>
            </View>
            <Text style={styles.shippingPrice}>{formatVnd(shippingFee)}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Chọn phương thức thanh toán</Text>
          {PAYMENT_OPTIONS.map((option) => {
            const isSelected = option.id === paymentMethod;
            return (
              <Pressable
                key={option.id}
                onPress={() => setPaymentMethod(option.id)}
                style={[styles.paymentOption, isSelected && styles.paymentOptionSelected]}
              >
                <Ionicons
                  color={isSelected ? COLORS.primary : COLORS.textMuted}
                  name={isSelected ? 'radio-button-on' : 'radio-button-off'}
                  size={22}
                />
                <View style={styles.productNameBlock}>
                  <Text style={styles.productName}>{option.title}</Text>
                  <Text style={styles.productMeta}>{option.subtitle}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Chi tiết thanh toán</Text>
          <SummaryRow label="Tạm tính" value={formatVnd(subtotal)} />
          <SummaryRow label="Phí vận chuyển" value={formatVnd(shippingFee)} />
          <SummaryRow label="Giảm giá voucher" value={`-${formatVnd(discount)}`} accent />
          <View style={styles.totalRow}>
            <Text style={styles.totalTitle}>Tổng thanh toán</Text>
            <Text style={styles.totalValue}>{formatVnd(total)}</Text>
          </View>
        </View>
      </ScrollView>
      <View style={styles.bottomBar}>
        <View>
          <Text style={styles.bottomLabel}>Tổng thanh toán</Text>
          <Text style={styles.bottomTotal}>{formatVnd(total)}</Text>
        </View>
        <Pressable
          onPress={() => router.replace('/order/tracking/mock-order')}
          style={styles.placeButton}
        >
          <Text style={styles.placeButtonText}>Đặt hàng</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function SummaryRow({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, accent && styles.accentText]}>{label}</Text>
      <Text style={[styles.summaryValue, accent && styles.accentText]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { backgroundColor: COLORS.background, flex: 1 },
  header: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
  },
  headerTitle: { color: COLORS.textPrimary, fontSize: 22, fontWeight: '700' },
  content: { gap: SPACING.lg, padding: SPACING.xl, paddingBottom: 130 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  cardHeadingRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  cardTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  changeText: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  addressName: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '700' },
  addressText: { color: COLORS.textMuted, fontSize: 14, lineHeight: 21 },
  productRow: {
    alignItems: 'center',
    borderBottomColor: COLORS.divider,
    borderBottomWidth: 1,
    flexDirection: 'row',
    gap: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  productNameBlock: { flex: 1, gap: SPACING.xs },
  productName: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  productMeta: { color: COLORS.textMuted, fontSize: 12, lineHeight: 17 },
  productPrice: { color: COLORS.primary, fontSize: 14, fontWeight: '700' },
  shippingOption: {
    alignItems: 'center',
    backgroundColor: COLORS.mintContainer,
    borderColor: COLORS.primary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.md,
  },
  shippingPrice: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  paymentOption: {
    alignItems: 'center',
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: SPACING.md,
    padding: SPACING.md,
  },
  paymentOptionSelected: {
    backgroundColor: COLORS.mintContainer,
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
  },
  summaryLabel: { color: COLORS.textMuted, fontSize: 14 },
  summaryValue: { color: COLORS.textPrimary, fontSize: 14, fontWeight: '700' },
  accentText: { color: COLORS.primary },
  totalRow: {
    borderTopColor: COLORS.divider,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.sm,
    paddingTop: SPACING.md,
  },
  totalTitle: { color: COLORS.textPrimary, fontSize: 17, fontWeight: '800' },
  totalValue: { color: COLORS.primary, fontSize: 20, fontWeight: '800' },
  bottomBar: {
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderTopColor: COLORS.divider,
    borderTopWidth: 1,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 0,
    padding: SPACING.lg,
    position: 'absolute',
    right: 0,
  },
  bottomLabel: { color: COLORS.textMuted, fontSize: 11 },
  bottomTotal: { color: COLORS.primary, fontSize: 18, fontWeight: '800' },
  placeButton: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingHorizontal: 30,
    paddingVertical: SPACING.md,
  },
  placeButtonText: { color: COLORS.surface, fontSize: 15, fontWeight: '800' },
});
