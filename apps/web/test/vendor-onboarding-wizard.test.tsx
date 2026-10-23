import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useUploadDocument } from '@/features/vendor-onboarding/api/use-upload-document';
import { CertificationStep } from '@/features/vendor-onboarding/components/certification-step';
import { LegalStep } from '@/features/vendor-onboarding/components/legal-step';
import { StorefrontStep } from '@/features/vendor-onboarding/components/storefront-step';
import { useWizardStep } from '@/features/vendor-onboarding/hooks/use-wizard-step';
import { resetHttpClientForTests, setTokenProvider } from '@/lib/http/client';

/*
 * The three places the wizard actually breaks (plan §13 step 10): the step in
 * the URL, the jump to a missing field, and a confirm that failed after the
 * bytes already reached the bucket.
 */

function withRouter(initialRoute: string) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/vendor/apply" element={children} />
        </Routes>
      </MemoryRouter>
    );
  };
}

describe('useWizardStep', () => {
  it('reads the step from the URL, so a reload mid-form keeps the place', () => {
    const { result } = renderHook(() => useWizardStep(), {
      wrapper: withRouter('/vendor/apply?step=3'),
    });

    expect(result.current.step).toBe(3);
    expect(result.current.isFirst).toBe(false);
    expect(result.current.isLast).toBe(false);
  });

  it('falls back to step 2 for a step that does not exist', () => {
    const { result } = renderHook(() => useWizardStep(), {
      wrapper: withRouter('/vendor/apply?step=47'),
    });

    expect(result.current.step).toBe(2);
    expect(result.current.isFirst).toBe(true);
  });

  it('sends step 1 to step 2, because the account is made on /register', () => {
    const { result } = renderHook(() => useWizardStep(), {
      wrapper: withRouter('/vendor/apply?step=1'),
    });

    expect(result.current.step).toBe(2);
    expect(result.current.isFirst).toBe(true);
  });

  it('moves forward and back without running off either end', () => {
    const { result } = renderHook(() => useWizardStep(), {
      wrapper: withRouter('/vendor/apply?step=4'),
    });

    expect(result.current.isLast).toBe(true);

    act(() => {
      result.current.goNext();
    });
    expect(result.current.step).toBe(4);

    act(() => {
      result.current.goBack();
    });
    expect(result.current.step).toBe(3);
  });
});

