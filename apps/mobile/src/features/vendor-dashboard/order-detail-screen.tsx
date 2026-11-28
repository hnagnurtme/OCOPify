import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { getVendorOrder, updateOrderStatus } from '@/services/vendor-service';
import { AppButton } from '@/shared/ui/app-button';
import type { VendorOrderDetail } from '@/types/vendor';

import { VendorBarcode } from './vendor-barcode';
import { formatApiError, formatVnd, nullableString, recordValue } from './vendor-format';
import { styles, VendorEmptyState, VendorScreen } from './vendor-screen';

export function VendorOrderDetailScreen() {
  const { subOrderCode } = useLocalSearchParams<{ subOrderCode?: string }>();
  const [order, setOrder] = useState<VendorOrderDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!subOrderCode) {
      setStatus('error');
      setError('Thiếu mã đơn hàng.');
      return;
    }
    setStatus('loading');
    try {
      setOrder(await getVendorOrder(subOrderCode));
      setStatus('success');
    } catch (reason: unknown) {
      setStatus('error');
      setError(formatApiError(reason));
    }
  }, [subOrderCode]);

  useEffect(() => {
    void Promise.resolve().then(loadOrder);
  }, [loadOrder]);

  const startPacking = async () => {
    if (!order) return;
    try {
      setOrder(await updateOrderStatus(order.subOrderCode, 'PACKING'));
    } catch (reason: unknown) {
      setError(formatApiError(reason));
    }
  };

  if (status === 'loading')
    return (
      <VendorScreen title="Chi tiết đơn hàng" subtitle="Đang tải">
        <ActivityIndicator />
      </VendorScreen>
    );
  if (status === 'error' || !order)
    return (
      <VendorScreen title="Chi tiết đơn hàng" subtitle="">
        <View style={styles.errorCard}>
          <Text style={styles.body}>{error}</Text>
          <AppButton label="Thử lại" onPress={() => void loadOrder()} />
        </View>
      </VendorScreen>
    );

  const shipment = order.shipment;
  const shipmentTrackingCode = nullableString(recordValue(shipment, 'trackingCode'));
  const carrierCode = nullableString(recordValue(shipment, 'carrierCode'));
  return (
    <VendorScreen title="Chi tiết đơn hàng" subtitle={order.subOrderCode}>
      <View style={styles.card}>
        <Text style={styles.heading}>Tóm tắt đơn hàng</Text>
        <Text style={styles.productName}>
          {nullableString(order.recipientName) ?? 'Khách hàng'}
        </Text>
        <Text style={styles.body}>
          {order.items.length} sản phẩm · {formatVnd(order.payableMinor)}
        </Text>
        <Text style={styles.caption}>Trạng thái: {order.status}</Text>
      </View>
      {order.status === 'CONFIRMED' ? (
        <AppButton label="Bắt đầu đóng gói" onPress={() => void startPacking()} />
      ) : null}
      {order.status === 'AWAITING_CONFIRMATION' ? (
        <AppButton
          label="Xác nhận đơn hàng"
          onPress={async () => {
            try {
              setOrder(await updateOrderStatus(order.subOrderCode, 'CONFIRMED'));
            } catch (reason: unknown) {
              setError(formatApiError(reason));
            }
          }}
        />
      ) : null}
      {shipmentTrackingCode ? (
        <View style={styles.card}>
          <Text style={styles.heading}>Mã QR / Barcode bàn giao</Text>
          <Text style={styles.body}>Đưa mã này cho bưu tá quét khi đến nhận kiện hàng.</Text>
          <VendorBarcode value={shipmentTrackingCode} />
          <Text style={styles.barcodeText}>{shipmentTrackingCode}</Text>
          <Text style={styles.caption}>Đơn vị vận chuyển: {carrierCode ?? '—'}</Text>
        </View>
      ) : (
        <VendorEmptyState
          icon="qr-code-outline"
          title="Chưa có mã vận đơn"
          description="Mã vận đơn sẽ xuất hiện sau khi đơn được tạo vận đơn thành công."
        />
      )}
      <View style={styles.card}>
        <Text style={styles.heading}>Sản phẩm trong đơn</Text>
        {order.items.map((item) => (
          <View key={item.id} style={styles.detailRow}>
            <Text style={styles.detailLabel}>
              {item.productName} · {item.variantName} × {item.quantity}
            </Text>
            <Text style={styles.detailValue}>{formatVnd(item.lineTotalMinor)}</Text>
          </View>
        ))}
      </View>
      <AppButton
        label="Quay lại đơn hàng"
        variant="outline"
        onPress={() => {
          router.back();
        }}
      />
    </VendorScreen>
  );
}
