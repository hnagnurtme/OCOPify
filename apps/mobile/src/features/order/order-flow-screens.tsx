import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useCartStore } from '@/entities/cart';
import type { DeliveryAddressItem } from '@/entities/cart';
import { HomeHeader } from '@/features/home';
import {
  ProductReviewModal,
  promptConfirmSubOrderDelivery,
  RefundRequestBottomSheetModal,
  type RefundTargetInfo,
  type ReviewableProductItem,
} from '@/features/profile';
import { ProfileHeader } from '@/features/profile';
import { apiRequest, isRecord } from '@/services/api-client';
import {
  cancelOrderByCode,
  fetchOrder,
  orderPackages,
  orderStatusLabel,
  placeOrder,
} from '@/services/orders';
import type { OrderDetail, PlaceOrderInput } from '@/services/orders';
import { ApiFeedback } from '@/shared/ui/api-feedback';
import { COLORS } from '@/shared/ui/tokens';

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value : fallback;
}

function formatMoney(amountMinor: number): string {
  return `${amountMinor.toLocaleString('vi-VN')}đ`;
}

let checkoutKeySequence = 0;

function createCheckoutIdempotencyKey(): string {
  checkoutKeySequence += 1;
  return `checkout-${String(Date.now())}-${String(checkoutKeySequence)}-${Math.random().toString(36).slice(2, 10)}`;
}

function unwrapOrderObject(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) return null;
  if (isRecord(payload['data'])) return payload['data'];
  if (typeof payload['orderCode'] === 'string' || typeof payload['id'] === 'string') {
    return payload;
  }
  return null;
}

interface VietQrSession {
  orderCode: string;
  amountMinor: number;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  transferContent: string;
  qrImageUrl: string;
  checkoutUrl: string;
  expiresAt: string;
}

function extractVietQrSession(orderData: Record<string, unknown>): VietQrSession | null {
  const orderCode = readString(orderData['orderCode']);
  if (!orderCode) return null;

  const activePayment = isRecord(orderData['activePayment']) ? orderData['activePayment'] : null;
  const nextAction =
    activePayment && isRecord(activePayment['nextAction']) ? activePayment['nextAction'] : null;
  if (readString(nextAction?.['type']) !== 'QR_CODE') return null;

  const amountMinor = nextAction?.['amountMinor'];
  const bankName = readString(nextAction?.['bankName']);
  const accountNumber = readString(nextAction?.['accountNumber']);
  const accountHolderName = readString(nextAction?.['accountHolderName']);
  const transferContent = readString(nextAction?.['transferContent']);
  const qrImageUrl = readString(nextAction?.['qrImageUrl']);
  const checkoutUrl = readString(nextAction?.['checkoutUrl']);
  const expiresAt = readString(nextAction?.['expiresAt']);

  if (
    typeof amountMinor !== 'number' ||
    !Number.isSafeInteger(amountMinor) ||
    amountMinor <= 0 ||
    !bankName ||
    !accountNumber ||
    !accountHolderName ||
    !transferContent ||
    !qrImageUrl.startsWith('https://') ||
    !expiresAt
  ) {
    return null;
  }

  return {
    orderCode,
    amountMinor,
    bankName,
    accountNumber,
    accountHolderName,
    transferContent,
    qrImageUrl,
    checkoutUrl,
    expiresAt,
  };
}

function isOrderPaid(orderData: Record<string, unknown> | null): boolean {
  if (!orderData) return false;
  const status = readString(orderData['status']);
  if (
    status === 'PAID' ||
    status === 'PROCESSING' ||
    status === 'PARTIALLY_COMPLETED' ||
    status === 'COMPLETED'
  ) {
    return true;
  }
  const activePayment = isRecord(orderData['activePayment']) ? orderData['activePayment'] : null;
  const paymentStatus = activePayment ? readString(activePayment['status']) : '';
  return paymentStatus === 'SUCCEEDED' || Boolean(orderData['paidAt']);
}

function ScreenShell({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <HomeHeader
        onNotificationsPress={() => {
          router.push('/profile/notifications');
        }}
        onSearchPress={() => {
          router.push('/search');
        }}
      />
      <ProfileHeader title={title} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {children}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

interface AppliedVoucherSummary {
  id: string;
  code: string;
  title: string;
  discountAmountMinor: number;
}

function VendorVoucherFooter({
  vendorId,
  shippingFeeMinor,
  appliedVoucher,
  voucherInputValue,
  onChangeVoucherInput,
  onApplyVoucher,
  isMutating,
}: {
  vendorId: string;
  shippingFeeMinor: number;
  appliedVoucher: AppliedVoucherSummary | null;
  voucherInputValue: string;
  onChangeVoucherInput: (value: string) => void;
  onApplyVoucher: (code: string, vendorId: string) => void;
  isMutating: boolean;
}) {
  return (
    <View style={styles.vendorFooterGroup}>
      <View style={styles.rowBetween}>
        <Text numberOfLines={1} ellipsizeMode="tail" style={styles.shippingEstimateText}>
          Phí vận chuyển ước tính: {formatMoney(shippingFeeMinor)}
        </Text>
        {appliedVoucher ? (
          <View style={styles.appliedVoucherPill}>
            <Ionicons name="pricetag" size={12} color={COLORS.primary} />
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.appliedVoucherPillText}>
              {appliedVoucher.code} (-{formatMoney(appliedVoucher.discountAmountMinor)})
            </Text>
            <Pressable
              accessibilityLabel={`Gỡ mã ${appliedVoucher.code}`}
              accessibilityRole="button"
              disabled={isMutating}
              hitSlop={6}
              onPress={() => {
                onChangeVoucherInput('');
                onApplyVoucher('', vendorId);
              }}
            >
              <Ionicons name="close-circle" size={15} color="#64748B" />
            </Pressable>
          </View>
        ) : null}
      </View>

      <View style={styles.voucherInputRow}>
        <TextInput
          editable={!isMutating}
          placeholder="Nhập mã giảm giá của HTX"
          placeholderTextColor="#94A3B8"
          value={voucherInputValue}
          onChangeText={onChangeVoucherInput}
          style={styles.voucherTextInput}
        />
        <Pressable
          accessibilityRole="button"
          disabled={isMutating}
          onPress={() => {
            onApplyVoucher(voucherInputValue, vendorId);
          }}
          style={[styles.voucherApplyBtn, isMutating && styles.disabledBtn]}
        >
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.voucherApplyBtnText}>
            Áp dụng
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function PlatformVoucherRow({
  appliedPlatformVoucher,
  platformVoucherInput,
  onChangePlatformVoucher,
  onApplyPlatformVoucher,
  isMutating,
}: {
  appliedPlatformVoucher: AppliedVoucherSummary | null;
  platformVoucherInput: string;
  onChangePlatformVoucher: (value: string) => void;
  onApplyPlatformVoucher: (code: string) => void;
  isMutating: boolean;
}) {
  return (
    <View style={styles.platformVoucherBlock}>
      <View style={styles.summaryVoucherRow}>
        <View style={styles.voucherLabelRow}>
          <Ionicons name="ticket-outline" size={17} color={COLORS.primary} />
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.platformVoucherTitle}>
            OCOPify Voucher
          </Text>
        </View>

        <View style={styles.voucherInputRowInline}>
          <TextInput
            editable={!isMutating}
            placeholder="Mã giảm giá sàn"
            placeholderTextColor="#94A3B8"
            value={platformVoucherInput}
            onChangeText={onChangePlatformVoucher}
            style={styles.voucherTextInputInline}
          />
          <Pressable
            accessibilityRole="button"
            disabled={isMutating}
            onPress={() => {
              onApplyPlatformVoucher(platformVoucherInput);
            }}
            style={[styles.voucherApplyBtnInline, isMutating && styles.disabledBtn]}
          >
            {isMutating ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.voucherApplyBtnText}>
                Áp dụng
              </Text>
            )}
          </Pressable>
        </View>
      </View>

      {appliedPlatformVoucher ? (
        <View style={styles.appliedPlatformBanner}>
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.appliedPlatformBannerText}>
            Đã áp mã sàn {appliedPlatformVoucher.code}: Giảm -
            {formatMoney(appliedPlatformVoucher.discountAmountMinor)}
          </Text>
          <Pressable
            accessibilityLabel="Gỡ mã giảm giá sàn"
            accessibilityRole="button"
            disabled={isMutating}
            hitSlop={6}
            onPress={() => {
              onChangePlatformVoucher('');
              onApplyPlatformVoucher('');
            }}
          >
            <Text style={styles.removeVoucherLink}>Gỡ mã</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function Checkbox({ checked, onPress }: { checked: boolean; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onPress}
      style={[styles.checkbox, checked && styles.checkboxChecked]}
    >
      {checked ? <Ionicons name="checkmark" size={15} color={COLORS.surface} /> : null}
    </Pressable>
  );
}

function EmptyOrderState({
  icon,
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <View style={styles.emptyCard}>
      <View style={styles.emptyIconCircle}>
        <Ionicons name={icon} size={32} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySubtitle}>{subtitle}</Text>
      <Pressable onPress={onAction} style={styles.primaryActionButton}>
        <Text style={styles.primaryActionText}>{actionLabel}</Text>
      </Pressable>
    </View>
  );
}

