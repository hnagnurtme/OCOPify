import { subject } from '@casl/ability';
import { describe, expect, it } from 'vitest';

import { defineAbilityFor, defineAnonymousAbility, type UserContext } from '@repo/shared-types';

describe('CASL Ability Definition (A1-A6)', () => {
  it('A1: defineAnonymousAbility() generates empty ability without throwing', () => {
    const ability = defineAnonymousAbility();
    expect(ability.can('read', 'Product')).toBe(false);
    expect(ability.can('manage', 'all')).toBe(false);
  });

  it('A2: PLATFORM_ADMIN has manage all permissions', () => {
    const user: UserContext = {
      id: 'admin-1',
      role: 'PLATFORM_ADMIN',
    };
    const ability = defineAbilityFor(user);
    expect(ability.can('manage', 'all')).toBe(true);
    expect(ability.can('delete', 'Product')).toBe(true);
  });

  it('A3: CUSTOMER can read published products and own orders, but cannot update products', () => {
    const user: UserContext = {
      id: 'user-1',
      role: 'CUSTOMER',
      isCustomer: true,
    };
    const ability = defineAbilityFor(user);

    const publishedProduct = subject('Product', {
      id: 'p1',
      vendorId: 'v1',
      isPublished: true,
    });
    const draftProduct = subject('Product', {
      id: 'p2',
      vendorId: 'v1',
      isPublished: false,
    });
    const ownOrder = subject('Order', {
      id: 'o1',
      vendorId: 'v1',
      customerId: 'user-1',
    });
    const otherOrder = subject('Order', {
      id: 'o2',
      vendorId: 'v1',
      customerId: 'user-2',
    });

    expect(ability.can('read', publishedProduct)).toBe(true);
    expect(ability.can('read', draftProduct)).toBe(false);
    expect(ability.can('update', publishedProduct)).toBe(false);

    expect(ability.can('create', 'Order')).toBe(true);
    expect(ability.can('read', ownOrder)).toBe(true);
    expect(ability.can('read', otherOrder)).toBe(false);
  });

  it('A4 & A5: VENDOR owner has manage rights for active vendor resources only', () => {
    const user: UserContext = {
      id: 'vendor-user-1',
      role: 'VENDOR_ADMIN',
      activeVendorId: 'v1',
      activeVendorRole: 'OWNER',
    };
    const ability = defineAbilityFor(user);

    const v1Product = subject('Product', {
      id: 'p1',
      vendorId: 'v1',
      isPublished: false,
    });
    const v2Product = subject('Product', {
      id: 'p2',
      vendorId: 'v2',
      isPublished: false,
    });

    expect(ability.can('manage', v1Product)).toBe(true);
    expect(ability.can('update', v1Product)).toBe(true);
    expect(ability.can('manage', v2Product)).toBe(false);
    expect(ability.can('update', v2Product)).toBe(false);
  });

  it('A4b: vendor ADMIN manages products and the vendor record, but no payouts', () => {
    const ability = defineAbilityFor({
      id: 'vendor-user-admin',
      role: 'CUSTOMER',
      activeVendorId: 'v1',
      activeVendorRole: 'ADMIN',
    });

    const v1Product = subject('Product', { id: 'p1', vendorId: 'v1', isPublished: false });
    const v1Payout = subject('Payout', { id: 'po1', vendorId: 'v1' });
    const v1Vendor = subject('Vendor', { id: 'v1', isActive: true });

    expect(ability.can('manage', v1Product)).toBe(true);
    expect(ability.can('update', v1Vendor)).toBe(true);
    expect(ability.can('manage', v1Payout)).toBe(false);
  });

  it('A4c: vendor STAFF manages products and orders, but not the vendor record', () => {
    const ability = defineAbilityFor({
      id: 'vendor-user-staff',
      role: 'VENDOR_STAFF',
      activeVendorId: 'v1',
      activeVendorRole: 'STAFF',
    });

    const v1Product = subject('Product', { id: 'p1', vendorId: 'v1', isPublished: false });
    const v2Product = subject('Product', { id: 'p2', vendorId: 'v2', isPublished: false });
    const v1Order = subject('Order', { id: 'o1', vendorId: 'v1', customerId: 'c1' });
    const v1Vendor = subject('Vendor', { id: 'v1', isActive: true });

    // The sidebar and `RouteGuard` ask this type-level question for `/vendor`.
    expect(ability.can('manage', 'Product')).toBe(true);
    expect(ability.can('manage', v1Product)).toBe(true);
    expect(ability.can('manage', v2Product)).toBe(false);
    expect(ability.can('manage', v1Order)).toBe(true);
    expect(ability.can('update', v1Vendor)).toBe(false);
  });

  it('A4d: a customer with no membership cannot manage products', () => {
    const ability = defineAbilityFor({ id: 'user-1', role: 'CUSTOMER', isCustomer: true });

    expect(ability.can('manage', 'Product')).toBe(false);
  });

  it('A6: User without activeVendorRole or activeVendorId gets no vendor permissions', () => {
    const userWithoutRole: UserContext = {
      id: 'vendor-user-2',
      role: 'VENDOR_ADMIN',
      activeVendorId: 'v1',
      activeVendorRole: undefined,
    };
    const abilityWithoutRole = defineAbilityFor(userWithoutRole);

    const v1Product = subject('Product', {
      id: 'p1',
      vendorId: 'v1',
      isPublished: false,
    });
    expect(abilityWithoutRole.can('manage', v1Product)).toBe(false);

    const userWithoutVendor: UserContext = {
      id: 'vendor-user-3',
      role: 'VENDOR_ADMIN',
      activeVendorId: undefined,
      activeVendorRole: 'OWNER',
    };
    const abilityWithoutVendor = defineAbilityFor(userWithoutVendor);
    expect(abilityWithoutVendor.can('manage', v1Product)).toBe(false);
  });
});

