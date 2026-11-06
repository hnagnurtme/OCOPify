import { Outlet } from 'react-router-dom';

import { StorefrontFooter, StorefrontHeader } from '@/features/home';

import { UserProfileSidebar } from './user-profile-sidebar';

export function UserProfileLayout() {
  return (
    <div className="bg-muted/30 flex min-h-screen flex-col">
      <StorefrontHeader />

      <div className="max-w-storefront mx-auto flex w-full flex-1 flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-start lg:gap-8 lg:px-8">
        <UserProfileSidebar />

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>

      <StorefrontFooter />
    </div>
  );
}
