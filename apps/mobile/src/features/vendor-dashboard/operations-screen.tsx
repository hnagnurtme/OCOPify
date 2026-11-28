import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { AppButton } from '@/shared/ui/app-button';

import { styles, VendorEmptyState, VendorScreen } from './vendor-screen';

export type VendorOperation =
  | 'revenue'
  | 'promotions'
  | 'support'
  | 'certifications'
  | 'store-settings'
  | 'inventory'
  | 'product-create';

const CONTENT: Record<
  VendorOperation,
  { title: string; subtitle: string; heading: string; body: string }
> = {
  revenue: {
    title: 'Doanh số & đối soát',
    subtitle: 'HTX của bạn',
    heading: 'Tổng doanh thu tháng',
    body: 'Số liệu doanh thu, Escrow và kỳ đối soát sẽ hiển thị khi kết nối dữ liệu.',
  },
  promotions: {
    title: 'Ưu đãi & mã giảm giá',
    subtitle: 'HTX của bạn',
    heading: 'Chương trình Voucher',
    body: 'Tạo và theo dõi mã giảm giá do Hợp tác xã tài trợ.',
  },
  support: {
    title: 'Chăm sóc khách hàng',
    subtitle: 'HTX của bạn',
    heading: 'Đánh giá và khiếu nại',
    body: 'Phản hồi đánh giá, xử lý khiếu nại và yêu cầu hoàn hàng RTO tại đây.',
  },
  certifications: {
    title: 'Quản lý chứng nhận OCOP',
    subtitle: 'HTX của bạn',
    heading: 'Hồ sơ chứng nhận',
    body: 'Theo dõi hiệu lực, lịch cảnh báo và sản phẩm liên kết với chứng nhận.',
  },
  'store-settings': {
    title: 'Thiết lập cửa hàng',
    subtitle: 'HTX của bạn',
    heading: 'Thông tin cửa hàng',
    body: 'Cập nhật nhận diện, kho lấy hàng, tài khoản ngân hàng và bảo mật.',
  },
  inventory: {
    title: 'Quản lý tồn kho nhanh',
    subtitle: 'HTX của bạn',
    heading: 'Cập nhật tồn kho',
    body: 'Thay đổi tồn kho sẽ được lưu và đồng bộ khi API Vendor sẵn sàng.',
  },
  'product-create': {
    title: 'Tạo sản phẩm mới',
    subtitle: 'HTX của bạn',
    heading: 'Thông tin sản phẩm OCOP',
    body: 'Hoàn thiện thông tin cơ bản, chứng nhận, quy cách và vận chuyển.',
  },
};

export function VendorOperationScreen({ operation }: { operation: VendorOperation }) {
  const content = CONTENT[operation];
  return (
    <VendorScreen title={content.title} subtitle={content.subtitle}>
      <View style={styles.banner}>
        <Text style={styles.heading}>{content.heading}</Text>
        <Text style={styles.body}>{content.body}</Text>
      </View>
      <VendorEmptyState
        icon={operation === 'revenue' ? 'bar-chart-outline' : 'document-text-outline'}
        title="Chưa có dữ liệu kết nối"
        description="Màn hình đã sẵn sàng theo thiết kế Vendor; dữ liệu thật sẽ được đưa vào sau khi API tương ứng được bật."
      />
      {operation === 'product-create' || operation === 'store-settings' ? (
        <AppButton label="Lưu bản nháp" variant="outline" disabled />
      ) : null}
      {operation === 'certifications' ? <AppButton label="Nộp hồ sơ gia hạn" disabled /> : null}
      {operation === 'revenue' ? (
        <AppButton label="Xem kỳ đối soát gần nhất" variant="outline" disabled />
      ) : null}
      <AppButton
        label="Quay lại menu Vendor"
        variant="outline"
        onPress={() => {
          router.push('/(vendor)/account');
        }}
      />
    </VendorScreen>
  );
}
