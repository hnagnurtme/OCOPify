import type { Page, Route } from '@playwright/test';

/**
 * The API, stubbed at the network boundary.
 *
 * Each scenario declares the replies it needs, including the `PUT` to the
 * object store, so the whole three-hop upload can be driven from here — which
 * is the only way to fail hop 3 on purpose and watch what the retry does
 * (docs/ai/decisions/0009-e2e-smoke-chan-api-o-tang-mang.md).
 */

/*
 * Every stub matches on the path and ignores the origin. `lib/http/client.ts`
 * prefixes `VITE_API_URL`, while `lib/http/refresh.ts` fetches a relative path
 * from the page's own origin — matching one origin would have left the session
 * unstubbed and every scenario on the login page.
 */

/** `TransformInterceptor` wraps every successful body in `{ data }`. */
function envelope(data: unknown): string {
  return JSON.stringify({ data });
}

/** RFC 9457, the shape `ApiError` parses. */
function problem(status: number, code: string, detail: string): string {
  return JSON.stringify({
    type: `https://api.ocopify.vn/errors/${code}`,
    title: code,
    status,
    detail,
    code,
  });
}

export const APPLICANT = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'htx@example.test',
  fullName: 'Nguyễn Văn A',
  role: 'CUSTOMER' as const,
};

export const APPLICATION_ID = '22222222-2222-2222-2222-222222222222';

export interface ApplicationOverrides {
  status?: string;
  requestedChanges?: { fields?: string[]; documents?: string[] } | null;
  needInfoMessage?: string | null;
  products?: unknown[];
  documents?: unknown[];
}

/** A draft application, shaped as `GET /vendor-applications/me` returns one. */
export function application(overrides: ApplicationOverrides = {}): Record<string, unknown> {
  return {
    id: APPLICATION_ID,
    applicantUserId: APPLICANT.id,
    status: overrides.status ?? 'DRAFT',
    entityType: 'COOPERATIVE',
    legalName: 'HTX Nông sản Ea Tam',
    brandName: 'Ea Tam OCOP',
    taxId: '0101234567-001',
    hotline: '0912345678',
    hotlineZaloEnabled: true,
    legalRepName: 'Nguyễn Văn A',
    legalRepCccd: '040099****56',
    addressProvince: 'Tỉnh Đắk Lắk',
    addressDistrict: '',
    addressWard: 'Phường Ea Tam',
    addressDetail: '12 Lê Duẩn',
    pickupAddressProvince: 'Tỉnh Đắk Lắk',
    pickupAddressWard: 'Phường Ea Tam',
    pickupAddressDetail: 'Kho số 2',
    bankCode: 'VCB',
    bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
    bankAccountNumber: null,
    bankAccountHolder: 'NGUYEN VAN A',
    submittedAt: null,
    reviewDueAt: null,
    reviewedAt: null,
    rejectionReason: null,
    needInfoMessage: overrides.needInfoMessage ?? null,
    requestedChanges: overrides.requestedChanges ?? null,
    approvedVendorId: null,
    createdAt: '2026-10-16T02:00:00.000Z',
    updatedAt: '2026-10-16T02:00:00.000Z',
    /*
     * One certificate by default. `missingEntries` treats a row with no product
     * as incomplete and opens the "còn thiếu" dialog instead of submitting, so
     * a scenario about submitting needs a complete row.
     */
    products: overrides.products ?? [
      {
        id: '44444444-4444-4444-4444-444444444444',
        productName: 'Cà phê Robusta Ea Tam',
        starRating: 4,
        issuedDate: '2026-01-15',
        expiresAt: '2029-01-15',
        certificateNumber: '',
        issuingAuthority: '',
      },
    ],
    documents: overrides.documents ?? [],
  };
}

/** Signs the browser in by answering the refresh the app makes on boot. */
export async function stubSession(page: Page): Promise<void> {
  await page.route('**/api/v1/auth/refresh', (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: envelope({
        accessToken: 'e2e-access-token',
        user: APPLICANT,
        // An applicant holds no vendor yet, which is what lets the wizard open.
        context: { userId: APPLICANT.id, activeVendorId: null, memberships: [] },
        csrfToken: 'e2e-csrf',
      }),
    }),
  );

  await page.route('**/api/v1/auth/me', (route: Route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: envelope(APPLICANT) }),
  );
}

/** The public reference lists step 4 reads. */
export async function stubReferenceData(page: Page): Promise<void> {
  await page.route('**/api/v1/provinces**', (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: envelope([{ code: 'DLK', name: 'Tỉnh Đắk Lắk', regionCode: 'TAY_NGUYEN' }]),
    }),
  );

  await page.route('**/api/v1/wards**', (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: envelope([{ code: '26734', name: 'Phường Ea Tam' }]),
    }),
  );

  await page.route('**/api/v1/banks**', (route: Route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: envelope([
        {
          code: 'VCB',
          name: 'Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)',
          shortName: 'Vietcombank',
        },
      ]),
    }),
  );
}

/** `GET /vendor-applications/me`, answering with whatever the scenario set. */
export async function stubMyApplication(
  page: Page,
  read: () => Record<string, unknown> | null,
): Promise<void> {
  await page.route('**/api/v1/vendor-applications/me', (route: Route) => {
    const current = read();

    if (current === null) {
      return route.fulfill({
        status: 404,
        contentType: 'application/problem+json',
        body: problem(404, 'NOT_FOUND', 'Chưa có hồ sơ'),
      });
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: envelope(current),
    });
  });
}

export { envelope, problem };
