import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from 'react-native';

import { useSessionStore } from '@/entities/session';
import { getVendorOrders, updateOrderStatus } from '@/services/vendor-service';
import { AppButton } from '@/shared/ui/app-button';
import { COLORS } from '@/shared/ui/tokens';
import type { VendorOrder } from '@/types/vendor';

import { VENDOR_ASSETS } from './vendor-assets';
import { formatApiError, formatVnd, nullableString } from './vendor-format';
import { styles, VendorEmptyState, VendorScreen } from './vendor-screen';

const FILTERS = [
  { key: 'all', label: 'Tất cả' },
  { key: 'pending', label: 'Chờ xác nhận' },
  { key: 'packing', label: 'Đang đóng gói' },
  { key: 'handover', label: 'Chờ lấy hàng' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'completed', label: 'Hoàn thành' },
  { key: 'cancelled', label: 'Đã hủy' },
] as const;

const API_STATUS: Record<string, string | undefined> = {
  pending: 'AWAITING_CONFIRMATION',
  packing: 'PACKING',
  handover: 'CONFIRMED',
  shipping: 'SHIPPING',
  completed: 'COMPLETED',
  cancelled: 'CANCELLED',
};

function statusLabel(status: VendorOrder['status']): string {
  const labels: Partial<Record<VendorOrder['status'], string>> = {
    AWAITING_CONFIRMATION: 'Chờ xác nhận',
    CONFIRMED: 'Đã xác nhận',
    PACKING: 'Đang đóng gói',
    SHIPPING: 'Đang giao',
    DELIVERED: 'Đã giao',
    COMPLETED: 'Hoàn thành',
    CANCELLED: 'Đã hủy',
    RETURNED: 'Đã hoàn',
    DISPUTED: 'Khiếu nại',
    PENDING_PAYMENT: 'Chờ thanh toán',
  };
  return labels[status] ?? status;
}

function statusColor(status: VendorOrder['status']): string {
  if (status === 'AWAITING_CONFIRMATION') return COLORS.flashSaleOrange;
  if (status === 'COMPLETED' || status === 'DELIVERED') return COLORS.primary;
  return '#2B6CB0';
}

