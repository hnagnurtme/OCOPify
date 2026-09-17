import { CustomerNav } from './customer-nav';
import { HeaderBrand } from './header-brand';
import { VendorNav } from './vendor-nav';

interface AuthHeaderProps {
  role: 'customer' | 'vendor';
}

export function AuthHeader({ role }: AuthHeaderProps) {
  return (
    <header className="border-border bg-card/90 sticky top-0 z-30 w-full border-b backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <HeaderBrand role={role} />
        <div className="flex items-center gap-4 text-xs font-medium sm:text-sm">
          {role === 'customer' ? <CustomerNav /> : <VendorNav />}
        </div>
      </div>
    </header>
  );
}
