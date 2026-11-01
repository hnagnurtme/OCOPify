import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { UnderConstruction } from '@/app/components/under-construction';
import { NAV_ENTRIES, guardFor, navEntryFor } from '@/app/navigation/nav';

/**
 * The registry and the router have to agree on which rows a signed-in person
 * can click. A sidebar row whose path has no route does not 404: the router's
 * catch-all sends it to the storefront, which reads as an account that lost its
 * permissions, and only somebody who holds the permission ever sees it
 * (docs/ai/decisions/0007-bon-entry-sidebar-chua-co-route.md).
 */

/** The paths `app/router.tsx` registers behind the signed-in shell. */
const REGISTERED_PATHS = [
  '/vendor/apply',
  '/vendor/apply/status',
  '/vendor',
  '/vendor/products',
  '/vendor/orders',
  '/vendor/orders/:subOrderCode',
  '/vendor/finance',
  '/vendor/promotions',
  '/vendor/reviews',
  '/vendor/certifications',
  '/vendor/settings',
  '/admin',
  '/admin/products',
  '/admin/operations',
  '/admin/operations/certifications',
  '/admin/promotions',
  '/admin/storefront',
  '/admin/reviews',
  '/admin/vendor-certifications',
  '/admin/vendor-applications',
  '/admin/vendors',
  '/admin/users',
];

describe('nav registry against the router', () => {
  it('registers a route for every row the sidebar advertises', () => {
    const advertised = NAV_ENTRIES.filter((entry) => entry.inSidebar).map((entry) => entry.path);

    expect(advertised.filter((path) => !REGISTERED_PATHS.includes(path))).toEqual([]);
  });

  it('advertises the order desk and the money screen, and guards both', () => {
    const orders = NAV_ENTRIES.find((entry) => entry.path === '/vendor/orders');
    const finance = NAV_ENTRIES.find((entry) => entry.path === '/vendor/finance');

    expect(orders?.inSidebar).toBe(true);
    expect(finance?.inSidebar).toBe(true);
    expect(guardFor('/vendor/orders')).toBeTypeOf('function');
    expect(guardFor('/vendor/finance')).toBeTypeOf('function');
    // The detail page has no row of its own and answers to the list's rule.
    expect(guardFor('/vendor/orders/SO-1')).toBeTypeOf('function');
  });

  it('asks for `manage Payout` on the money screen, which only OWNER holds', () => {
    const finance = NAV_ENTRIES.find((entry) => entry.path === '/vendor/finance');

    expect(finance?.can).toEqual({ action: 'manage', subject: 'Payout' });
    expect(finance?.requiresActiveVendor).toBe(true);
  });
});

describe('platform admin group (DR-0041)', () => {
  const adminEntries = NAV_ENTRIES.filter((entry) => entry.group === 'admin');

  it('lists the five Figma rows first, then the review queue, then the older rows', () => {
    expect(adminEntries.filter((entry) => entry.inSidebar).map((entry) => entry.path)).toEqual([
      '/admin',
      '/admin/products',
      '/admin/operations',
      '/admin/promotions',
      '/admin/storefront',
      '/admin/reviews',
      '/admin/vendor-applications',
      '/admin/vendors',
      '/admin/users',
      '/admin/vendor-certifications',
    ]);
  });

  it('asks `manage all` on every new row', () => {
    const figmaPaths = [
      '/admin',
      '/admin/products',
      '/admin/operations',
      '/admin/operations/certifications',
      '/admin/promotions',
      '/admin/storefront',
      '/admin/reviews',
    ];

    for (const path of figmaPaths) {
      expect(NAV_ENTRIES.find((entry) => entry.path === path)?.can).toEqual({
        action: 'manage',
        subject: 'all',
      });
    }
  });

  it('answers a sub-page with its own entry rather than `/admin`', () => {
    expect(navEntryFor('/admin/operations/certifications')?.labelKey).toBe(
      'adminCertificationExpiry',
    );
    expect(navEntryFor('/admin/promotions')?.labelKey).toBe('adminPromotions');
    expect(navEntryFor('/admin')?.labelKey).toBe('adminOverview');
  });
});

describe('UnderConstruction', () => {
  it('names the row it stands in for, from the registry rather than a prop', () => {
    render(
      <MemoryRouter initialEntries={['/admin/users']}>
        <Routes>
          <Route path="/admin/users" element={<UnderConstruction />} />
        </Routes>
      </MemoryRouter>,
    );

    // `nav.adminUsers`, the same key the sidebar row renders.
    expect(screen.getByText('Người dùng')).toBeInTheDocument();
    expect(screen.getByText('Phần này đang được xây dựng.')).toBeInTheDocument();
  });

  it('titles a nested admin page by its own row, not by `/admin`', () => {
    render(
      <MemoryRouter initialEntries={['/admin/operations/certifications']}>
        <Routes>
          <Route path="/admin/operations/certifications" element={<UnderConstruction />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Giám sát chứng nhận')).toBeInTheDocument();
  });
});
