import { CustomerBanner } from './customer-banner';
import { VendorBanner } from './vendor-banner';

interface LoginHeroBannerProps {
  role: 'customer' | 'vendor';
}

export function LoginHeroBanner({ role }: LoginHeroBannerProps) {
  if (role === 'customer') {
    return <CustomerBanner />;
  }
  return <VendorBanner />;
}
