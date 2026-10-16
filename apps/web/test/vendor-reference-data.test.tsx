import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  useBankOptions,
  useProvinceOptions,
  useWardOptions,
} from '@/features/vendor-onboarding/api/use-reference-data';
import { StorefrontStep } from '@/features/vendor-onboarding/components/storefront-step';
import { resetHttpClientForTests } from '@/lib/http/client';

/*
 * Step 4 reads three public lists. What matters here is not that they render,
 * but that the pair of address fields cannot disagree and that the bank travels
 * as a code plus the name it had at submission (DR-0002, DR-0003).
 */

const PROVINCES = [
  { code: 'DLK', name: 'Tỉnh Đắk Lắk', regionCode: 'TAY_NGUYEN' },
  { code: 'HN', name: 'Thành phố Hà Nội', regionCode: 'DBSH' },
];

const WARDS = [
  { code: '26734', name: 'Phường Ea Tam' },
  { code: '26737', name: 'Phường Tân Lập' },
];

const BANKS = [
  {
    code: 'VCB',
    name: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
    shortName: 'Vietcombank',
  },
];

function envelope(data: unknown): Response {
  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe('reference data for step 4', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resetHttpClientForTests();

    fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/v1/provinces')) return Promise.resolve(envelope(PROVINCES));
      if (url.includes('/api/v1/wards')) return Promise.resolve(envelope(WARDS));
      if (url.includes('/api/v1/banks')) return Promise.resolve(envelope(BANKS));
      throw new Error(`Unmocked fetch call to ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('offers provinces by name and keeps their codes for the ward request', async () => {
    const { result } = renderHook(() => useProvinceOptions(), { wrapper });

    await waitFor(() => {
      expect(result.current.options).toHaveLength(2);
    });

    // The row stores names: `pickup_address_province` is text, and a courier
    // label needs the words.
    expect(result.current.options[0]).toEqual({
      value: 'Tỉnh Đắk Lắk',
      label: 'Tỉnh Đắk Lắk',
    });
    expect(result.current.codeByName.get('Tỉnh Đắk Lắk')).toBe('DLK');
  });

  it('asks for no wards until a province is chosen', () => {
    const { result } = renderHook(() => useWardOptions('', new Map()), { wrapper });

    expect(result.current.isEnabled).toBe(false);
    expect(result.current.options).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches the wards of the chosen province, by its code', async () => {
    const { result } = renderHook(
      () => useWardOptions('Tỉnh Đắk Lắk', new Map([['Tỉnh Đắk Lắk', 'DLK']])),
      { wrapper },
    );

    await waitFor(() => {
      expect(result.current.options).toHaveLength(2);
    });

    expect(result.current.isEnabled).toBe(true);
    const [url] = (fetchMock.mock.calls[0] ?? []) as [string | undefined];
    expect(url).toContain('provinceCode=DLK');
  });

  it('maps a bank name to its code, so the form can send both', async () => {
    const { result } = renderHook(() => useBankOptions(), { wrapper });

    await waitFor(() => {
      expect(result.current.options).toHaveLength(1);
    });

    // The option's value is the registered name, which is what `bank_name`
    // stores; the code travels separately.
    expect(result.current.options[0]?.value).toBe(BANKS[0]?.name);
    expect(result.current.codeByName.get(BANKS[0]?.name ?? '')).toBe('VCB');
  });
});

describe('StorefrontStep address pair', () => {
  const VALUES = {
    brandName: '',
    hotline: '',
    hotlineZaloEnabled: false,
    pickupAddressProvince: '',
    pickupAddressWard: '',
    pickupAddressDetail: '',
    bankCode: '',
    bankName: '',
    bankAccountNumber: '',
    bankAccountHolder: '',
  };

  it('disables the ward control until a province is chosen, and says why', () => {
    render(
      <StorefrontStep
        values={VALUES}
        errors={{}}
        isReadOnly={false}
        application={null}
        provinces={[{ value: 'Tỉnh Đắk Lắk', label: 'Tỉnh Đắk Lắk' }]}
        isLoadingProvinces={false}
        wards={{ options: [], isPending: false, isEnabled: false }}
        banks={[]}
        hasHolderMismatch={false}
        onChange={() => undefined}
        onUpload={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Phường/Xã')).toBeDisabled();
    expect(screen.getByText('Chọn tỉnh/thành trước')).toBeInTheDocument();
  });

  it('offers the wards once the province is set', () => {
    render(
      <StorefrontStep
        values={{ ...VALUES, pickupAddressProvince: 'Tỉnh Đắk Lắk' }}
        errors={{}}
        isReadOnly={false}
        application={null}
        provinces={[{ value: 'Tỉnh Đắk Lắk', label: 'Tỉnh Đắk Lắk' }]}
        isLoadingProvinces={false}
        wards={{
          options: WARDS.map((ward) => ({ value: ward.name, label: ward.name })),
          isPending: false,
          isEnabled: true,
        }}
        banks={[]}
        hasHolderMismatch={false}
        onChange={() => undefined}
        onUpload={() => undefined}
      />,
    );

    const ward = screen.getByLabelText('Phường/Xã');
    expect(ward).toBeEnabled();
    expect(screen.getByRole('option', { name: 'Phường Ea Tam' })).toBeInTheDocument();
  });
});
