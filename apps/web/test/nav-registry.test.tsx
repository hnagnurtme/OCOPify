import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { UnderConstruction } from '@/app/components/under-construction';
import { NAV_ENTRIES, guardFor } from '@/app/navigation/nav';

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
  '/vendor/chat',
  '/vendor/ai-assistant',
  '/vendor/finance',
  '/vendor/promotions',
  '/vendor/reviews',
  '/vendor/certifications',
  '/vendor/settings',
  '/admin/products',
  '/admin/vendor-certifications',
  '/admin/vendor-applications',
  '/admin/vendors',
  '/admin/users',
  '/admin/ai-assistant',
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
});