describe('Platform desks (DR-0043)', () => {
  const DESK_SUBJECTS = ['ComplianceDesk', 'FinanceDesk', 'DisputeDesk'] as const;

  const deskUser = (platformDesk: UserContext['platformDesk']): UserContext => ({
    id: 'staff-1',
    role: 'PLATFORM_ADMIN',
    platformDesk,
  });

  it('D1: a PLATFORM_ADMIN with no desk keeps manage all and every desk', () => {
    const ability = defineAbilityFor(deskUser(undefined));
    expect(ability.can('manage', 'all')).toBe(true);
    for (const desk of DESK_SUBJECTS) expect(ability.can('manage', desk)).toBe(true);
  });

  it.each([
    ['COMPLIANCE', 'ComplianceDesk'],
    ['FINANCE', 'FinanceDesk'],
    ['DISPUTE', 'DisputeDesk'],
  ] as const)('D2: desk %s holds only %s, never manage all', (desk, own) => {
    const ability = defineAbilityFor(deskUser(desk));
    expect(ability.can('manage', 'all')).toBe(false);
    for (const subjectName of DESK_SUBJECTS) {
      expect(ability.can('manage', subjectName)).toBe(subjectName === own);
    }
  });

  it('D3: desk staff get no customer defaults', () => {
    const ability = defineAbilityFor(deskUser('FINANCE'));
    expect(ability.can('create', 'Order')).toBe(false);
    expect(ability.can('create', 'VendorApplication')).toBe(false);
    expect(ability.can('update', 'Product')).toBe(false);
  });

  it('D4: compliance reviews through its desk, not as an applicant; finance and dispute only read orders', () => {
    const compliance = defineAbilityFor(deskUser('COMPLIANCE'));
    // Not `VendorApplication`: that subject is the applicant's own wizard.
    expect(compliance.can('create', 'VendorApplication')).toBe(false);
    expect(compliance.can('read', 'Order')).toBe(false);

    const finance = defineAbilityFor(deskUser('FINANCE'));
    expect(finance.can('read', 'Payout')).toBe(true);
    expect(finance.can('update', 'Payout')).toBe(false);

    const dispute = defineAbilityFor(deskUser('DISPUTE'));
    expect(dispute.can('read', 'Order')).toBe(true);
    expect(dispute.can('update', 'Order')).toBe(false);
  });

  it('D5: a gian hàng OWNER holds no desk subject', () => {
    const owner = defineAbilityFor({
      id: 'owner-1',
      role: 'VENDOR_ADMIN',
      activeVendorId: 'v1',
      activeVendorRole: 'OWNER',
    });
    for (const desk of DESK_SUBJECTS) expect(owner.can('manage', desk)).toBe(false);
  });

  it('D6: platformDesk on a non-platform role is ignored', () => {
    const customer = defineAbilityFor({ id: 'c1', role: 'CUSTOMER', platformDesk: 'FINANCE' });
    expect(customer.can('manage', 'FinanceDesk')).toBe(false);
  });
});
