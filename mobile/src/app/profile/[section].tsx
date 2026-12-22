import { Redirect, useLocalSearchParams } from 'expo-router';

import { ProfileSectionScreen } from '@/features/profile/profile-section-screen';
import {
  AddressesScreen,
  ChangePasswordScreen,
  NotificationsScreen,
  OrdersScreen,
  PaymentsScreen,
  VouchersScreen,
} from '@/features/profile/profile-subpages';

export default function ProfileSectionRoute() {
  const { section, status } = useLocalSearchParams<{
    section: string | string[];
    status?: string | string[];
  }>();
  const sectionKey = (Array.isArray(section) ? section[0] : section) ?? '';
  const statusKey = Array.isArray(status) ? status[0] : status;

  if (sectionKey === 'orders') {
    return <OrdersScreen />;
  }
  if (sectionKey === 'notifications') {
    return <NotificationsScreen />;
  }
  if (sectionKey === 'vouchers') {
    return <VouchersScreen />;
  }
  if (sectionKey === 'payments' || sectionKey === 'payment') {
    return <PaymentsScreen />;
  }
  if (sectionKey === 'addresses') {
    return <AddressesScreen />;
  }
  if (sectionKey === 'change-password' || sectionKey === 'settings') {
    return <ChangePasswordScreen />;
  }
  if (sectionKey === 'help') {
    return <Redirect href="/support" />;
  }
  if (sectionKey === 'cart') {
    return <Redirect href="/cart" />;
  }

  return (
    <ProfileSectionScreen
      key={`${sectionKey}:${statusKey ?? ''}`}
      section={sectionKey}
      {...(statusKey ? { status: statusKey } : {})}
    />
  );
}