describe('missing-item targets', () => {
  /*
   * The "còn thiếu" dialog focuses by element id, so the steps have to carry
   * fixed ids rather than the ones `useId()` generates per mount. These are the
   * ids `focusMissing` looks for; without them the link scrolls nowhere and a
   * keyboard user is left where they were.
   */
  const STOREFRONT_VALUES = {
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

  it('exposes a focusable control for each field the dialog can name', () => {
    render(
      <StorefrontStep
        values={STOREFRONT_VALUES}
        errors={{}}
        isReadOnly={false}
        application={null}
        provinces={[]}
        isLoadingProvinces={false}
        wards={{ options: [], isPending: false, isEnabled: false }}
        banks={[]}
        hasHolderMismatch={false}
        onChange={() => undefined}
        onUpload={() => undefined}
      />,
    );

    for (const id of ['hotline', 'bankAccountHolder']) {
      const element = document.getElementById(id);
      expect(element).not.toBeNull();
      element?.focus();
      expect(element).toHaveFocus();
    }
  });

  it('exposes `legalName` on step 2 and `certification` on step 3', () => {
    render(
      <LegalStep
        values={{
          entityType: 'COOPERATIVE',
          legalName: '',
          taxId: '',
          hotline: '',
          legalRepName: '',
          legalRepCccd: '',
          addressProvince: '',
          addressWard: '',
          addressDetail: '',
        }}
        errors={{}}
        isReadOnly={false}
        flaggedFields={[]}
        application={null}
        provinces={[]}
        isLoadingProvinces={false}
        wards={{ options: [], isPending: false, isEnabled: false }}
        onChange={() => undefined}
        onUpload={() => undefined}
      />,
    );
    const legalName = document.getElementById('legalName');
    expect(legalName).not.toBeNull();
    legalName?.focus();
    expect(legalName).toHaveFocus();

    render(
      <CertificationStep
        products={[]}
        documents={[]}
        onUploadDecision={() => undefined}
        draft={undefined}
        draftErrors={{}}
        isReadOnly={false}
        isSaving={false}
        onDraftChange={() => undefined}
        onStartDraft={() => undefined}
        onSaveDraft={() => undefined}
        onCancelDraft={() => undefined}
        onRemove={() => undefined}
      />,
    );
    const certification = document.getElementById('certification');
    expect(certification).not.toBeNull();
    certification?.focus();
    expect(certification).toHaveFocus();
  });
});

describe('useUploadDocument', () => {
  const APPLICATION_ID = 'app-1';

  class FakeXhr {
    static instances: FakeXhr[] = [];
    upload = { addEventListener: vi.fn() };
    status = 200;
    private listeners = new Map<string, () => void>();

    constructor() {
      FakeXhr.instances.push(this);
    }

    open = vi.fn();
    setRequestHeader = vi.fn();
    addEventListener = (event: string, handler: () => void) => {
      this.listeners.set(event, handler);
    };
    send = vi.fn(() => {
      this.listeners.get('load')?.();
    });
  }

  function makeWrapper() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    return function Wrapper({ children }: { children: React.ReactNode }) {
      return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    };
  }

  beforeEach(() => {
    FakeXhr.instances = [];
    resetHttpClientForTests();
    setTokenProvider(() => 'token');
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
  });

  function jsonResponse(body: unknown) {
    return Promise.resolve(
      new Response(JSON.stringify({ data: body }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  }

  it('retries the confirm hop alone, so the bytes are never uploaded twice', async () => {
    let confirmCalls = 0;
    let presignCalls = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        if (url.includes('/documents/presigned-url')) {
          presignCalls += 1;
          return jsonResponse({ uploadUrl: 'https://bucket.test/put', storageKey: 'key-1' });
        }
        if (url.includes('/documents/confirm')) {
          confirmCalls += 1;
          // The first confirm fails: the object is in the bucket with no row
          // pointing at it, which is exactly the state `retry` has to repair.
          if (confirmCalls === 1) {
            return Promise.resolve(
              new Response(JSON.stringify({ status: 500, title: 'Boom' }), {
                status: 500,
                headers: { 'Content-Type': 'application/problem+json' },
              }),
            );
          }
          return jsonResponse({ id: 'doc-1', fileName: 'gpkd.pdf' });
        }
        throw new Error(`Unmocked fetch call to ${url}`);
      }),
    );

    const { result } = renderHook(() => useUploadDocument(APPLICATION_ID), {
      wrapper: makeWrapper(),
    });

    const file = new File(['bytes'], 'gpkd.pdf', { type: 'application/pdf' });

    await act(async () => {
      await result.current.upload(file, 'BUSINESS_LICENSE');
    });

    await waitFor(() => {
      expect(result.current.state.status).toBe('error');
    });
    expect(result.current.state.prepared?.storageKey).toBe('key-1');

    await act(async () => {
      await result.current.retry();
    });

    await waitFor(() => {
      expect(result.current.state.status).toBe('done');
    });

    expect(confirmCalls).toBe(2);
    // The two numbers that matter: one presign, one PUT, whatever the retry did.
    expect(presignCalls).toBe(1);
    expect(FakeXhr.instances).toHaveLength(1);
  });

  it('uploads to the id it is given when the applicant had no draft yet', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => {
        urls.push(url);
        if (url.includes('/documents/presigned-url')) {
          return jsonResponse({ uploadUrl: 'https://bucket.test/put', storageKey: 'key-1' });
        }
        if (url.includes('/documents/confirm')) {
          return jsonResponse({ id: 'doc-1', fileName: 'gpkd.pdf' });
        }
        throw new Error(`Unmocked fetch call to ${url}`);
      }),
    );

    // No application when the hook was created: the draft is made on upload.
    const { result } = renderHook(() => useUploadDocument(undefined), {
      wrapper: makeWrapper(),
    });

    const file = new File(['bytes'], 'gpkd.pdf', { type: 'application/pdf' });

    await act(async () => {
      await result.current.upload(file, 'BUSINESS_LICENSE', 'new-draft');
    });

    await waitFor(() => {
      expect(result.current.state.status).toBe('done');
    });
    expect(urls.every((url) => url.includes('/vendor-applications/new-draft/'))).toBe(true);
    expect(urls).toHaveLength(2);
  });

  it('says so when there is no application to upload to, rather than doing nothing', async () => {
    const fetchMock = vi.fn(() => {
      throw new Error('no request should be made');
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useUploadDocument(undefined), {
      wrapper: makeWrapper(),
    });

    await act(async () => {
      await result.current.upload(
        new File(['bytes'], 'gpkd.pdf', { type: 'application/pdf' }),
        'BUSINESS_LICENSE',
      );
    });

    expect(result.current.state.status).toBe('error');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses a file the server would reject, before any request goes out', async () => {
    const fetchMock = vi.fn(() => {
      throw new Error('no request should be made');
    });
    vi.stubGlobal('fetch', fetchMock);

    const { result } = renderHook(() => useUploadDocument(APPLICATION_ID), {
      wrapper: makeWrapper(),
    });

    const file = new File(['bytes'], 'scan.tiff', { type: 'image/tiff' });

    await act(async () => {
      await result.current.upload(file, 'BUSINESS_LICENSE');
    });

    expect(result.current.state.status).toBe('error');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(FakeXhr.instances).toHaveLength(0);
  });
});
