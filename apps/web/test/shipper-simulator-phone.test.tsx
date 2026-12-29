import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { ShipperSimulatorPage } from '@/features/logistics';
import { resetHttpClientForTests } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeSessionContext, makeUser } from './fixtures/auth';

/*
 * The courier's phone on the simulator page. It must offer the same transitions
 * as the table, open the parcel named in the URL, and post the reason the
 * courier picked rather than a fixed one.
 */

function shipment(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ship-1',
    orderId: 'order-1',
    subOrderId: 'sub-1',
    vendorId: 'v-1',
    carrierCode: 'GHTK',
    trackingCode: 'GHTK-0001',
    direction: 'FORWARD',
    shippingStatus: 'OUT_FOR_DELIVERY',
    codStatus: 'PENDING',
    codAmountMinor: 250000,
    shippingFeeMinor: 30000,
    weightGrams: 500,
    orderCode: 'OCOP-1',
    subOrderCode: 'OCOP-1-A',
    subOrderStatus: 'SHIPPING',
    vendorName: 'HTX Chè Mộc Châu',
    recipientAddressSnapshot: {
      name: 'Trần Thị B',
      phone: '0900000000',
      addressLine: '1 Lê Lợi',
      wardName: 'Phường A',
      provinceName: 'Đà Nẵng',
      fullAddressText: '1 Lê Lợi, Phường A, Đà Nẵng',
    },
    deliveryAttempts: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

const posted: { url: string; body: unknown }[] = [];

function serve(row: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string | URL | Request, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (url.includes('/auth/login')) {
        return Promise.resolve(
          Response.json({
            data: {
              accessToken: 'token',
              user: makeUser({ role: 'PLATFORM_ADMIN' }),
              context: makeSessionContext(),
            },
          }),
        );
      }
      if (init?.method === 'POST') {
        posted.push({ url, body: JSON.parse(init.body as string) });
        return Promise.resolve(Response.json({ data: {} }));
      }
      return Promise.resolve(Response.json({ data: url.includes('/shipments') ? [row] : [] }));
    }),
  );
}

function renderPage(route = '/dev/shipper-simulator') {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ToastProvider>
        <MemoryRouter initialEntries={[route]}>
          <AbilityProvider>
            <ShipperSimulatorPage />
          </AbilityProvider>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return within(screen.getByRole('figure', { name: 'Điện thoại bưu tá' }));
}

describe('shipper simulator phone', () => {
  beforeEach(() => {
    posted.length = 0;
    resetHttpClientForTests();
    useAuthStore
      .getState()
      .setAuth('token', makeUser({ role: 'PLATFORM_ADMIN' }), makeSessionContext());
  });

  afterEach(() => {
    cleanup();
    useAuthStore.getState().clearAuth();
    vi.unstubAllGlobals();
  });

  it('opens a parcel from the list and goes back', async () => {
    serve(shipment());
    const phone = renderPage();

    fireEvent.click(await phone.findByRole('button', { name: 'Giao (1)' }));
    fireEvent.click(phone.getByRole('link', { name: /Trần Thị B/ }));
    expect(phone.getByRole('button', { name: 'Giao thành công' })).toBeInTheDocument();

    fireEvent.click(phone.getByRole('link', { name: 'Về danh sách đơn' }));
    expect(phone.getByRole('heading', { name: 'Đơn của tôi' })).toBeInTheDocument();
  });

  it('posts the failure reason the courier picked', async () => {
    serve(shipment());
    const phone = renderPage('/dev/shipper-simulator?shipment=ship-1');

    fireEvent.click(await phone.findByRole('button', { name: 'Giao thất bại' }));
    expect(posted).toHaveLength(0);
    fireEvent.click(phone.getByRole('button', { name: 'Sai địa chỉ giao hàng' }));

    await waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    expect(posted[0]?.url).toContain('/logistics/shipments/ship-1/status');
    expect(posted[0]?.body).toMatchObject({
      shippingStatus: 'DELIVERY_FAILED',
      failureReason: 'Sai địa chỉ giao hàng',
    });
  });

  it('warns that the third failure sends the parcel back', async () => {
    const attempt = { occurredAt: '2026-12-01T00:00:00.000Z', reason: 'Khách không nghe máy' };
    serve(
      shipment({
        deliveryAttempts: [
          { ...attempt, attemptNo: 1 },
          { ...attempt, attemptNo: 2 },
        ],
      }),
    );
    const phone = renderPage('/dev/shipper-simulator?shipment=ship-1');

    fireEvent.click(await phone.findByRole('button', { name: 'Giao thất bại' }));
    expect(phone.getByText(/Kiện sẽ tự chuyển hoàn về HTX/)).toBeInTheDocument();
  });

  it.each([
    ['AWAITING_CONFIRMATION', /Chờ gian hàng bàn giao/],
    ['PENDING_PAYMENT', /Chờ khách thanh toán/],
    ['CANCELLED', /Đơn đã hủy/],
  ])('offers no step before the shop hands over (%s)', async (subOrderStatus, note) => {
    serve(shipment({ shippingStatus: 'READY_TO_PICK', subOrderStatus }));
    const phone = renderPage('/dev/shipper-simulator?shipment=ship-1');

    expect(await phone.findByText(note)).toBeInTheDocument();
    expect(phone.queryByRole('button', { name: 'Đã lấy hàng' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /xác nhận đơn/i })).not.toBeInTheDocument();
  });

  it('still lets the courier collect a retrieval parcel from the buyer', async () => {
    serve(
      shipment({
        shippingStatus: 'READY_TO_PICK',
        direction: 'RETURN',
        subOrderStatus: 'DISPUTED',
      }),
    );
    const phone = renderPage('/dev/shipper-simulator?shipment=ship-1');

    expect(await phone.findByRole('button', { name: 'Đã lấy hàng' })).toBeInTheDocument();
  });

  it('only offers to stop a parcel whose order was cancelled', async () => {
    serve(shipment({ subOrderStatus: 'CANCELLED' }));
    const phone = renderPage('/dev/shipper-simulator?shipment=ship-1');

    fireEvent.click(await phone.findByRole('button', { name: /Dừng giao/ }));
    expect(phone.queryByRole('button', { name: 'Giao thành công' })).not.toBeInTheDocument();
    await waitFor(() => {
      expect(posted[0]?.body).toMatchObject({ shippingStatus: 'DELIVERY_FAILED' });
    });
  });

  it('shows the list when the URL names a parcel that is gone', async () => {
    serve(shipment());
    const phone = renderPage('/dev/shipper-simulator?shipment=missing');
    expect(await phone.findByRole('heading', { name: 'Đơn của tôi' })).toBeInTheDocument();
  });

  it('asks for sign-in in a popup, then loads the parcels without leaving the page', async () => {
    useAuthStore.getState().clearAuth();
    serve(shipment());
    const phone = renderPage();

    const dialog = within(screen.getByRole('dialog', { name: 'Đăng nhập simulator' }));
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByLabelText(/Email/), { target: { value: 'admin@example.com' } });
    fireEvent.change(dialog.getByLabelText(/Mật khẩu/), { target: { value: 'secret' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Đăng nhập' }));

    expect(await phone.findByRole('button', { name: 'Giao (1)' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('tells an account without access, and reopens the popup from the phone', () => {
    useAuthStore.getState().setAuth('token', makeUser(), makeSessionContext());
    serve(shipment());
    const phone = renderPage();

    expect(screen.getByText(/test@example.com không có quyền/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(phone.getByRole('button', { name: 'Đăng nhập' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
