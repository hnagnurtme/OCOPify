import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';

import { AbilityProvider, useAuthStore } from '@/entities/session';
import { setTokenProvider } from '@/lib/http/client';
import { ToastProvider } from '@/shared/ui';

import { makeUser, makeVendorContext } from './fixtures/auth';

/*
 * Shared scaffolding for the `/vendor/products` tests. It lives beside them
 * rather than inside one of them because both files need the same four
 * providers and the same response shapes, and two copies of a fixture are two
 * places for the envelope shape to drift from the contract.
 */

export const VENDOR_ID = 'vendor-a';

export interface VariantFixture {
  id: string;
  sku: string;
  name: string;
  priceMinor: number;
  stockQuantity: number;
  isDefault: boolean;
  isActive: boolean;
  packagingSpec: string | null;
}

export interface ProductFixture {
  id: string;
  name: string;
  slug: string;
  status: string;
  defaultVariant: VariantFixture | null;
  ocopStarRating: number | null;
  /** The album's first picture, `null` for a product with no photo yet. */
  primaryImageUrl: string | null;
  /** The detail album; empty for a product whose photos are not uploaded. */
  imageUrls: readonly string[];
  /** The category the product sits in; defaults to the one the reference stub lists. */
  categoryId?: string;
  /** Review state of each album photo, in album order (DR-0055 §2). */
  imageStatuses?: readonly string[];
  /** State of the certificate; defaults to the verified, current one. */
  certificateStatus?: string;
  certificateIsCurrent?: boolean;
  /** The scan behind the current certificate; `undefined` means no certificate. */
  certificateUrl?: string | null;
  /** The platform's refusal (Q37); `undefined` means the product carries none. */
  rejection?: RejectionFixture | null;
}

export interface RejectionFixture {
  reasonCodes: readonly string[];
  note: string | null;
  rejectedAt: string;
}

export function makeVariant(overrides: Partial<VariantFixture> = {}): VariantFixture {
  return {
    id: 'variant-1',
    sku: 'OCOP-TRA-200',
    name: 'Túi 200 g',
    priceMinor: 350_000,
    stockQuantity: 128,
    isDefault: true,
    isActive: true,
    packagingSpec: 'Túi 200 g',
    ...overrides,
  };
}

export function makeProduct(overrides: Partial<ProductFixture> = {}): ProductFixture {
  return {
    id: 'product-1',
    name: 'Trà xanh Shan Tuyết cổ thụ',
    slug: 'tra-xanh-shan-tuyet-co-thu',
    status: 'PUBLISHED',
    defaultVariant: makeVariant(),
    ocopStarRating: 5,
    primaryImageUrl: null,
    imageUrls: [],
    ...overrides,
  };
}

function variantPayload(variant: VariantFixture) {
  return {
    ...variant,
    currencyCode: 'VND',
    netWeightGrams: 200,
    grossWeightGrams: 240,
    lengthCm: 20,
    widthCm: 12,
    heightCm: 8,
    shelfLifeDays: 365,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-10-01T00:00:00.000Z',
  };
}

/** The list envelope: `meta` beside `data`, stats inside `meta`. */
export function listEnvelope(products: readonly ProductFixture[]): Record<string, unknown> {
  return {
    data: products.map((product) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      summary: null,
      status: product.status,
      categoryId: 'category-1',
      originProvinceId: 'province-1',
      ocopStarRating: product.ocopStarRating,
      certificationExpiresAt: null,
      availableStock: product.defaultVariant?.stockQuantity ?? 0,
      minPriceMinor: product.defaultVariant?.priceMinor ?? null,
      variantCount: product.defaultVariant === null ? 0 : 1,
      defaultVariant:
        product.defaultVariant === null ? null : variantPayload(product.defaultVariant),
      primaryImage:
        product.primaryImageUrl === null
          ? null
          : { url: product.primaryImageUrl, altText: '', width: 800, height: 800 },
      publishedAt: product.status === 'PUBLISHED' ? '2026-09-01T00:00:00.000Z' : null,
      rejection: product.rejection ?? null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
    })),
    meta: {
      page: 1,
      limit: 20,
      total: products.length,
      totalPages: products.length === 0 ? 0 : 1,
      stats: { sellingSkuCount: 48, lowStockCount: 5, outOfStockCount: 3 },
    },
  };
}