// =========================================================================
// 1. MÀN HÌNH GIỎ HÀNG (Figma Screenshot 1)
// =========================================================================
export function CartScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const products = useCartStore((state) => state.items);
  const isLoading = useCartStore((state) => state.isLoading);
  const error = useCartStore((state) => state.error);
  const fetchCart = useCartStore((state) => state.fetchCart);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const toggle = useCartStore((state) => state.toggleSelect);
  const toggleAll = useCartStore((state) => state.toggleSelectAll);
  const toggleVendorSelect = useCartStore((state) => state.toggleVendorSelect);
  const removeItem = useCartStore((state) => state.removeItem);
  const removeSelectedItems = useCartStore((state) => state.removeSelectedItems);

  const addresses = useCartStore((state) => state.addresses);
  const selectedAddressId = useCartStore((state) => state.selectedAddressId);
  const fetchAddresses = useCartStore((state) => state.fetchAddresses);

  const detail = useCartStore((state) => state.detail);
  const isMutating = useCartStore((state) => state.isMutating);
  const applyVoucher = useCartStore((state) => state.applyVoucher);
  const addressError = useCartStore((state) => state.addressError);
  const [platformVoucher, setPlatformVoucher] = useState('');
  const [vendorVouchers, setVendorVouchers] = useState<Record<string, string>>({});

  const retry = useCallback(() => {
    void fetchCart().catch(() => undefined);
    void fetchAddresses().catch(() => undefined);
  }, [fetchAddresses, fetchCart]);

  useEffect(() => {
    void fetchCart().catch(() => undefined);
    void fetchAddresses().catch(() => undefined);
  }, [fetchAddresses, fetchCart]);

  const selectedAddress: DeliveryAddressItem | null =
    addresses.find((addr) => addr.id === selectedAddressId) ??
    addresses.find((addr) => addr.isDefault) ??
    addresses[0] ??
    null;

  const vendorGroups = (detail?.vendorGroups ?? []).map((group) => ({
    vendorId: group.vendor.id,
    vendorName: group.vendor.name,
    vendorSlug: group.vendor.slug,
    items: products.filter((item) => item.vendorId === group.vendor.id),
    allSelected: group.allVendorItemsSelected,
    shippingFee: group.subOrderQuote.estimatedShippingFeeMinor,
    voucher: group.subOrderQuote.appliedVendorVoucher,
  }));

  const selectedItems = products.filter((item) => item.selected);
  const selectedCount = selectedItems.length;
  const selectedTotalQty = selectedItems.reduce((sum, item) => sum + item.quantity, 0);
  const allSelected = products.length > 0 && selectedCount === products.length;

  const itemsSubtotal = detail?.summary.rawMerchandiseSubtotalMinor ?? 0;
  const shippingTotal = detail?.summary.totalShippingFeeMinor ?? 0;
  const discountTotal = detail?.summary.totalDiscountMinor ?? 0;
  const grandTotal = detail?.summary.totalPayableMinor ?? 0;
  const appliedPlatformVoucher = detail?.summary.appliedPlatformVoucher ?? null;

  return (
    <ScreenShell title="Giỏ hàng">
      <View style={styles.flex}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.page, { paddingBottom: 24 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {(isLoading && products.length === 0) || (error && products.length === 0) ? (
            <ApiFeedback loading={isLoading} {...(error ? { error } : {})} onRetry={retry} />
          ) : products.length === 0 ? (
            <EmptyOrderState
              icon="cart-outline"
              title="Giỏ hàng trống"
              subtitle="Giỏ hàng của bạn đang trống. Hãy chọn thêm các đặc sản OCOP yêu thích."
              actionLabel="Khám phá sản phẩm"
              onAction={() => {
                router.navigate('/');
              }}
            />
          ) : (
            <>
              {error ? <ApiFeedback loading={false} error={error} onRetry={retry} /> : null}
              {addressError ? (
                <ApiFeedback loading={false} error={addressError} onRetry={retry} />
              ) : null}
              {isMutating ? (
                <ActivityIndicator
                  accessibilityLabel="Đang cập nhật giỏ hàng"
                  color={COLORS.primary}
                />
              ) : null}
              {/* THẺ ĐỊA CHỈ NHẬN NÔNG SẢN */}
              <View style={styles.cardContainer}>
                <View style={styles.rowBetween}>
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.cardSectionHeader}>
                    Địa chỉ nhận nông sản
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      router.push('/profile/addresses');
                    }}
                    hitSlop={8}
                  >
                    <Text style={styles.greenLinkText}>Thay đổi</Text>
                  </Pressable>
                </View>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.recipientBoldName}>
                  {selectedAddress
                    ? `${selectedAddress.recipientName} • ${selectedAddress.recipientPhone}`
                    : 'Chưa có địa chỉ nhận hàng'}
                </Text>
                <Text numberOfLines={2} ellipsizeMode="tail" style={styles.addressMutedLine}>
                  {[selectedAddress?.fullAddressText, selectedAddress?.streetAddress].find(
                    Boolean,
                  ) ?? 'Thêm địa chỉ để tính phí vận chuyển và đặt hàng.'}
                </Text>
              </View>

              {/* THANH CHỌN TẤT CẢ VÀ XÓA MỤC ĐÃ CHỌN */}
              <View style={styles.selectionControlRow}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: allSelected }}
                  onPress={toggleAll}
                  style={styles.row}
                >
                  <Checkbox
                    checked={allSelected}
                    onPress={() => {
                      void toggleAll();
                    }}
                  />
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.selectAllLabel}>
                    Chọn tất cả sản phẩm
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => removeSelectedItems()}
                  hitSlop={8}
                >
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.removeSelectedText}>
                    Xóa mục đã chọn
                  </Text>
                </Pressable>
              </View>

              {/* THANH TIẾN TRÌNH FREESHIP UPSELL & GỢI Ý VOUCHER TỐT NHẤT (PR #42) */}
              <View style={styles.cardContainer}>
                <View style={styles.rowBetween}>
                  <View style={styles.row}>
                    <Ionicons
                      name={itemsSubtotal >= 300_000 ? 'checkmark-circle' : 'car-outline'}
                      size={18}
                      color={COLORS.primary}
                    />
                    <Text
                      numberOfLines={1}
                      ellipsizeMode="tail"
                      style={[styles.selectAllLabel, { color: COLORS.primary, fontWeight: '700' }]}
                    >
                      {itemsSubtotal >= 300_000
                        ? 'Đơn hàng đã đủ điều kiện ưu đãi vận chuyển OCOP!'
                        : `Mua thêm ${formatMoney(Math.max(0, 300_000 - itemsSubtotal))} để nhận ưu đãi Freeship`}
                    </Text>
                  </View>
                  <Text style={styles.skuText}>
                    {Math.min(100, Math.round((itemsSubtotal / 300_000) * 100))}%
                  </Text>
                </View>
                <View
                  style={{
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: '#E2E8F0',
                    overflow: 'hidden',
                    marginTop: 6,
                  }}
                >
                  <View
                    style={{
                      width: `${String(Math.min(100, Math.round((itemsSubtotal / 300_000) * 100)))}%`,
                      height: '100%',
                      backgroundColor: COLORS.primary,
                    }}
                  />
                </View>
              </View>

              {/* DANH SÁCH SẢN PHẨM PHÂN THEO NHÀ BÁN (HTX) */}
              {vendorGroups.map((group) => (
                <View key={group.vendorId} style={styles.cardContainer}>
                  {/* Header HTX */}
                  <View style={styles.rowBetween}>
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: group.allSelected }}
                      onPress={() => toggleVendorSelect(group.vendorId)}
                      style={styles.vendorIdentity}
                    >
                      <Checkbox
                        checked={group.allSelected}
                        onPress={() => {
                          void toggleVendorSelect(group.vendorId);
                        }}
                      />
                      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.vendorTitle}>
                        {group.vendorName}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        router.push({ pathname: '/vendor/[id]', params: { id: group.vendorSlug } });
                      }}
                      style={styles.vendorBrowse}
                      hitSlop={8}
                    >
                      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.greenLinkText}>
                        Xem thêm sản phẩm
                      </Text>
                    </Pressable>
                  </View>

                  {/* Danh sách items của HTX */}
                  {group.items.map((item) => {
                    return (
                      <View key={item.id} style={styles.cartItemBlock}>
                        <View style={styles.cartItemTopRow}>
                          <Checkbox
                            checked={item.selected}
                            onPress={() => {
                              void toggle(item.id);
                            }}
                          />
                          {item.thumbnailUrl ? (
                            <Image
                              source={{ uri: item.thumbnailUrl }}
                              style={styles.productSquareImg}
                            />
                          ) : (
                            <View
                              style={[styles.productSquareImg, styles.productSquareImgPlaceholder]}
                            >
                              <Ionicons name="leaf-outline" size={24} color={COLORS.primary} />
                            </View>
                          )}
                          <View style={styles.productDetailCol}>
                            <Text
                              numberOfLines={2}
                              ellipsizeMode="tail"
                              style={styles.productNameBold}
                            >
                              {item.name}
                            </Text>
                            <Text
                              numberOfLines={2}
                              ellipsizeMode="tail"
                              style={styles.productDescMuted}
                            >
                              {[item.description, item.variant].find(Boolean)}
                            </Text>
                            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.skuText}>
                              {item.sku ? `SKU: ${item.sku}` : item.variant}
                            </Text>
                          </View>
                        </View>

                        {/* Hàng giá + tăng giảm số lượng + tổng + nút xóa */}
                        <View style={styles.cartItemBottomRow}>
                          <View style={styles.priceColumn}>
                            <Text style={styles.primaryPriceText}>
                              {formatMoney(item.priceMinor)}
                            </Text>
                            {item.oldPriceMinor ? (
                              <Text style={styles.oldPriceStrikethrough}>
                                {formatMoney(item.oldPriceMinor)}
                              </Text>
                            ) : (
                              <Text style={styles.standardPriceHint}>Giá niêm yết HTX</Text>
                            )}
                          </View>

                          <View style={styles.stepperContainer}>
                            <Pressable
                              accessibilityLabel="Giảm số lượng"
                              accessibilityRole="button"
                              onPress={() => setQuantity(item.id, -1)}
                              style={styles.stepperBtn}
                            >
                              <Text style={styles.stepperBtnText}>−</Text>
                            </Pressable>
                            <Text style={styles.stepperValueText}>{item.quantity}</Text>
                            <Pressable
                              accessibilityLabel="Tăng số lượng"
                              accessibilityRole="button"
                              onPress={() => setQuantity(item.id, 1)}
                              style={styles.stepperBtn}
                            >
                              <Text style={styles.stepperBtnText}>＋</Text>
                            </Pressable>
                          </View>

                          <Text style={styles.lineSubtotalText}>
                            {formatMoney(item.priceMinor * item.quantity)}
                          </Text>

                          <Pressable
                            accessibilityLabel="Xóa sản phẩm"
                            accessibilityRole="button"
                            onPress={() => removeItem(item.id)}
                            hitSlop={8}
                          >
                            <Ionicons name="close-circle-outline" size={20} color="#94A3B8" />
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}

                  {/* Footer HTX: Phí ship + voucher gian hàng */}
                  <VendorVoucherFooter
                    vendorId={group.vendorId}
                    shippingFeeMinor={group.shippingFee}
                    appliedVoucher={group.voucher}
                    voucherInputValue={vendorVouchers[group.vendorId] ?? group.voucher?.code ?? ''}
                    onChangeVoucherInput={(val) => {
                      setVendorVouchers((prev) => ({ ...prev, [group.vendorId]: val }));
                    }}
                    onApplyVoucher={(code, vid) => void applyVoucher(code, vid)}
                    isMutating={isMutating}
                  />
                </View>
              ))}
            </>
          )}
        </ScrollView>

        {/* STICKY / FLOATING FOOTER GIỎ HÀNG (Kiểu Shopee) */}
        {products.length > 0 ? (
          <View style={[styles.stickyCartFooter, { paddingBottom: Math.max(12, insets.bottom) }]}>
            {/* Dòng 1: Chọn/nhập Voucher toàn sàn */}
            <PlatformVoucherRow
              appliedPlatformVoucher={appliedPlatformVoucher}
              platformVoucherInput={
                [platformVoucher, appliedPlatformVoucher?.code].find(Boolean) ?? ''
              }
              onChangePlatformVoucher={setPlatformVoucher}
              onApplyPlatformVoucher={(code) => void applyVoucher(code)}
              isMutating={isMutating}
            />

            {/* Dòng 2: Tóm tắt nhanh Tiền hàng • Phí vận chuyển • Ưu đãi */}
            <View style={styles.stickyMetricsRow}>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyMetricItem}>
                Hàng ({selectedTotalQty}):{' '}
                <Text style={styles.stickyMetricBold}>{formatMoney(itemsSubtotal)}</Text>
              </Text>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyMetricItem}>
                Ship: <Text style={styles.stickyMetricBold}>{formatMoney(shippingTotal)}</Text>
              </Text>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyDiscountMetric}>
                Ưu đãi: -{formatMoney(discountTotal)}
              </Text>
            </View>

            {/* Dòng 3: Chọn tất cả nhanh + Tổng thanh toán + Nút Đặt hàng */}
            <View style={styles.stickyBottomBar}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: allSelected }}
                onPress={toggleAll}
                style={styles.stickySelectAllWrap}
              >
                <Checkbox
                  checked={allSelected}
                  onPress={() => {
                    void toggleAll();
                  }}
                />
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickySelectAllText}>
                  Tất cả
                </Text>
              </Pressable>

              <View style={styles.stickyTotalBox}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyTotalLabel}>
                  Tổng thanh toán
                </Text>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyTotalValue}>
                  {formatMoney(grandTotal)}
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                disabled={isMutating || isLoading || selectedCount === 0}
                onPress={() => {
                  router.push('/checkout');
                }}
                style={[
                  styles.stickyCheckoutBtn,
                  (isMutating || isLoading || selectedCount === 0) && styles.disabledBtn,
                ]}
              >
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyCheckoutBtnText}>
                  Đặt hàng ({selectedCount})
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </ScreenShell>
  );
}

