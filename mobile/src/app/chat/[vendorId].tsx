import { useLocalSearchParams } from 'expo-router';

import { VendorChatScreen } from '@/features/chat/vendor-chat-screen';

export default function VendorChatRoute() {
  const {
    vendorId,
    vendorSlug,
    vendorName,
    orderCode,
    productId,
    productSlug,
    productName,
    productPriceMinor,
    productThumbnailUrl,
    productStarRating,
  } = useLocalSearchParams<{
    vendorId?: string;
    vendorSlug?: string;
    vendorName?: string;
    orderCode?: string;
    productId?: string;
    productSlug?: string;
    productName?: string;
    productPriceMinor?: string;
    productThumbnailUrl?: string;
    productStarRating?: string;
  }>();

  return (
    <VendorChatScreen
      {...(vendorId ? { vendorIdProp: vendorId } : {})}
      {...(vendorSlug ? { vendorSlugProp: vendorSlug } : {})}
      {...(vendorName ? { vendorNameProp: vendorName } : {})}
      {...(orderCode ? { orderCodeProp: orderCode } : {})}
      {...(productId ? { productIdProp: productId } : {})}
      {...(productSlug ? { productSlugProp: productSlug } : {})}
      {...(productName ? { productNameProp: productName } : {})}
      {...(productPriceMinor ? { productPriceMinorProp: Number(productPriceMinor) } : {})}
      {...(productThumbnailUrl ? { productThumbnailUrlProp: productThumbnailUrl } : {})}
      {...(productStarRating ? { productStarRatingProp: Number(productStarRating) } : {})}
    />
  );
}
