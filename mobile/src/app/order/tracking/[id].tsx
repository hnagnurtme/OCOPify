import { useLocalSearchParams } from 'expo-router';

import { OrderTrackingScreen } from '@/features/order/order-flow-screens';

export default function OrderTrackingRoute() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  return <OrderTrackingScreen key={Array.isArray(id) ? id[0] : id} />;
}