// =========================================================================
// 2. MÀN HÌNH THANH TOÁN (Figma Screenshot 2)
// =========================================================================
const paymentMethodOptions: {
  id: NonNullable<PlaceOrderInput['paymentMethod']> | 'COD';
  title: string;
  subtitle: string;
}[] = [
  {
    id: 'VIETQR',
    title: 'Chuyển khoản VietQR',
    subtitle: 'Nhanh chóng và khuyên dùng (Bảo vệ Escrow 72h)',
  },
  {
    id: 'COD',
    title: 'Thanh toán khi nhận hàng (COD)',
    subtitle: 'Kiểm tra nông sản khi nhận và thanh toán tiền mặt cho bưu tá',
  },
  {
    id: 'MOMO',
    title: 'Ví điện tử MoMo',
    subtitle: 'Thanh toán qua ứng dụng MoMo',
  },
  {
    id: 'ZALOPAY',
    title: 'Ví điện tử ZaloPay',
    subtitle: 'Thanh toán bằng ZaloPay QR hoặc ví',
  },
  {
    id: 'VNPAY',
    title: 'Cổng thanh toán VNPay',
    subtitle: 'Hỗ trợ ứng dụng ngân hàng & Thẻ quét QR',
  },
];

export function CheckoutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [selectedMethodId, setSelectedMethodId] =
    useState<NonNullable<PlaceOrderInput['paymentMethod']>>('VIETQR');
  const checkoutAttempt = useRef<{ signature: string; key: string } | null>(null);
  const isSubmitting = useRef(false);
  const detail = useCartStore((state) => state.detail);
  const isMutating = useCartStore((state) => state.isMutating);
  const applyVoucher = useCartStore((state) => state.applyVoucher);
  const addressError = useCartStore((state) => state.addressError);
  const isLoadingAddresses = useCartStore((state) => state.isLoadingAddresses);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [qrSession, setQrSession] = useState<VietQrSession | null>(null);
  const [isCheckingPayment, setIsCheckingPayment] = useState(false);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [platformVoucher, setPlatformVoucher] = useState('');
  const [vendorVouchers, setVendorVouchers] = useState<Record<string, string>>({});

  const allProducts = useCartStore((state) => state.items);
  const isLoading = useCartStore((state) => state.isLoading);
  const error = useCartStore((state) => state.error);
  const fetchCart = useCartStore((state) => state.fetchCart);

  const addresses = useCartStore((state) => state.addresses);
  const selectedAddressId = useCartStore((state) => state.selectedAddressId);
  const fetchAddresses = useCartStore((state) => state.fetchAddresses);
  const selectAddress = useCartStore((state) => state.selectAddress);

  useEffect(() => {
    if (allProducts.length === 0 || !detail) {
      void fetchCart().catch(() => undefined);
    }
    void fetchAddresses().catch(() => undefined);
  }, [allProducts.length, detail, fetchAddresses, fetchCart]);

  useFocusEffect(
    useCallback(() => {
      void fetchAddresses().catch(() => undefined);
    }, [fetchAddresses]),
  );

  const selectedAddress: DeliveryAddressItem | null =
    addresses.find((addr) => addr.id === selectedAddressId) ??
    addresses.find((addr) => addr.isDefault) ??
    addresses[0] ??
    null;

  const selectedProducts = allProducts.filter((item) => item.selected);
  const products = selectedProducts;

  const checkoutVendorGroups = (detail?.vendorGroups ?? [])
    .filter((group) => group.items.some((item) => item.isSelected))
    .map((group) => {
      const selectedGroupItems = group.items.filter((item) => item.isSelected);
      return {
        vendorId: group.vendor.id,
        vendorName: group.vendor.name,
        items: selectedGroupItems,
        count: selectedGroupItems.reduce((sum, item) => sum + item.quantity, 0),
        shippingFee: group.subOrderQuote.estimatedShippingFeeMinor,
        voucher: group.subOrderQuote.appliedVendorVoucher,
      };
    });

  const itemsSubtotal = detail?.summary.rawMerchandiseSubtotalMinor ?? 0;
  const packageCount = checkoutVendorGroups.length;
  const shippingFee = detail?.summary.totalShippingFeeMinor ?? 0;
  const voucherDiscount = detail?.summary.totalDiscountMinor ?? 0;
  const grandTotal = detail?.summary.totalPayableMinor ?? 0;
  const appliedPlatformVoucher = detail?.summary.appliedPlatformVoucher ?? null;

  const checkOrderPaymentStatus = useCallback(
    async (orderCode: string, showPendingFeedback = false): Promise<boolean> => {
      if (!orderCode) return false;
      if (showPendingFeedback) setIsCheckingPayment(true);
      try {
        await apiRequest(`/api/v1/orders/${encodeURIComponent(orderCode)}/verify-payment`, {
          method: 'POST',
        }).catch(() => undefined);

        const payload = await apiRequest(`/api/v1/orders/${encodeURIComponent(orderCode)}`);
        const orderData = unwrapOrderObject(payload);
        if (isOrderPaid(orderData)) {
          setQrSession(null);
          await fetchCart().catch(() => undefined);
          useCartStore
            .getState()
            .showToast('Thanh toán thành công! Đơn hàng đã được xác nhận.', 'success');
          router.replace({
            pathname: '/order/tracking/[id]',
            params: { id: orderCode, success: '1' },
          });
          return true;
        }
        if (showPendingFeedback) {
          useCartStore
            .getState()
            .showToast(
              'Hệ thống đang chờ ngân hàng xác nhận giao dịch. Vui lòng đợi trong giây lát.',
              'success',
            );
        }
        return false;
      } catch (reason: unknown) {
        if (showPendingFeedback)
          useCartStore
            .getState()
            .showToast(
              reason instanceof Error ? reason.message : 'Không thể kiểm tra thanh toán.',
              'error',
            );
        return false;
      } finally {
        if (showPendingFeedback) setIsCheckingPayment(false);
      }
    },
    [fetchCart, router],
  );

  useEffect(() => {
    if (!qrSession?.orderCode) return;
    const code = qrSession.orderCode;
    const timer = setInterval(() => {
      void checkOrderPaymentStatus(code, false);
    }, 3500);

    return () => {
      clearInterval(timer);
    };
  }, [checkOrderPaymentStatus, qrSession?.orderCode]);

  const handlePlaceOrder = async () => {
    if (isSubmitting.current || isMutating || isLoading || isLoadingAddresses) return;
    if (!selectedAddress || products.length === 0 || !detail?.summary.canCheckout) {
      useCartStore
        .getState()
        .showToast('Chọn sản phẩm còn hàng và địa chỉ giao hàng trước khi thanh toán.', 'error');
      return;
    }
    isSubmitting.current = true;
    setIsPlacingOrder(true);

    try {
      const addressIdToSend = selectedAddress.id;
      if (!(await selectAddress(addressIdToSend))) return;
      const signature = JSON.stringify({
        addressIdToSend,
        selectedMethodId,
        products: products.map(({ id, quantity }) => ({ id, quantity })),
        summary: detail.summary,
      });
      if (checkoutAttempt.current?.signature !== signature)
        checkoutAttempt.current = { signature, key: createCheckoutIdempotencyKey() };
      const idempotencyKey = checkoutAttempt.current.key;
      const data = await placeOrder({
        addressId: addressIdToSend,
        paymentMethod: selectedMethodId,
        idempotencyKey,
      });
      checkoutAttempt.current = null;
      await fetchCart().catch(() => undefined);
      const orderCode = readString(data.orderCode);

      if (selectedMethodId === 'VIETQR' && !isOrderPaid(data)) {
        const session = extractVietQrSession(data);
        if (session) {
          setQrSession(session);
          useCartStore
            .getState()
            .showToast(
              'Đã tạo đơn hàng! Vui lòng quét mã VietQR để hoàn tất thanh toán.',
              'success',
            );
          return;
        }

        useCartStore
          .getState()
          .showToast(
            'Đơn đã tạo nhưng mã VietQR chưa sẵn sàng. Vui lòng kiểm tra lại đơn hàng.',
            'error',
          );
        if (orderCode) {
          router.replace({ pathname: '/order/tracking/[id]', params: { id: orderCode } });
        } else {
          router.replace('/profile/orders');
        }
        return;
      }

      const activePayment = isRecord(data.activePayment) ? data.activePayment : null;
      const nextAction =
        activePayment && isRecord(activePayment.nextAction) ? activePayment.nextAction : null;
      const redirectUrl = nextAction?.type === 'REDIRECT' ? nextAction.redirectUrl : '';
      if (redirectUrl) {
        await Linking.openURL(redirectUrl).catch(() => {
          useCartStore
            .getState()
            .showToast(
              'Không mở được cổng thanh toán. Bạn có thể thử lại từ chi tiết đơn hàng.',
              'error',
            );
        });
      }
      useCartStore
        .getState()
        .showToast('Đã tạo đơn hàng. Theo dõi trạng thái thanh toán trong Đơn mua.', 'success');
      if (orderCode) {
        router.replace({
          pathname: '/order/tracking/[id]',
          params: { id: orderCode, success: '1' },
        });
      } else {
        router.replace('/profile/orders');
      }
    } catch (reason: unknown) {
      const message =
        reason instanceof Error
          ? reason.message
          : 'Không thể đặt hàng. Vui lòng kiểm tra lại kết nối.';
      useCartStore.getState().showToast(message, 'error');
    } finally {
      isSubmitting.current = false;
      setIsPlacingOrder(false);
    }
  };

  return (
    <ScreenShell title="Thanh toán">
      <View style={styles.flex}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.page, { flexGrow: 1, paddingBottom: 24 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          {(isLoading && products.length === 0) || (error && products.length === 0) ? (
            <ApiFeedback
              loading={isLoading}
              {...(error ? { error } : {})}
              onRetry={() => {
                void fetchCart().catch(() => undefined);
                void fetchAddresses().catch(() => undefined);
              }}
            />
          ) : products.length === 0 ? (
            <EmptyOrderState
              icon="cart-outline"
              title="Chưa chọn sản phẩm"
              subtitle="Quay lại giỏ hàng để chọn sản phẩm cần thanh toán."
              actionLabel="Về giỏ hàng"
              onAction={() => {
                router.replace('/cart');
              }}
            />
          ) : (
            <>
              {addressError ? (
                <ApiFeedback
                  loading={false}
                  error={addressError}
                  onRetry={() => void fetchAddresses().catch(() => undefined)}
                />
              ) : null}
              {/* 1. THẺ ĐỊA CHỈ NHẬN NÔNG SẢN */}
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setIsAddressModalOpen(true);
                }}
                style={styles.cardContainer}
              >
                <View style={styles.rowBetween}>
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.cardSectionHeader}>
                    Địa chỉ nhận nông sản
                  </Text>
                  <Text style={styles.greenLinkText}>Thay đổi</Text>
                </View>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.recipientBoldName}>
                  {selectedAddress
                    ? `${selectedAddress.recipientName} • ${selectedAddress.recipientPhone}`
                    : 'Chưa có địa chỉ nhận hàng'}
                </Text>
                <Text numberOfLines={2} ellipsizeMode="tail" style={styles.addressMutedLine}>
                  {[selectedAddress?.fullAddressText, selectedAddress?.streetAddress].find(
                    Boolean,
                  ) ?? 'Thêm địa chỉ để tính phí vận chuyển và đặt hàng.'}
                </Text>
              </Pressable>

              {/* 2. DANH SÁCH KIỆN HÀNG HTX & VOUCHER GIAN HÀNG (Hỗ trợ cả luồng Mua ngay) */}
              {checkoutVendorGroups.map((group) => (
                <View key={group.vendorId} style={styles.cardContainer}>
                  <View style={styles.rowBetween}>
                    <View style={styles.vendorIdentity}>
                      <Ionicons name="storefront-outline" size={18} color={COLORS.primary} />
                      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.vendorTitle}>
                        {group.vendorName}
                      </Text>
                    </View>
                    <Text style={styles.htxItemCountLine}>{group.count} sản phẩm</Text>
                  </View>

                  {group.items.map((item) => (
                    <View key={item.id} style={styles.checkoutItemRow}>
                      {item.thumbnailUrl ? (
                        <Image source={{ uri: item.thumbnailUrl }} style={styles.checkoutItemImg} />
                      ) : (
                        <View style={[styles.checkoutItemImg, styles.productSquareImgPlaceholder]}>
                          <Ionicons name="leaf-outline" size={20} color={COLORS.primary} />
                        </View>
                      )}
                      <View style={styles.productDetailCol}>
                        <Text numberOfLines={2} ellipsizeMode="tail" style={styles.productNameBold}>
                          {item.productName}
                        </Text>
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={styles.productDescMuted}
                        >
                          Phân loại: {item.variantName}
                        </Text>
                        <View style={styles.rowBetween}>
                          <Text style={styles.primaryPriceText}>
                            {formatMoney(item.unitPriceMinor)}
                          </Text>
                          <Text style={styles.htxItemCountLine}>x{item.quantity}</Text>
                        </View>
                      </View>
                    </View>
                  ))}

                  {/* Chọn / Nhập Voucher của HTX ngay tại màn Thanh toán */}
                  <VendorVoucherFooter
                    vendorId={group.vendorId}
                    shippingFeeMinor={group.shippingFee}
                    appliedVoucher={group.voucher}
                    voucherInputValue={vendorVouchers[group.vendorId] ?? group.voucher?.code ?? ''}
                    onChangeVoucherInput={(val) => {
                      setVendorVouchers((prev) => ({ ...prev, [group.vendorId]: val }));
                    }}
                    onApplyVoucher={(code, vid) => void applyVoucher(code, vid)}
                    isMutating={isMutating}
                  />
                </View>
              ))}

              {/* 3. CHỌN PHƯƠNG THỨC THANH TOÁN */}
              <View style={styles.cardContainer}>
                <Text style={styles.cardSectionHeader}>Chọn Phương Thức Thanh Toán</Text>
                <View style={styles.paymentRadioGroup}>
                  {paymentMethodOptions.map((opt) => {
                    const isSelected = selectedMethodId === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => {
                          setSelectedMethodId(opt.id);
                        }}
                        style={[
                          styles.paymentRadioBox,
                          isSelected && styles.paymentRadioBoxSelected,
                        ]}
                      >
                        <View
                          style={[styles.radioOuterCircle, isSelected && styles.radioOuterSelected]}
                        >
                          {isSelected ? <View style={styles.radioInnerDot} /> : null}
                        </View>
                        <View style={styles.paymentRadioTextCol}>
                          <Text
                            numberOfLines={1}
                            ellipsizeMode="tail"
                            style={styles.paymentRadioTitle}
                          >
                            {opt.title}
                          </Text>
                          <Text
                            numberOfLines={2}
                            ellipsizeMode="tail"
                            style={styles.paymentRadioSubtitle}
                          >
                            {opt.subtitle}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* 4. CHỌN VOUCHER TOÀN SÀN & DANH SÁCH KIỆN HÀNG HTX */}
              <View style={styles.cardContainer}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardSectionHeader}>Ưu đãi Voucher toàn sàn</Text>
                  {isMutating ? (
                    <ActivityIndicator
                      size="small"
                      color={COLORS.primary}
                      accessibilityLabel="Đang tính lại ưu đãi"
                    />
                  ) : null}
                </View>

                <PlatformVoucherRow
                  appliedPlatformVoucher={appliedPlatformVoucher}
                  platformVoucherInput={
                    [platformVoucher, appliedPlatformVoucher?.code].find(Boolean) ?? ''
                  }
                  onChangePlatformVoucher={setPlatformVoucher}
                  onApplyPlatformVoucher={(code) => void applyVoucher(code)}
                  isMutating={isMutating}
                />

                <View style={styles.summaryDivider} />

                <View style={styles.htxBreakdownList}>
                  {checkoutVendorGroups.map((vb) => (
                    <View key={vb.vendorId} style={styles.rowBetween}>
                      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.htxNameLine}>
                        {vb.vendorName}
                      </Text>
                      <Text style={styles.htxItemCountLine}>{vb.count} sản phẩm</Text>
                    </View>
                  ))}
                </View>
              </View>
            </>
          )}
        </ScrollView>

        {/* STICKY / FLOATING FOOTER THANH TOÁN (Neo dưới đáy ngoài ScrollView) */}
        {products.length > 0 ? (
          <View
            style={[styles.stickyCheckoutFooter, { paddingBottom: Math.max(12, insets.bottom) }]}
          >
            {/* Khối Chi tiết thanh toán: Tổng tiền hàng, Phí vận chuyển, Giảm giá */}
            <View style={styles.checkoutSummaryCompactBox}>
              <View style={styles.summaryLineRow}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.summaryLineLabel}>
                  Tiền hàng ({products.length} món / {packageCount} HTX)
                </Text>
                <Text style={styles.summaryLineValueBold}>{formatMoney(itemsSubtotal)}</Text>
              </View>

              <View style={styles.summaryLineRow}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.summaryLineLabel}>
                  Phí vận chuyển ({packageCount} kiện)
                </Text>
                <Text style={styles.summaryLineValueBold}>{formatMoney(shippingFee)}</Text>
              </View>

              <View style={styles.summaryLineRow}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.summaryLineLabel}>
                  Giảm giá voucher
                </Text>
                <Text style={styles.summaryDiscountGreen}>-{formatMoney(voucherDiscount)}</Text>
              </View>
            </View>

            {/* Hàng Tổng thanh toán & Nút Đặt hàng */}
            <View style={styles.stickyBottomBar}>
              <View style={styles.stickyCheckoutTotalCol}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyTotalLabel}>
                  Tổng thanh toán
                </Text>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyTotalValue}>
                  {formatMoney(grandTotal)}
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                disabled={
                  isPlacingOrder ||
                  isMutating ||
                  isLoadingAddresses ||
                  !selectedAddress ||
                  !detail?.summary.canCheckout
                }
                onPress={() => void handlePlaceOrder()}
                style={[
                  styles.stickyPlaceOrderBtn,
                  (isPlacingOrder ||
                    isMutating ||
                    isLoadingAddresses ||
                    !selectedAddress ||
                    !detail?.summary.canCheckout) &&
                    styles.disabledBtn,
                ]}
              >
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.stickyCheckoutBtnText}>
                  {isPlacingOrder ? 'Đang xử lý...' : isMutating ? 'Đang tính...' : 'Đặt hàng'}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>

      {/* MODAL CHỌN ĐỊA CHỈ */}
      <Modal
        visible={isAddressModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setIsAddressModalOpen(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.addressModalCard, { paddingBottom: Math.max(18, insets.bottom) }]}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardSectionHeader}>Chọn địa chỉ nhận hàng</Text>
              <Pressable
                onPress={() => {
                  setIsAddressModalOpen(false);
                }}
                hitSlop={8}
              >
                <Ionicons name="close" size={24} color="#64748B" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              {addresses.map((addr) => {
                const isCurrent = addr.id === selectedAddress?.id;
                return (
                  <Pressable
                    key={addr.id}
                    onPress={() => {
                      void selectAddress(addr.id).then((saved) => {
                        if (saved) setIsAddressModalOpen(false);
                      });
                    }}
                    style={[styles.addressPickItem, isCurrent && styles.addressPickItemSelected]}
                  >
                    <View style={styles.row}>
                      <View
                        style={[styles.radioOuterCircle, isCurrent && styles.radioOuterSelected]}
                      >
                        {isCurrent ? <View style={styles.radioInnerDot} /> : null}
                      </View>
                      <View style={styles.flex}>
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={styles.recipientBoldName}
                        >
                          {addr.recipientName} • {addr.recipientPhone}
                        </Text>
                        <Text
                          numberOfLines={2}
                          ellipsizeMode="tail"
                          style={styles.addressMutedLine}
                        >
                          {addr.fullAddressText}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable
              onPress={() => {
                setIsAddressModalOpen(false);
                router.push('/profile/addresses');
              }}
              style={styles.addAddressModalBtn}
            >
              <Text style={styles.greenLinkText}>+ Thêm địa chỉ mới trong Sổ địa chỉ</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* VIETQR PAYMENT MODAL */}
      <VietQrPaymentModal
        session={qrSession}
        isChecking={isCheckingPayment}
        onVerifyNow={() => {
          if (qrSession?.orderCode) {
            void checkOrderPaymentStatus(qrSession.orderCode, true);
          }
        }}
        onCloseToTracking={() => {
          const code = qrSession?.orderCode;
          setQrSession(null);
          if (code) {
            router.replace({ pathname: '/order/tracking/[id]', params: { id: code } });
          }
        }}
      />
    </ScreenShell>
  );
}

// Sub-orders list fallback (3 HTX as in Figma)
export function OrderTrackingScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const orderId = Array.isArray(id) ? id[0] : id;

  const [orderData, setOrderData] = useState<OrderDetail | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(orderId));
  const [qrSession, setQrSession] = useState<VietQrSession | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmingSubOrderMap, setConfirmingSubOrderMap] = useState<Record<string, boolean>>({});
  const [locallyCompletedSubOrderMap, setLocallyCompletedSubOrderMap] = useState<
    Record<string, boolean>
  >({});
  const [locallyRefundedSubOrderMap, setLocallyRefundedSubOrderMap] = useState<
    Record<string, boolean>
  >({});
  const [localReviewsMap, setLocalReviewsMap] = useState<
    Record<string, { rating: number; content: string }>
  >({});
  const [refundTarget, setRefundTarget] = useState<RefundTargetInfo | null>(null);
  const [reviewModalState, setReviewModalState] = useState<{
    orderCode: string;
    products: ReviewableProductItem[];
    initialProductId?: string;
  } | null>(null);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [isLocallyCancelled, setIsLocallyCancelled] = useState(false);

  const loadOrderDetail = useCallback(async () => {
    if (!orderId) return;
    try {
      const data = await fetchOrder(orderId);
      setOrderData(data);
      setError(undefined);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : 'Không thể tải thông tin đơn hàng.');
    } finally {
      setIsLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    let isActive = true;
    void fetchOrder(orderId)
      .then((data) => {
        if (!isActive) return;
        setOrderData(data);
        setError(undefined);
      })
      .catch((reason: unknown) => {
        if (!isActive) return;
        setError(reason instanceof Error ? reason.message : 'Không thể tải thông tin đơn hàng.');
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [orderId]);

  // Polling for VietQR payment confirmation if pending
  const paid = isOrderPaid(orderData);
  const orderStatus = orderData
    ? readString(orderData.status, 'PENDING_PAYMENT')
    : 'PENDING_PAYMENT';
  const paymentMethod = orderData
    ? readString(orderData.selectedPaymentMethod, 'VIETQR')
    : 'VIETQR';
  const availableQrSession = orderData ? extractVietQrSession(orderData) : null;

  useEffect(() => {
    if (!orderId || !orderData || paid || orderStatus !== 'PENDING_PAYMENT') return;
    const timer = setInterval(() => {
      void apiRequest(`/api/v1/orders/${encodeURIComponent(orderId)}/verify-payment`, {
        method: 'POST',
      }).catch(() => undefined);
      void loadOrderDetail();
    }, 4000);
    return () => {
      clearInterval(timer);
    };
  }, [loadOrderDetail, orderData, orderId, orderStatus, paid]);

  const deliverySnapshot =
    orderData && isRecord(orderData.deliveryAddressSnapshot)
      ? orderData.deliveryAddressSnapshot
      : null;

  const subOrders = useMemo(() => (orderData ? orderPackages(orderData) : []), [orderData]);
  const grandTotal = orderData?.grandTotalMinor ?? 0;
  const currentOrderCode = orderData
    ? readString(orderData.orderCode, orderId ?? '')
    : (orderId ?? '');
  const effectiveOrderStatus = isLocallyCancelled ? 'CANCELLED' : orderStatus;
  const canCancelOrder =
    !isLocallyCancelled &&
    (effectiveOrderStatus === 'PENDING' ||
      effectiveOrderStatus === 'PENDING_PAYMENT' ||
      effectiveOrderStatus === 'PAID');

  const handleCancelOrderPress = () => {
    if (!currentOrderCode || isCancellingOrder) return;
    Alert.alert(
      'Xác nhận hủy đơn hàng',
      `Bạn có chắc chắn muốn hủy đơn hàng #${currentOrderCode} không?`,
      [
        { text: 'Không', style: 'cancel' },
        {
          text: 'OK',
          style: 'destructive',
          onPress: () => {
            setIsCancellingOrder(true);
            void cancelOrderByCode(currentOrderCode)
              .then(() => {
                setIsLocallyCancelled(true);
                useCartStore.getState().showToast('Đã hủy đơn hàng thành công.', 'success');
                void loadOrderDetail();
              })
              .catch((reason: unknown) => {
                useCartStore
                  .getState()
                  .showToast(
                    reason instanceof Error ? reason.message : 'Không thể hủy đơn hàng lúc này.',
                    'error',
                  );
              })
              .finally(() => {
                setIsCancellingOrder(false);
              });
          },
        },
      ],
    );
  };

  const handleConfirmSubOrder = (subOrderId: string, vendorName: string) => {
    if (confirmingSubOrderMap[subOrderId]) return;
    promptConfirmSubOrderDelivery({
      subOrderId,
      vendorName,
      onStart: () => {
        setConfirmingSubOrderMap((prev) => ({ ...prev, [subOrderId]: true }));
      },
      onSuccess: () => {
        setLocallyCompletedSubOrderMap((prev) => ({ ...prev, [subOrderId]: true }));
        void loadOrderDetail();
      },
      onFinally: () => {
        setConfirmingSubOrderMap((prev) => ({ ...prev, [subOrderId]: false }));
      },
    });
  };

  return (
    <ScreenShell title="Theo dõi đơn hàng">
      <ScrollView
        contentContainerStyle={[styles.page, { paddingBottom: 40 }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        {isLoading || error ? (
          <ApiFeedback loading={isLoading} error={error} onRetry={() => void loadOrderDetail()} />
        ) : !orderData ? (
          <ApiFeedback
            loading={false}
            error="Không tìm thấy thông tin đơn hàng."
            onRetry={() => void loadOrderDetail()}
          />
        ) : (
          <>
            {/* THẺ ĐỊA CHỈ NHẬN NÔNG SẢN */}
            <View style={styles.cardContainer}>
              <Text style={styles.cardSectionHeader}>Địa chỉ nhận nông sản</Text>
              <Text numberOfLines={1} ellipsizeMode="tail" style={styles.recipientBoldName}>
                {deliverySnapshot
                  ? `${readString(deliverySnapshot.recipientName)} • ${readString(deliverySnapshot.recipientPhone)}`
                  : 'Chưa có địa chỉ nhận hàng'}
              </Text>
              <Text numberOfLines={2} ellipsizeMode="tail" style={styles.addressMutedLine}>
                {deliverySnapshot
                  ? readString(deliverySnapshot.fullAddressText)
                  : 'Thêm địa chỉ để tính phí vận chuyển và đặt hàng.'}
              </Text>
            </View>

            {/* TIÊU ĐỀ: LỘ TRÌNH TÁCH ĐƠN THEO NHÀ BÁN (3 HTX) */}
            <Text style={styles.trackingSectionTitle}>
              Lộ trình tách đơn theo nhà bán ({subOrders.length} HTX)
            </Text>

            {/* DANH SÁCH TỪNG KIỆN HÀNG CỦA MỖI HTX */}
            {subOrders.map((pkg) => {
              const isCompletedLocal = Boolean(locallyCompletedSubOrderMap[pkg.id]);
              const isRefundedLocal = Boolean(locallyRefundedSubOrderMap[pkg.id]);
              const effectiveRawStatus = isLocallyCancelled
                ? 'CANCELLED'
                : isCompletedLocal
                  ? 'COMPLETED'
                  : isRefundedLocal
                    ? 'DISPUTED'
                    : pkg.rawStatus;
              const effectiveStatusLabel = orderStatusLabel(effectiveRawStatus);
              const isConfirmingPkg = Boolean(confirmingSubOrderMap[pkg.id]);

              const reviewableProducts: ReviewableProductItem[] = pkg.items.map((item) => {
                const localRev = localReviewsMap[`${currentOrderCode}:${item.productId}`];
                return {
                  productId: item.productId,
                  ...(item.variantId ? { variantId: item.variantId } : {}),
                  productName: item.productName,
                  variantName: item.variantName,
                  thumbnailUrl: item.thumbnailUrl,
                  hasReviewed: Boolean(localRev) || item.hasReviewed,
                  ...(typeof (localRev?.rating ?? item.userRating) === 'number'
                    ? { userRating: localRev?.rating ?? item.userRating }
                    : {}),
                  ...(typeof (localRev?.content ?? item.userReviewContent) === 'string'
                    ? { userReviewContent: localRev?.content ?? item.userReviewContent }
                    : {}),
                };
              });

              return (
                <View key={pkg.id} style={styles.cardContainer}>
                  {/* Header kiện hàng */}
                  <View style={styles.rowBetween}>
                    <View style={styles.vendorIdentity}>
                      <Ionicons name="car-outline" size={20} color={COLORS.primary} />
                      <Text numberOfLines={1} ellipsizeMode="tail" style={styles.vendorTitle}>
                        {pkg.vendorName}
                      </Text>
                    </View>
                    <View style={styles.pkgHeaderRightRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          router.push({
                            pathname: '/chat/[vendorId]',
                            params: {
                              vendorId: pkg.vendorId,
                              vendorName: pkg.vendorName,
                              orderCode: currentOrderCode,
                            },
                          });
                        }}
                        style={styles.pkgChatVendorBtn}
                      >
                        <Ionicons
                          name="chatbubble-ellipses-outline"
                          size={14}
                          color={COLORS.primary}
                        />
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={styles.pkgChatVendorBtnText}
                        >
                          Chat ngay
                        </Text>
                      </Pressable>
                      <View style={styles.orangeStatusBadge}>
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={styles.orangeStatusBadgeText}
                        >
                          {effectiveStatusLabel}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Box tóm tắt sản phẩm trong kiện */}
                  <View style={styles.trackingProductBox}>
                    {pkg.img ? (
                      <Image source={{ uri: pkg.img }} style={styles.trackingProductImg} />
                    ) : (
                      <View style={[styles.trackingProductImg, styles.productSquareImgPlaceholder]}>
                        <Ionicons name="cube-outline" size={20} color={COLORS.primary} />
                      </View>
                    )}
                    <View style={styles.flex}>
                      <Text
                        numberOfLines={2}
                        ellipsizeMode="tail"
                        style={styles.trackingProductName}
                      >
                        {pkg.productName}
                      </Text>
                      <Text style={styles.trackingProductSub}>{effectiveStatusLabel}</Text>
                    </View>
                  </View>

                  {/* Nút Đánh giá cho từng sản phẩm khi kiện hàng đã COMPLETED */}
                  {effectiveRawStatus === 'COMPLETED' && reviewableProducts.length > 0 ? (
                    <View style={styles.completedReviewSection}>
                      {reviewableProducts.map((prod) => (
                        <View key={prod.productId} style={styles.completedReviewItemRow}>
                          <View style={styles.flex}>
                            <Text
                              numberOfLines={1}
                              ellipsizeMode="tail"
                              style={styles.completedReviewProductName}
                            >
                              {prod.productName}
                            </Text>
                            {prod.hasReviewed && prod.userRating ? (
                              <Text
                                numberOfLines={1}
                                ellipsizeMode="tail"
                                style={styles.completedReviewSubText}
                              >
                                Đã đánh giá {prod.userRating}★
                              </Text>
                            ) : null}
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              setReviewModalState({
                                orderCode: currentOrderCode,
                                products: reviewableProducts,
                                initialProductId: prod.productId,
                              });
                            }}
                            style={styles.pkgReviewBtn}
                          >
                            <Ionicons name="star" size={14} color="#D97706" />
                            <Text
                              numberOfLines={1}
                              ellipsizeMode="tail"
                              style={styles.pkgReviewBtnText}
                            >
                              {prod.hasReviewed ? 'Sửa đánh giá' : 'Đánh giá'}
                            </Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View style={styles.timelineContainer}>
                    <Text style={styles.timelineMutedText}>
                      Đặt ngày {new Date(orderData.createdAt).toLocaleString('vi-VN')}
                    </Text>
                    {pkg.history.map((event) => (
                      <View key={event.id} style={styles.timelineRow}>
                        <View style={styles.greenSquareNode} />
                        <Text style={styles.timelineActiveText}>
                          {event.label} · {event.date}
                        </Text>
                      </View>
                    ))}
                    <Text style={styles.timelineMutedText}>
                      {isCompletedLocal
                        ? 'Đã mở khóa ký quỹ'
                        : isRefundedLocal
                          ? 'Tạm khóa ký quỹ (Đang khiếu nại)'
                          : pkg.escrowStatus}
                    </Text>
                  </View>

                  {/* Nút Đã nhận được hàng & Yêu cầu Trả hàng/Hoàn tiền khi DELIVERED */}
                  {effectiveRawStatus === 'DELIVERED' ? (
                    <View style={styles.pkgPostPurchaseActions}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={isConfirmingPkg}
                        onPress={() => {
                          setRefundTarget({
                            subOrderId: pkg.id,
                            subOrderCode: pkg.subOrderCode,
                            vendorName: pkg.vendorName,
                            totalFormatted: formatMoney(pkg.payableMinor),
                          });
                        }}
                        style={[styles.pkgRefundBtn, isConfirmingPkg && styles.disabledBtn]}
                      >
                        <Ionicons name="return-up-back-outline" size={16} color="#B45309" />
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={styles.pkgRefundBtnText}
                        >
                          Yêu cầu Trả hàng/Hoàn tiền
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        disabled={isConfirmingPkg}
                        onPress={() => {
                          handleConfirmSubOrder(pkg.id, pkg.vendorName);
                        }}
                        style={[styles.pkgConfirmBtn, isConfirmingPkg && styles.disabledBtn]}
                      >
                        {isConfirmingPkg ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Ionicons
                            name="checkmark-done-circle-outline"
                            size={16}
                            color="#FFFFFF"
                          />
                        )}
                        <Text
                          numberOfLines={1}
                          ellipsizeMode="tail"
                          style={styles.pkgConfirmBtnText}
                        >
                          {isConfirmingPkg ? 'Đang xử lý...' : 'Đã nhận được hàng'}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}

                  {/* Footer kiện hàng */}
                  <View style={styles.trackingCardFooter}>
                    <Text style={styles.carrierMutedText}>{pkg.carrier}</Text>
                    <Text style={styles.packageIndexMutedText}>{pkg.indexStr}</Text>
                  </View>
                </View>
              );
            })}

            {/* THẺ THÔNG TIN THANH TOÁN */}
            <View style={styles.cardContainer}>
              <Text style={styles.cardSectionHeader}>Thông tin thanh toán</Text>

              <View style={styles.summaryLineRow}>
                <Text style={styles.summaryLineLabel}>Phương thức:</Text>
                <Text style={styles.summaryLineValueBold}>
                  {paymentMethod === 'VIETQR'
                    ? availableQrSession
                      ? `VietQR (${availableQrSession.bankName})`
                      : 'VietQR'
                    : paymentMethod}
                </Text>
              </View>

              <View style={styles.summaryLineRow}>
                <Text style={styles.summaryLineLabel}>
                  {paid ? 'Số tiền đã trả:' : 'Giá trị đơn hàng:'}
                </Text>
                <Text style={styles.paidGreenValue}>{formatMoney(grandTotal)}</Text>
              </View>

              <Text style={styles.escrowHeaderLabel}>Trạng thái bảo vệ:</Text>
              <View style={styles.escrowShieldBox}>
                <Ionicons name="shield-checkmark" size={18} color="#1E6915" />
                <Text style={styles.escrowShieldText}>
                  {paid
                    ? 'Trạng thái ký quỹ được cập nhật theo từng kiện hàng ở trên.'
                    : 'Đơn hàng chưa được xác nhận thanh toán.'}
                </Text>
              </View>

              {/* Xác nhận hài lòng chỉ mở khóa ký quỹ, không chuyển khoản cho Vendor. */}
              <Pressable accessibilityRole="button" disabled style={styles.disabledDisburseButton}>
                <Text style={styles.disabledDisburseButtonText}>
                  Đã Nhận Và Hài Lòng (Mở Khóa Ký Quỹ)
                </Text>
              </Pressable>
              <Text style={styles.disburseHelperNote}>
                Chỉ xác nhận khi đã nhận đủ {subOrders.length} kiện hàng đạt chuẩn OCOP. Sàn chi trả
                cho HTX theo kỳ.
              </Text>

              {/* Action dự phòng nếu đơn vẫn đang PENDING_PAYMENT */}
              {effectiveOrderStatus === 'PENDING_PAYMENT' &&
              !paid &&
              paymentMethod === 'VIETQR' &&
              availableQrSession ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setQrSession(availableQrSession);
                  }}
                  style={styles.showQrSecondaryBtn}
                >
                  <Ionicons name="qr-code-outline" size={18} color={COLORS.primary} />
                  <Text style={styles.showQrSecondaryBtnText}>Hiển thị mã QR thanh toán</Text>
                </Pressable>
              ) : null}

              {/* Nút Hủy đơn hàng khi trạng thái đơn hàng là PENDING (PENDING_PAYMENT) hoặc PAID */}
              {canCancelOrder ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={isCancellingOrder}
                  onPress={handleCancelOrderPress}
                  style={[styles.cancelOrderBtn, isCancellingOrder && styles.disabledBtn]}
                >
                  {isCancellingOrder ? (
                    <ActivityIndicator size="small" color="#DC2626" />
                  ) : (
                    <Ionicons name="close-circle-outline" size={18} color="#DC2626" />
                  )}
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.cancelOrderBtnText}>
                    {isCancellingOrder ? 'Đang hủy đơn hàng...' : 'Hủy đơn hàng'}
                  </Text>
                </Pressable>
              ) : effectiveOrderStatus === 'CANCELLED' ? (
                <View style={styles.cancelledOrderBanner}>
                  <Ionicons name="ban-outline" size={16} color="#DC2626" />
                  <Text
                    numberOfLines={2}
                    ellipsizeMode="tail"
                    style={styles.cancelledOrderBannerText}
                  >
                    Đơn hàng này đã bị hủy.
                  </Text>
                </View>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>

      {/* MODAL VIETQR NẾU CẦN HIỂN THỊ */}
      <VietQrPaymentModal
        session={qrSession}
        isChecking={isVerifying}
        onVerifyNow={() => {
          if (orderId) {
            setIsVerifying(true);
            void apiRequest(`/api/v1/orders/${encodeURIComponent(orderId)}/verify-payment`, {
              method: 'POST',
            })
              .catch((reason: unknown) => {
                useCartStore
                  .getState()
                  .showToast(
                    reason instanceof Error ? reason.message : 'Không kiểm tra được thanh toán.',
                    'error',
                  );
              })
              .finally(() => {
                void loadOrderDetail();
                setIsVerifying(false);
              });
          }
        }}
        onCloseToTracking={() => {
          setQrSession(null);
        }}
      />

      {/* MODAL YÊU CẦU HOÀN HÀNG / HOÀN TIỀN */}
      <RefundRequestBottomSheetModal
        target={refundTarget}
        onClose={() => {
          setRefundTarget(null);
        }}
        onSubmitted={(subOrderId) => {
          setLocallyRefundedSubOrderMap((prev) => ({ ...prev, [subOrderId]: true }));
          void loadOrderDetail();
        }}
      />

      {/* MODAL ĐÁNH GIÁ SẢN PHẨM OCOP */}
      <ProductReviewModal
        visible={Boolean(reviewModalState)}
        orderCode={reviewModalState?.orderCode ?? ''}
        products={reviewModalState?.products ?? []}
        {...(reviewModalState?.initialProductId
          ? { initialProductId: reviewModalState.initialProductId }
          : {})}
        onClose={() => {
          setReviewModalState(null);
        }}
        onSubmitted={(productId, rating, content) => {
          const orderCode = reviewModalState?.orderCode ?? '';
          if (orderCode) {
            setLocalReviewsMap((prev) => ({
              ...prev,
              [`${orderCode}:${productId}`]: { rating, content },
            }));
          }
          void loadOrderDetail();
        }}
      />
    </ScreenShell>
  );
}

// =========================================================================
// MODAL VIETQR POPUP CHUẨN PAYOS
// =========================================================================
function VietQrPaymentModal({
  session,
  isChecking,
  onVerifyNow,
  onCloseToTracking,
}: {
  session: VietQrSession | null;
  isChecking: boolean;
  onVerifyNow: () => void;
  onCloseToTracking: () => void;
}) {
  const insets = useSafeAreaInsets();
  if (!session) return null;

  return (
    <Modal
      animationType="slide"
      transparent
      visible={Boolean(session)}
      onRequestClose={onCloseToTracking}
    >
      <View style={styles.modalBackdrop}>
        <View style={[styles.qrModalCard, { paddingBottom: Math.max(18, insets.bottom) }]}>
          <View style={styles.rowBetween}>
            <View style={styles.row}>
              <Ionicons name="qr-code-outline" size={22} color={COLORS.primary} />
              <Text style={styles.cardSectionHeader}>Thanh toán VietQR</Text>
            </View>
            <Pressable
              accessibilityLabel="Đóng mã QR"
              accessibilityRole="button"
              hitSlop={8}
              onPress={onCloseToTracking}
            >
              <Ionicons name="close" size={24} color="#64748B" />
            </Pressable>
          </View>

          <View style={styles.pollingBanner}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.pollingBannerText}>
              Đang chờ giao dịch... Hệ thống sẽ tự động xác nhận ngay khi nhận được chuyển khoản.
            </Text>
          </View>

          <ScrollView
            contentContainerStyle={styles.qrModalScroll}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.qrFrame}>
              <Image
                source={{ uri: session.qrImageUrl }}
                resizeMode="contain"
                style={styles.qrImage}
              />
              <Text style={styles.qrHintText}>
                Mở ứng dụng Ngân hàng bất kỳ và quét mã VietQR để chuyển khoản tự động
              </Text>
            </View>

            <View style={styles.bankInfoBox}>
              <View style={styles.bankDetailRow}>
                <Text style={styles.bankDetailLabel}>Mã đơn hàng</Text>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.bankDetailValue}>
                  #{session.orderCode}
                </Text>
              </View>
              <View style={styles.bankDetailRow}>
                <Text style={styles.bankDetailLabel}>Ngân hàng</Text>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.bankDetailValue}>
                  {session.bankName}
                </Text>
              </View>
              {session.accountHolderName ? (
                <View style={styles.bankDetailRow}>
                  <Text style={styles.bankDetailLabel}>Chủ tài khoản</Text>
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.bankDetailValue}>
                    {session.accountHolderName}
                  </Text>
                </View>
              ) : null}
              {session.accountNumber ? (
                <View style={styles.bankDetailRow}>
                  <Text style={styles.bankDetailLabel}>Số tài khoản</Text>
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.bankDetailHighlight}>
                    {session.accountNumber}
                  </Text>
                </View>
              ) : null}
              <View style={styles.bankDetailRow}>
                <Text style={styles.bankDetailLabel}>Số tiền cần chuyển</Text>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.bankAmountValue}>
                  {formatMoney(session.amountMinor)}
                </Text>
              </View>
              <View style={styles.bankDetailRow}>
                <Text style={styles.bankDetailLabel}>Nội dung CK</Text>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.bankDetailHighlight}>
                  {session.transferContent}
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              disabled={isChecking}
              onPress={onVerifyNow}
              style={styles.primaryFullWidthBtn}
            >
              {isChecking ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Ionicons name="checkmark-circle-outline" size={20} color="#FFFFFF" />
              )}
              <Text style={styles.primaryFullWidthBtnText}>
                {isChecking ? 'Đang kiểm tra giao dịch...' : 'Tôi đã chuyển khoản (Kiểm tra ngay)'}
              </Text>
            </Pressable>

            {session.checkoutUrl ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void Linking.openURL(session.checkoutUrl).catch(() => {
                    useCartStore
                      .getState()
                      .showToast('Không mở được cổng thanh toán. Vui lòng thử lại.', 'error');
                  });
                }}
                style={styles.openPayosLinkBtn}
              >
                <Ionicons name="open-outline" size={18} color={COLORS.primary} />
                <Text style={styles.openPayosLinkText}>Mở trang cổng thanh toán PayOS</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// =========================================================================
