import { Outlet } from 'react-router-dom';

import { StorefrontFooter, StorefrontHeader } from '@/features/home';

import { UserProfileSidebar } from './user-profile-sidebar';

export function UserProfileLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <StorefrontHeader />

      <div className="max-w-storefront mx-auto flex w-full flex-1 flex-col gap-10 px-4 py-8 sm:px-6 md:flex-row lg:px-8">
        <UserProfileSidebar />

        <main className="min-w-0 flex-1 bg-white">
          <Outlet />
        </main>
      </div>

      <StorefrontFooter />
    </div>
  );
}
