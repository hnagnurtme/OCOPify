import { subject } from '@casl/ability';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useAuthStore } from '@/entities/session';
import { AbilityProvider } from '@/entities/session';
import { useAbility } from '@/lib/auth';
import { CanAction } from '@/shared/ui';

import { makeUser } from './fixtures/auth';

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
        platformDesk: null,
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
        platformDesk: null,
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

  /*
   * `mode="disable"` exists because hiding a control is not always the kind
   * answer: in the approvals table a missing `Phê duyệt` button reads as "this
   * application has no action", not "you may not take it".
   */
  describe('CanAction disable mode (P7-P10)', () => {
    function signInAsCustomer(): void {
      useAuthStore.setState({
        status: 'authenticated',
        accessToken: 'token-cust',
        user: makeUser({ id: 'cust-1', role: 'CUSTOMER' }),
        sessionContext: null,
      });
    }

    it('P7: hide is the default and leaves no DOM behind', () => {
      signInAsCustomer();

      render(
        <AbilityProvider>
          <CanAction I="manage" a="Vendor">
            <button data-testid="forbidden">Quản lý sàn</button>
          </CanAction>
        </AbilityProvider>,
      );

      expect(screen.queryByTestId('forbidden')).not.toBeInTheDocument();
    });

    it('P8: disable keeps the control, disabled, with the reason as its tooltip', () => {
      signInAsCustomer();

      render(
        <AbilityProvider>
          <CanAction I="manage" a="Vendor" mode="disable" reason="Chỉ quản trị sàn">
            <button data-testid="guarded">Quản lý sàn</button>
          </CanAction>
        </AbilityProvider>,
      );

      const button = screen.getByTestId('guarded');
      expect(button).toBeInTheDocument();
      expect(button).toBeDisabled();
      // `title` rather than a hover-only wrapper: it is announced, and it is
      // reachable by keyboard focus as well as by pointer.
      expect(button).toHaveAttribute('title', 'Chỉ quản trị sàn');
      expect(button).toHaveAttribute('aria-disabled', 'true');
    });

    it('P9: an allowed action is rendered untouched in disable mode', () => {
      signInAsCustomer();

      render(
        <AbilityProvider>
          <CanAction I="create" a="Order" mode="disable" reason="unused">
            <button data-testid="allowed">Đặt hàng</button>
          </CanAction>
        </AbilityProvider>,
      );

      const button = screen.getByTestId('allowed');
      expect(button).not.toBeDisabled();
      expect(button).not.toHaveAttribute('title');
    });

    it('P10: no subject at all denies rather than allows', () => {
      signInAsCustomer();

      render(
        <AbilityProvider>
          <CanAction I="create">
            <button data-testid="no-subject">Không rõ</button>
          </CanAction>
        </AbilityProvider>,
      );

      expect(screen.queryByTestId('no-subject')).not.toBeInTheDocument();
    });
  });
});
