import { subject } from '@casl/ability';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { AbilityProvider, CanAction, useAbility } from '@/features/auth';

function TestConsumer() {
  const ability = useAbility();
  return (
    <div>
      <span data-testid="can-read-product">{ability.can('read', 'Product') ? 'yes' : 'no'}</span>
      <span data-testid="can-manage-all">{ability.can('manage', 'all') ? 'yes' : 'no'}</span>
    </div>
  );
}

describe('Phase 2: AbilityProvider & CanAction (P1-P6)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      status: 'anonymous',
      accessToken: null,
      user: null,
      sessionContext: null,
    });
  });

  it('P1: Anonymous user receives empty ability (no manage all, no update Product)', () => {
    render(
      <AbilityProvider>
        <TestConsumer />
      </AbilityProvider>,
    );

    expect(screen.getByTestId('can-read-product').textContent).toBe('no');
    expect(screen.getByTestId('can-manage-all').textContent).toBe('no');
  });

  it('P2: PLATFORM_ADMIN user gets manage all permission', () => {
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'token-admin',
      user: {
        id: 'admin-1',
        email: 'admin@example.com',
        fullName: 'Admin User',
        role: 'PLATFORM_ADMIN',
      },
    });

    render(
      <AbilityProvider>
        <TestConsumer />
      </AbilityProvider>,
    );

    expect(screen.getByTestId('can-manage-all').textContent).toBe('yes');
  });

  it('P3: VENDOR_ADMIN owner of v1 can manage v1 product but not v2 product', () => {
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'token-vendor',
      user: {
        id: 'vendor-1',
        email: 'vendor@example.com',
        fullName: 'Vendor User',
        role: 'VENDOR_ADMIN',
        vendorId: 'v1',
      },
      sessionContext: {
        activeVendorId: 'v1',
        activeVendorRole: 'OWNER',
        memberships: [{ vendorId: 'v1', role: 'OWNER', status: 'ACTIVE' }],
      },
    });

    const v1Product = subject('Product', { id: 'p1', vendorId: 'v1', isPublished: false });
    const v2Product = subject('Product', { id: 'p2', vendorId: 'v2', isPublished: false });

    render(
      <AbilityProvider>
        <CanAction I="update" a="Product" this={v1Product}>
          <div data-testid="v1-action">Edit V1</div>
        </CanAction>
        <CanAction I="update" a="Product" this={v2Product}>
          <div data-testid="v2-action">Edit V2</div>
        </CanAction>
      </AbilityProvider>,
    );

    expect(screen.getByTestId('v1-action')).toBeInTheDocument();
    expect(screen.queryByTestId('v2-action')).not.toBeInTheDocument();
  });

  it('P4: CanAction renders fallback/function when passed as children', () => {
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'token-cust',
      user: {
        id: 'cust-1',
        email: 'cust@example.com',
        fullName: 'Customer',
        role: 'CUSTOMER',
      },
    });

    render(
      <AbilityProvider>
        <CanAction I="create" a="Order">
          {(isAllowed) => <button disabled={!isAllowed}>{isAllowed ? 'Order' : 'Disabled'}</button>}
        </CanAction>
      </AbilityProvider>,
    );

    expect(screen.getByRole('button')).toHaveTextContent('Order');
    expect(screen.getByRole('button')).not.toBeDisabled();
  });

  it('P5: sessionContext dynamically updates permissions when changed', () => {
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'token-vendor',
      user: {
        id: 'vendor-1',
        email: 'vendor@example.com',
        fullName: 'Vendor User',
        role: 'VENDOR_ADMIN',
      },
      sessionContext: null,
    });

    const v1Product = subject('Product', { id: 'p1', vendorId: 'v1', isPublished: false });

    const { rerender } = render(
      <AbilityProvider>
        <CanAction I="update" a="Product" this={v1Product}>
          <div data-testid="v1-action">Edit V1</div>
        </CanAction>
      </AbilityProvider>,
    );

    expect(screen.queryByTestId('v1-action')).not.toBeInTheDocument();

    // Now set activeVendorId and role in sessionContext
    useAuthStore.setState({
      sessionContext: {
        activeVendorId: 'v1',
        activeVendorRole: 'OWNER',
        memberships: [{ vendorId: 'v1', role: 'OWNER', status: 'ACTIVE' }],
      },
    });

    rerender(
      <AbilityProvider>
        <CanAction I="update" a="Product" this={v1Product}>
          <div data-testid="v1-action">Edit V1</div>
        </CanAction>
      </AbilityProvider>,
    );

    expect(screen.getByTestId('v1-action')).toBeInTheDocument();
  });

  it('P6: clearAuth resets ability to anonymous state', () => {
    useAuthStore.setState({
      status: 'authenticated',
      accessToken: 'token-admin',
      user: {
        id: 'admin-1',
        email: 'admin@example.com',
        fullName: 'Admin User',
        role: 'PLATFORM_ADMIN',
      },
    });

    const { rerender } = render(
      <AbilityProvider>
        <TestConsumer />
      </AbilityProvider>,
    );

    expect(screen.getByTestId('can-manage-all').textContent).toBe('yes');

    useAuthStore.getState().clearAuth();

    rerender(
      <AbilityProvider>
        <TestConsumer />
      </AbilityProvider>,
    );

    expect(screen.getByTestId('can-manage-all').textContent).toBe('no');
  });
});
