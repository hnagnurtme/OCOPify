import React, { useState } from 'react';
import { AuthHeader } from '../components/auth-header';
import { AuthFooter } from '../components/auth-footer';
import { LoginHeroBanner } from '../components/login-hero-banner';
import { LoginForm } from '../components/login-form';

export function LoginPage(): React.JSX.Element {
  const [role, setRole] = useState<'customer' | 'vendor'>('vendor');

  return (
    <div className="bg-background selection:bg-primary-light selection:text-primary flex min-h-screen flex-col">
      <AuthHeader role={role} />

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
        <div className="bg-card border-border grid w-full max-w-5xl overflow-hidden rounded-3xl border shadow-2xl lg:grid-cols-12">
          <div className="hidden lg:col-span-5 lg:block">
            <LoginHeroBanner role={role} />
          </div>

          <div className="flex items-center justify-center lg:col-span-7">
            <LoginForm role={role} onRoleChange={setRole} />
          </div>
        </div>
      </main>

      <AuthFooter role={role} />
    </div>
  );
}