// STYLES CHUẨN DESIGN SYSTEM THEO 3 SCREENSHOT FIGMA
// =========================================================================
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F8FAF8' },
  flex: { flex: 1, minWidth: 0 },
  page: { padding: 14, gap: 14 },
  row: {
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  // Cards
  cardContainer: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  cardSectionHeader: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  greenLinkText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#1E6915',
  },
  recipientBoldName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  addressMutedLine: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
  },

  // Selection Control Row (Giỏ hàng)
  selectionControlRow: {
    flexWrap: 'wrap',
    gap: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  selectAllLabel: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '500',
    color: '#111827',
  },
  removeSelectedText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#64748B',
  },

  // Checkbox
  checkbox: {
    flexShrink: 0,
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxChecked: {
    borderColor: '#1E6915',
    backgroundColor: '#1E6915',
  },

  // Vendor Group (Cart)
  vendorIdentity: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    paddingRight: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  vendorBrowse: { flexShrink: 0, minHeight: 44, justifyContent: 'center' },
  vendorTitle: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  cartItemBlock: {
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  cartItemTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  productSquareImg: {
    width: 72,
    height: 72,
    borderRadius: 8,
  },
  productSquareImgPlaceholder: {
    backgroundColor: '#EAF7E8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productDetailCol: {
    minWidth: 0,
    flex: 1,
    gap: 3,
  },
  productNameBold: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    lineHeight: 19,
  },
  productDescMuted: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 16,
  },
  skuText: {
    fontSize: 11,
    color: '#94A3B8',
  },

  // Price & Stepper row
  cartItemBottomRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingLeft: 0,
  },
  priceColumn: {
    flexShrink: 1,
    maxWidth: '100%',
  },
  primaryPriceText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E6915',
  },
  oldPriceStrikethrough: {
    fontSize: 11,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  standardPriceHint: {
    fontSize: 10,
    color: '#94A3B8',
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    minHeight: 32,
    paddingVertical: 8,
  },
  stepperBtn: {
    width: 28,
    minHeight: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  stepperBtnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#64748B',
  },
  stepperValueText: {
    minWidth: 24,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  lineSubtotalText: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },

  // Vendor Footer
  vendorFooterGroup: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  shippingEstimateText: {
    fontSize: 13,
    color: '#64748B',
  },
  voucherInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  voucherTextInput: {
    minWidth: 0,
    flex: 1,
    minHeight: 38,
    borderRadius: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    fontSize: 13,
    color: '#111827',
    paddingVertical: 8,
  },
  voucherApplyBtn: {
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: 6,
    backgroundColor: '#1E6915',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  voucherApplyBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Summary Card
  summarySubSubtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: -4,
  },
  summaryLineRow: {
    flexWrap: 'wrap',
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  summaryLineLabel: {
    flexShrink: 1,
    fontSize: 14,
    color: '#64748B',
  },
  summaryLineValueBold: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  summaryDiscountGreen: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E6915',
  },
  summaryVoucherRow: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
    gap: 8,
  },
  voucherInputRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  voucherTextInputInline: {
    width: 140,
    minHeight: 34,
    borderRadius: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    fontSize: 12,
    fontWeight: '600',
    color: '#111827',
    paddingVertical: 8,
  },
  voucherApplyBtnInline: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#1E6915',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  platformVoucherBlock: {
    gap: 6,
  },
  voucherLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  platformVoucherTitle: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  appliedVoucherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#EAF7E8',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    maxWidth: '58%',
  },
  appliedVoucherPillText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '700',
    color: '#1E6915',
  },
  appliedPlatformBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#EAF7E8',
    borderWidth: 1,
    borderColor: '#CDE5CF',
  },
  appliedPlatformBannerText: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    fontSize: 12,
    fontWeight: '600',
    color: '#1E6915',
  },
  removeVoucherLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  stickyCartFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 10,
  },
  stickyMetricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  stickyMetricItem: {
    flexShrink: 1,
    fontSize: 12,
    color: '#64748B',
  },
  stickyMetricBold: {
    fontWeight: '700',
    color: '#111827',
  },
  stickyDiscountMetric: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#1E6915',
  },
  stickyBottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  stickySelectAllWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  stickySelectAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  stickyTotalBox: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    alignItems: 'flex-end',
  },
  stickyTotalLabel: {
    fontSize: 11,
    color: '#64748B',
  },
  stickyTotalValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1E6915',
  },
  stickyCheckoutBtn: {
    flexShrink: 0,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#1E6915',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyCheckoutBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  stickyCheckoutFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingTop: 10,
    gap: 8,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 10,
  },
  checkoutSummaryCompactBox: {
    gap: 4,
    paddingBottom: 2,
  },
  stickyCheckoutTotalCol: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  stickyPlaceOrderBtn: {
    flexShrink: 0,
    minHeight: 46,
    minWidth: 136,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#1E6915',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  checkoutItemImg: {
    width: 56,
    height: 56,
    borderRadius: 8,
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 4,
  },
  summaryGrandTotalLabel: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
  },
  summaryGrandTotalValue: {
    flexShrink: 1,
    fontSize: 22,
    fontWeight: '800',
    color: '#1E6915',
  },
  primaryFullWidthBtn: {
    minHeight: 48,
    borderRadius: 8,
    backgroundColor: '#1E6915',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
    paddingVertical: 8,
  },
  primaryFullWidthBtnText: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Checkout Screen Specific
  paymentRadioGroup: {
    gap: 10,
  },
  paymentRadioBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    gap: 12,
  },
  paymentRadioBoxSelected: {
    borderColor: '#1E6915',
    backgroundColor: '#F2FAF3',
  },
  radioOuterCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterSelected: {
    borderColor: '#1E6915',
  },
  radioInnerDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#1E6915',
  },
  paymentRadioTextCol: {
    flex: 1,
    gap: 2,
  },
  paymentRadioTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
  },
  paymentRadioSubtitle: {
    fontSize: 12,
    color: '#64748B',
  },
  htxBreakdownList: {
    paddingBottom: 6,
    gap: 6,
  },
  htxNameLine: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
    paddingRight: 8,
    fontSize: 14,
    color: '#111827',
    fontWeight: '500',
  },
  htxItemCountLine: {
    flexShrink: 0,
    fontSize: 14,
    color: '#64748B',
  },

  // Order Tracking Screen Specific
  trackingSectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    marginTop: 6,
  },
  orangeStatusBadge: {
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#FFF3E0',
  },
  orangeStatusBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D97706',
  },
  trackingProductBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
  },
  trackingProductImg: {
    width: 48,
    height: 48,
    borderRadius: 6,
  },
  trackingProductName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  trackingProductSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },

  // Timeline
  timelineContainer: {
    paddingVertical: 6,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  timelineLeftTrack: {
    alignItems: 'center',
    width: 16,
  },
  greenSquareNode: {
    width: 9,
    height: 9,
    backgroundColor: '#1E6915',
    borderRadius: 2,
    marginTop: 4,
  },
  greyDotNode: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#94A3B8',
    marginTop: 4,
  },
  timelineVerticalLine: {
    width: 1.5,
    height: 22,
    backgroundColor: '#E2E8F0',
  },
  timelineActiveText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#1E6915',
    lineHeight: 18,
  },
  timelineMutedText: {
    flexShrink: 1,
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
  },
  trackingCardFooter: {
    flexWrap: 'wrap',
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  carrierMutedText: {
    flexShrink: 1,
    fontSize: 13,
    color: '#64748B',
  },
  packageIndexMutedText: {
    flexShrink: 1,
    fontSize: 13,
    color: '#64748B',
  },

  // Tracking Payment Information
  paidGreenValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1E6915',
  },
  escrowHeaderLabel: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
  },
  escrowShieldBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#EAF7E8',
    borderWidth: 1,
    borderColor: '#CDE5CF',
  },
  escrowShieldText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '700',
    color: '#1E6915',
  },
  disabledDisburseButton: {
    minHeight: 46,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    paddingVertical: 8,
  },
  disabledDisburseButtonText: {
    flexShrink: 1,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '700',
    color: '#94A3B8',
  },
  disburseHelperNote: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
  },
  showQrSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#1E6915',
    backgroundColor: '#F2FAF3',
    marginTop: 6,
    paddingVertical: 8,
  },
  showQrSecondaryBtnText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1E6915',
  },

  // Empty state & modals
  emptyCard: {
    alignItems: 'center',
    gap: 12,
    padding: 28,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EAF7E8',
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  emptySubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: '#64748B',
    textAlign: 'center',
  },
  primaryActionButton: {
    minHeight: 46,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: '#1E6915',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  primaryActionText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  addressModalCard: {
    maxHeight: '75%',
    gap: 14,
    padding: 18,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: '#FFFFFF',
  },
  addressPickItem: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  addressPickItemSelected: {
    borderColor: '#1E6915',
    backgroundColor: '#F2FAF3',
  },
  addAddressModalBtn: {
    paddingVertical: 8,
    alignItems: 'center',
  },

  // VietQR Modal Inside
  qrModalCard: {
    maxHeight: '90%',
    gap: 14,
    padding: 18,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: '#FFFFFF',
  },
  qrModalScroll: {
    gap: 14,
    paddingBottom: 20,
  },
  pollingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#EAF7E8',
    borderWidth: 1,
    borderColor: '#CDE5CF',
  },
  pollingBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: '#1E6915',
    lineHeight: 17,
  },
  qrFrame: {
    alignItems: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  qrImage: {
    width: '100%',
    maxWidth: 240,
    aspectRatio: 1,
    borderRadius: 8,
  },
  qrHintText: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
  },
  bankInfoBox: {
    gap: 8,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  bankDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bankDetailLabel: {
    flexShrink: 0,
    fontSize: 13,
    color: '#64748B',
  },
  bankDetailValue: {
    flex: 1,
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
  },
  bankDetailHighlight: {
    flex: 1,
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 14,
    fontWeight: '800',
    color: '#1E6915',
  },
  bankAmountValue: {
    flex: 1,
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 16,
    fontWeight: '800',
    color: '#1E6915',
  },
  openPayosLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  openPayosLinkText: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '700',
    color: '#1E6915',
  },
  completedReviewSection: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  completedReviewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  completedReviewProductName: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
  },
  completedReviewSubText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '600',
    color: '#D97706',
    marginTop: 2,
  },
  pkgReviewBtn: {
    flexShrink: 0,
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  pkgReviewBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  pkgHeaderRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 6,
    flexShrink: 0,
  },
  pkgChatVendorBtn: {
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  pkgChatVendorBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  pkgPostPurchaseActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  pkgRefundBtn: {
    flex: 1,
    minWidth: 135,
    minHeight: 40,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pkgRefundBtnText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#B45309',
  },
  pkgConfirmBtn: {
    flex: 1,
    minWidth: 135,
    minHeight: 40,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pkgConfirmBtnText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  cancelOrderBtn: {
    marginTop: 8,
    minHeight: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cancelOrderBtnText: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
  cancelledOrderBanner: {
    marginTop: 8,
    minHeight: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cancelledOrderBannerText: {
    flex: 1,
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#B91C1C',
  },
});
