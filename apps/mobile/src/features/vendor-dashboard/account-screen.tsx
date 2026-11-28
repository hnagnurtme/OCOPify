import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { useSessionStore } from '@/entities/session';
import { AppButton } from '@/shared/ui/app-button';

import { styles, VendorScreen } from './vendor-screen';

export function VendorAccountScreen() {
  const user = useSessionStore((state) => state.user);
  const clearAuth = useSessionStore((state) => state.clearAuth);
  return (
    <VendorScreen title="Thêm" subtitle="Quản trị Hợp tác xã">
      <View style={styles.card}>
        <Text style={styles.heading}>{user?.fullName}</Text>
        <Text style={styles.body}>{user?.email}</Text>
        <Text style={styles.eyebrow}>Quản trị Hợp tác xã</Text>
      </View>
      <Text style={styles.heading}>Quản lý vận hành</Text>
      <AppButton
        label="Doanh số & đối soát"
        variant="outline"
        onPress={() => {
          router.push('/(vendor)/revenue');
        }}
      />
      <AppButton
        label="Ưu đãi & mã giảm giá"
        variant="outline"
        onPress={() => {
          router.push('/(vendor)/promotions');
        }}
      />
      <AppButton
        label="Chăm sóc khách hàng"
        variant="outline"
        onPress={() => {
          router.push('/(vendor)/support');
        }}
      />
      <Text style={styles.heading}>Hồ sơ & cửa hàng</Text>
      <AppButton
        label="Chứng nhận OCOP"
        variant="outline"
        onPress={() => {
          router.push('/(vendor)/certifications');
        }}
      />
      <AppButton
        label="Thiết lập cửa hàng"
        variant="outline"
        onPress={() => {
          router.push('/(vendor)/store-settings');
        }}
      />
      <AppButton
        label="Liên hệ hỗ trợ"
        variant="outline"
        onPress={() => {
          router.push('/(vendor)/support');
        }}
      />
      <AppButton label="Đăng xuất" variant="outline" onPress={clearAuth} />
    </VendorScreen>
  );
}
