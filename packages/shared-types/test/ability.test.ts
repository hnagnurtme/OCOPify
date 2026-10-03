import { subject } from '@casl/ability';
import { describe, expect, it } from 'vitest';

import { defineAbilityFor, defineAnonymousAbility, type UserContext } from '@repo/shared-types';

describe('CASL Ability Rules', () => {
  describe('A1: Anonymous', () => {
    it('should have no permissions', () => {
      const ability = defineAnonymousAbility();

      expect(ability.can('read', 'Product')).toBe(false);
      expect(ability.can('create', 'Order')).toBe(false);
      expect(ability.can('manage', 'all')).toBe(false);
    });
  });

  describe('A2: CUSTOMER', () => {
    const customer: UserContext = {
      id: 'customer-1',
      role: 'CUSTOMER',
    };

    it('can create VendorApplication for themselves', () => {
      const ability = defineAbilityFor(customer);

      expect(
        ability.can(
          'create',
          subject('VendorApplication', {
            id: 'app-1',
            applicantUserId: 'customer-1',
            status: 'DRAFT',
          }),
        ),
      ).toBe(true);
    });

    it('can update VendorApplication for themselves', () => {
      const ability = defineAbilityFor(customer);

      expect(
        ability.can(
          'update',
          subject('VendorApplication', {
            id: 'app-1',
            applicantUserId: 'customer-1',
            status: 'DRAFT',
          }),
        ),
      ).toBe(true);
    });

    it('cannot update VendorApplication with different applicantUserId', () => {
      const ability = defineAbilityFor(customer);

      expect(
        ability.can(
          'update',
          subject('VendorApplication', {
            id: 'app-2',
            applicantUserId: 'other-user',
            status: 'DRAFT',
          }),
        ),
      ).toBe(false);
    });

    it('can read published products', () => {
      const ability = defineAbilityFor(customer);

      expect(
        ability.can(
          'read',
          subject('Product', { id: 'prod-1', vendorId: 'vendor-1', isPublished: true }),
        ),
      ).toBe(true);
    });

    it('can create orders', () => {
      const ability = defineAbilityFor(customer);

      expect(ability.can('create', 'Order')).toBe(true);
    });
  });

  describe('A3: Vendor Owner', () => {
    const vendorOwner: UserContext = {
      id: 'user-1',
      role: 'VENDOR_ADMIN',
      vendorId: 'vendor-A',
      activeVendorId: 'vendor-A',
      activeVendorRole: 'OWNER',
    };

    it('can update Product of their vendor', () => {
      const ability = defineAbilityFor(vendorOwner);

      expect(
        ability.can(
          'update',
          subject('Product', { id: 'prod-1', vendorId: 'vendor-A', isPublished: true }),
        ),
      ).toBe(true);
    });

    it('cannot update Product of another vendor', () => {
      const ability = defineAbilityFor(vendorOwner);

      expect(
        ability.can(
          'update',
          subject('Product', { id: 'prod-2', vendorId: 'vendor-B', isPublished: true }),
        ),
      ).toBe(false);
    });

    it('can manage Orders of their vendor', () => {
      const ability = defineAbilityFor(vendorOwner);

      expect(
        ability.can(
          'manage',
          subject('Order', { id: 'order-1', vendorId: 'vendor-A', customerId: 'cust-1' }),
        ),
      ).toBe(true);
    });

    it('can manage Payouts of their vendor', () => {
      const ability = defineAbilityFor(vendorOwner);

      expect(
        ability.can('manage', subject('Payout', { id: 'payout-1', vendorId: 'vendor-A' })),
      ).toBe(true);
    });
  });

  describe('A4: Vendor STAFF or no activeVendorId', () => {
    it('STAFF role has no vendor management permissions', () => {
      const staff: UserContext = {
        id: 'user-2',
        role: 'VENDOR_STAFF',
        vendorId: 'vendor-A',
        activeVendorId: 'vendor-A',
        activeVendorRole: 'STAFF',
      };

      const ability = defineAbilityFor(staff);

      expect(
        ability.can(
          'update',
          subject('Product', { id: 'prod-1', vendorId: 'vendor-A', isPublished: true }),
        ),
      ).toBe(false);
      expect(
        ability.can(
          'manage',
          subject('Order', { id: 'order-1', vendorId: 'vendor-A', customerId: 'cust-1' }),
        ),
      ).toBe(false);
    });

    it('no activeVendorId means no vendor permissions', () => {
      const noActiveVendor: UserContext = {
        id: 'user-3',
        role: 'VENDOR_ADMIN',
        vendorId: 'vendor-A',
        activeVendorId: undefined,
        activeVendorRole: undefined,
      };

      const ability = defineAbilityFor(noActiveVendor);

      expect(
        ability.can(
          'update',
          subject('Product', { id: 'prod-1', vendorId: 'vendor-A', isPublished: true }),
        ),
      ).toBe(false);
      expect(
        ability.can(
          'manage',
          subject('Order', { id: 'order-1', vendorId: 'vendor-A', customerId: 'cust-1' }),
        ),
      ).toBe(false);
    });
  });

  describe('A5: PLATFORM_ADMIN', () => {
    const admin: UserContext = {
      id: 'admin-1',
      role: 'PLATFORM_ADMIN',
    };

    it('has manage all permissions', () => {
      const ability = defineAbilityFor(admin);

      expect(ability.can('manage', 'all')).toBe(true);
      expect(ability.can('delete', 'Product')).toBe(true);
      expect(ability.can('manage', 'User')).toBe(true);
      expect(ability.can('manage', 'Vendor')).toBe(true);
    });
  });

  describe('A6: Multiple memberships without activeVendorId', () => {
    const multiVendorUser: UserContext = {
      id: 'user-4',
      role: 'VENDOR_ADMIN',
      vendorId: 'vendor-A',
      activeVendorId: undefined,
      activeVendorRole: undefined,
      memberships: [
        { vendorId: 'vendor-A', role: 'OWNER', status: 'ACTIVE' },
        { vendorId: 'vendor-B', role: 'OWNER', status: 'ACTIVE' },
      ],
    };

    it('has no vendor permissions for any vendor', () => {
      const ability = defineAbilityFor(multiVendorUser);

      expect(
        ability.can(
          'update',
          subject('Product', { id: 'prod-1', vendorId: 'vendor-A', isPublished: true }),
        ),
      ).toBe(false);
      expect(
        ability.can(
          'update',
          subject('Product', { id: 'prod-2', vendorId: 'vendor-B', isPublished: true }),
        ),
      ).toBe(false);
      expect(
        ability.can(
          'manage',
          subject('Order', { id: 'order-1', vendorId: 'vendor-A', customerId: 'cust-1' }),
        ),
      ).toBe(false);
      expect(
        ability.can('manage', subject('Payout', { id: 'payout-1', vendorId: 'vendor-A' })),
      ).toBe(false);
    });
  });
});