export function VendorOrdersScreen() {
  const { status } = useLocalSearchParams<{ status?: string }>();
  const [query, setQuery] = useState('');
  const [orders, setOrders] = useState<VendorOrder[]>([]);
  const [requestState, setRequestState] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [actionCode, setActionCode] = useState<string | null>(null);
  const sessionFullName = useSessionStore((state) => state.user?.fullName);
  const fullName =
    sessionFullName !== undefined && sessionFullName !== '' ? sessionFullName : undefined;
  const filter = FILTERS.some((entry) => entry.key === status) ? (status ?? 'all') : 'all';
  const filterLabel = FILTERS.find((entry) => entry.key === filter)?.label ?? 'Tất cả';

  const loadOrders = useCallback(async () => {
    setRequestState('loading');
    setError(null);
    try {
      const response = await getVendorOrders({
        page: 1,
        limit: 50,
        search: query.trim() || undefined,
        status: API_STATUS[filter],
      });
      setOrders(response.data);
      setRequestState('success');
    } catch (reason: unknown) {
      setRequestState('error');
      setError(formatApiError(reason));
    }
  }, [filter, query]);

  useEffect(() => {
    void Promise.resolve().then(loadOrders);
  }, [loadOrders]);

  const performAction = async (order: VendorOrder, nextStatus: 'CONFIRMED' | 'PACKING') => {
    setActionCode(order.subOrderCode);
    try {
      await updateOrderStatus(order.subOrderCode, nextStatus);
      await loadOrders();
    } catch (reason: unknown) {
      setError(formatApiError(reason));
    } finally {
      setActionCode(null);
    }
  };

  return (
    <VendorScreen title="Quản lý đơn hàng" subtitle={fullName ?? 'Quản trị Hợp tác xã'}>
      <View style={styles.filters}>
        {FILTERS.map(({ key, label }) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === key }}
            onPress={() => {
              router.setParams({ status: key });
            }}
            style={[styles.filter, filter === key && styles.selectedFilter]}
          >
            <Text style={[styles.filterText, filter === key && styles.selectedFilterText]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.search}>
        <Image source={VENDOR_ASSETS.search} style={styles.searchIcon} />
        <TextInput
          accessibilityLabel="Tìm đơn hàng theo mã đơn hoặc tên khách"
          placeholder="Tìm mã đơn, tên khách..."
          placeholderTextColor={COLORS.textMuted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
          style={styles.searchInput}
        />
        <Image source={VENDOR_ASSETS.filters} style={styles.searchIcon} />
      </View>
      <View style={styles.banner}>
        <Text style={styles.heading}>SLA xác nhận · 24 giờ</Text>
        <Text style={styles.body}>
          Đơn mới quá hạn sẽ bị tự động hủy và hoàn tiền theo chính sách vận hành.
        </Text>
      </View>
      {requestState === 'loading' ? <ActivityIndicator color={COLORS.primary} /> : null}
      {requestState === 'error' ? (
        <View style={styles.errorCard}>
          <Text style={styles.body}>{error}</Text>
          <AppButton label="Thử lại" variant="outline" onPress={() => void loadOrders()} />
        </View>
      ) : null}
      {requestState === 'success' && orders.length === 0 ? (
        <VendorEmptyState
          icon="receipt-outline"
          title={`Không có đơn ${filterLabel.toLowerCase()}`}
          description="Đơn hàng thuộc Vendor hiện tại sẽ xuất hiện tại đây."
        />
      ) : null}
      {orders.map((order) => (
        <Pressable
          key={order.id}
          accessibilityRole="button"
          onPress={() => {
            router.push({
              pathname: '/(vendor)/order/[subOrderCode]',
              params: { subOrderCode: order.subOrderCode },
            });
          }}
          style={styles.card}
        >
          <View style={styles.orderHeader}>
            <Text style={styles.orderCode}>{order.subOrderCode}</Text>
            <Text style={[styles.orderStatus, { color: statusColor(order.status) }]}>
              {statusLabel(order.status)}
            </Text>
          </View>
          <Text style={styles.productName}>
            {nullableString(order.recipientName) ?? 'Khách hàng'}
          </Text>
          <Text style={styles.body}>
            {order.itemCount} sản phẩm · {order.totalQuantity} món
          </Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Giá trị đơn</Text>
            <Text style={styles.detailValue}>{formatVnd(order.payableMinor)}</Text>
          </View>
          {nullableString(order.confirmByAt) && order.status === 'AWAITING_CONFIRMATION' ? (
            <Text style={styles.slaText}>
              SLA: xác nhận trước{' '}
              {new Date(nullableString(order.confirmByAt) ?? '').toLocaleString('vi-VN')}
            </Text>
          ) : null}
          {nullableString(order.trackingCode) ? (
            <Text style={styles.caption}>Mã vận đơn: {nullableString(order.trackingCode)}</Text>
          ) : null}
          {order.status === 'AWAITING_CONFIRMATION' ? (
            <AppButton
              label={actionCode === order.subOrderCode ? 'Đang xác nhận…' : 'Xác nhận đơn hàng'}
              loading={actionCode === order.subOrderCode}
              onPress={() => void performAction(order, 'CONFIRMED')}
            />
          ) : null}
          {order.status === 'CONFIRMED' ? (
            <AppButton
              label={actionCode === order.subOrderCode ? 'Đang cập nhật…' : 'Bắt đầu đóng gói'}
              loading={actionCode === order.subOrderCode}
              onPress={() => void performAction(order, 'PACKING')}
            />
          ) : null}
          {order.status === 'PACKING' ? (
            <AppButton
              label="Mở chi tiết & QR bàn giao"
              variant="outline"
              onPress={() => {
                router.push({
                  pathname: '/(vendor)/order/[subOrderCode]',
                  params: { subOrderCode: order.subOrderCode },
                });
              }}
            />
          ) : null}
        </Pressable>
      ))}
    </VendorScreen>
  );
}
