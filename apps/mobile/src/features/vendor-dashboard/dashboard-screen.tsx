import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import { useSessionStore } from '@/entities/session';
import {
  getVendorFinanceSummary,
  getVendorOrderStats,
  getVendorProducts,
} from '@/services/vendor-service';
import { AppButton } from '@/shared/ui/app-button';

import { VENDOR_ASSETS } from './vendor-assets';
import { formatApiError, formatVnd } from './vendor-format';
import { styles, VendorEmptyState, VendorScreen } from './vendor-screen';

const METRICS = ['Đơn chờ xác nhận', 'Doanh thu tháng này', 'Sản phẩm đang bán', 'Đơn đang giao'];
const OPERATIONS = [
  'Đơn đang giao',
  'Số dư ký quỹ dự kiến',
  'Tỷ lệ chuẩn bị hàng đúng hạn',
  'Tỷ lệ hủy đơn',
];

export function VendorDashboardScreen() {
  const sessionFullName = useSessionStore((state) => state.user?.fullName);
  const fullName =
    sessionFullName !== undefined && sessionFullName !== '' ? sessionFullName : undefined;
  const [state, setState] = useState<{
    status: 'loading' | 'success' | 'error';
    pending: number;
    shipping: number;
    revenueMinor: number;
    sellingProducts: number;
    error: string | null;
  }>({
    status: 'loading',
    pending: 0,
    shipping: 0,
    revenueMinor: 0,
    sellingProducts: 0,
    error: null,
  });

  const loadDashboard = useCallback(async () => {
    setState((current) => ({ ...current, status: 'loading', error: null }));
    try {
      const [orders, finance, products] = await Promise.all([
        getVendorOrderStats(),
        getVendorFinanceSummary(),
        getVendorProducts({ page: 1, limit: 1 }),
      ]);
      setState({
        status: 'success',
        pending: orders.byStatus.AWAITING_CONFIRMATION,
        shipping: orders.byStatus.SHIPPING,
        revenueMinor: finance.periodRevenueMinor,
        sellingProducts: products.meta.stats.sellingSkuCount,
        error: null,
      });
    } catch (error: unknown) {
      setState((current) => ({ ...current, status: 'error', error: formatApiError(error) }));
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <VendorScreen title="Tổng quan doanh nghiệp" subtitle={fullName ?? 'Quản trị Hợp tác xã'}>
      <Text style={styles.greeting}>Xin chào, {fullName ?? 'Chủ Hợp tác xã'} 👋</Text>
      <Text style={styles.body}>Cập nhật hiệu quả kinh doanh của hợp tác xã trong hôm nay.</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Xem đơn chờ xác nhận trong 24 giờ"
        onPress={() => {
          router.navigate({ pathname: '/(vendor)/orders', params: { status: 'pending' } });
        }}
        style={styles.banner}
      >
        <View style={styles.detailRow}>
          <Image source={VENDOR_ASSETS.warning} style={styles.smallIcon} />
          <View style={styles.warningContent}>
            <Text style={styles.heading}>Đơn hàng chờ xác nhận</Text>
            <Text style={styles.caption}>Hoàn thành trước khi hết hạn SLA 24h!</Text>
          </View>
        </View>
      </Pressable>
      {state.status === 'loading' ? <ActivityIndicator color={styles.detailValue.color} /> : null}
      {state.status === 'error' ? (
        <View style={styles.errorCard}>
          <Text style={styles.body}>{state.error}</Text>
          <AppButton label="Thử lại" variant="outline" onPress={() => void loadDashboard()} />
        </View>
      ) : null}
      <View style={styles.grid}>
        {[
          String(state.pending),
          formatVnd(state.revenueMinor),
          String(state.sellingProducts),
          String(state.shipping),
        ].map((value, index) => (
          <View key={METRICS[index]} style={styles.metric}>
            <Text style={styles.caption}>{METRICS[index]}</Text>
            <Text accessibilityLabel={`${METRICS[index] ?? ''}: ${value}`} style={styles.value}>
              {state.status === 'error' ? '—' : value}
            </Text>
            <Text style={styles.caption}>
              {index === 0
                ? 'SLA 24 giờ'
                : index === 1
                  ? 'Chưa trừ đối soát và chi trả'
                  : index === 2
                    ? 'SKU đang bán'
                    : 'Đang giao'}
            </Text>
          </View>
        ))}
        {/* Keep the grid shape stable while the request is loading. */}
        {state.status === 'loading'
          ? METRICS.map((label) => (
              <View key={label} style={styles.metric}>
                <Text style={styles.caption}>{label}</Text>
                <Text accessibilityLabel={`${label}: đang tải`} style={styles.value}>
                  …
                </Text>
                <Text style={styles.caption}>Chưa có dữ liệu</Text>
              </View>
            ))
          : null}
      </View>
      <View style={styles.card}>
        <Text style={styles.heading}>Doanh thu kỳ hiện tại (VNĐ)</Text>
        <Text style={styles.body}>
          {state.status === 'success'
            ? `Doanh thu ghi nhận: ${formatVnd(state.revenueMinor)}. Tiền đủ điều kiện sẽ được sàn chi trả theo kỳ.`
            : 'Đang chờ dữ liệu doanh thu.'}
        </Text>
        <VendorEmptyState
          icon="bar-chart-outline"
          title="Biểu đồ doanh thu"
          description="Chuỗi doanh thu theo ngày sẽ được nối ở bước tiếp theo."
        />
      </View>
      <View style={styles.card}>
        <Text style={styles.heading}>Chỉ số vận hành HTX</Text>
        {OPERATIONS.map((label) => (
          <View key={label} style={styles.detailRow}>
            <Text style={styles.detailLabel}>{label}</Text>
            <Text accessibilityLabel="Chưa có dữ liệu" style={styles.detailValue}>
              —
            </Text>
          </View>
        ))}
      </View>
      <Text style={styles.heading}>Giao dịch / Đơn hàng mới nhất</Text>
      <View style={styles.card}>
        <VendorEmptyState
          icon="receipt-outline"
          title="Chưa có dữ liệu đơn hàng"
          description="Đơn hàng mới của Hợp tác xã sẽ hiển thị tại đây khi kết nối dữ liệu."
        />
        <Pressable
          accessibilityRole="link"
          style={styles.sectionLink}
          onPress={() => {
            router.navigate('/(vendor)/orders');
          }}
        >
          <Text style={styles.linkText}>Xem quản lý đơn hàng →</Text>
        </Pressable>
      </View>
      <AppButton
        label="Quản lý tồn kho"
        variant="outline"
        onPress={() => {
          router.navigate('/(vendor)/products');
        }}
      />
    </VendorScreen>
  );
}
