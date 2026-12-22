import { useLocalSearchParams } from 'expo-router';

import { VendorDetailScreen } from '@/features/vendors/vendor-detail-screen';

export default function VendorDetailRoute() {
  const { id, tab, collection } = useLocalSearchParams<{
    id?: string | string[];
    tab?: string;
    collection?: string;
  }>();
  const vendorId = (Array.isArray(id) ? id[0] : id) ?? '';
  const initialTab = tab === 'products' || tab === 'collections' ? tab : 'storefront';
  return (
    <VendorDetailScreen
      key={`${vendorId}:${initialTab}:${collection ?? ''}`}
      vendorId={vendorId}
      initialTab={initialTab}
      {...(collection ? { initialCollectionId: collection } : {})}
    />
  );
}