export function detailEnvelope(product: ProductFixture): Record<string, unknown> {
  return {
    data: {
      id: product.id,
      vendorId: VENDOR_ID,
      categoryId: product.categoryId ?? 'category-1',
      originProvinceId: 'province-1',
      name: product.name,
      slug: product.slug,
      summary: 'Trà cổ thụ Suối Giàng',
      description: null,
      status: product.status,
      publishedAt: product.status === 'PUBLISHED' ? '2026-09-01T00:00:00.000Z' : null,
      isFeatured: false,
      featuredSortOrder: 0,
      vendor: { id: VENDOR_ID, slug: 'htx-tra-suoi-giang', displayName: 'HTX Trà Suối Giàng' },
      category: { id: 'category-1', name: 'Trà', slug: 'tra' },
      originProvince: { id: 'province-1', code: '15', name: 'Yên Bái' },
      variants: product.defaultVariant === null ? [] : [variantPayload(product.defaultVariant)],
      images: product.imageUrls.map((url, index) => ({
        id: `image-${String(index + 1)}`,
        assetId: `asset-${String(index + 1)}`,
        altText: null,
        sortOrder: index,
        status: product.imageStatuses?.[index] ?? 'PUBLISHED',
        image: { url, altText: product.name, width: 800, height: 800 },
      })),
      certifications:
        product.certificateUrl === undefined
          ? []
          : [
              {
                id: 'certification-1',
                starRating: 5,
                certificateNumber: '148/QĐ-UBND',
                issuingAuthority: 'UBND tỉnh Yên Bái',
                issuedAt: '2025-06-15T00:00:00.000Z',
                expiresAt: '2099-06-15T00:00:00.000Z',
                documentAssetId: 'asset-cert',
                documentUrl: product.certificateUrl,
                status: product.certificateStatus ?? 'VERIFIED',
                isCurrent: product.certificateIsCurrent ?? true,
                verifiedByUserId: null,
                verifiedAt: '2025-07-01T00:00:00.000Z',
                createdAt: '2025-06-15T00:00:00.000Z',
              },
            ],
      rejection: product.rejection ?? null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-10-01T00:00:00.000Z',
    },
  };
}

export function emptyCertifications(): Record<string, unknown> {
  return { data: [], meta: { page: 1, limit: 100, total: 0, totalPages: 0 } };
}

/** One fetch call as `vi.fn` records it, so a test need not re-narrow it. */
export type FetchCall = [string, RequestInit | undefined];

/** The JSON a request carried, without a cast at every assertion. */
export function jsonBody(init: RequestInit | undefined): Record<string, unknown> {
  return typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function problemJson(status: number, detail: string): Response {
  return new Response(
    JSON.stringify({ status, title: 'Conflict', detail, code: 'CONFLICT', traceId: 't' }),
    { status, headers: { 'Content-Type': 'application/problem+json' } },
  );
}

/** Prints the current location, so a test can read the URL it wrote. */
export function LocationProbe(): ReactElement {
  const location = useLocation();
  return (
    <>
      <output data-testid="search">{location.search}</output>
      <output data-testid="pathname">{location.pathname}</output>
    </>
  );
}

export function signInAsVendorOwner(): void {
  setTokenProvider(() => 'token');
  useAuthStore.setState({
    status: 'authenticated',
    accessToken: 'token',
    user: makeUser({ id: 'user-1', role: 'VENDOR_ADMIN', vendorId: VENDOR_ID }),
    sessionContext: makeVendorContext(VENDOR_ID),
  });
}

export function renderWithProviders(ui: ReactNode, route = '/vendor/products'): RenderResult {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <AbilityProvider>
          <ToastProvider>
            {ui}
            <LocationProbe />
          </ToastProvider>
        </AbilityProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
