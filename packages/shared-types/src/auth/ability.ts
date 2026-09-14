import {
  AbilityBuilder,
  createMongoAbility,
  type ForcedSubject,
  type MongoAbility,
} from '@casl/ability';

export type Action = 'manage' | 'create' | 'read' | 'update' | 'delete';

/**
 * The attributes CASL is allowed to write conditions against.
 *
 * They exist as types only — CASL never reads a record itself, it compares
 * these fields on whatever object `subject('Product', product)` wraps. Keeping
 * them declared here is what makes `can('manage', 'Product', { vendorId })` a
 * compile error when the field name drifts.
 */
export interface SubjectShapes {
  User: { id: string; vendorId?: string };
  Vendor: { id: string; isActive: boolean };
  Product: { id: string; vendorId: string; isPublished: boolean };
  Order: { id: string; vendorId: string; customerId: string };
  Payout: { id: string; vendorId: string };
}

export type Subject = keyof SubjectShapes;

type AbilitySubject =
  | 'all'
  | {
      [K in Subject]: K | (SubjectShapes[K] & ForcedSubject<K>);
    }[Subject];

export type AppAbility = MongoAbility<[Action, AbilitySubject]>;

export const USER_ROLES = ['PLATFORM_ADMIN', 'VENDOR_ADMIN', 'VENDOR_STAFF', 'CUSTOMER'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface UserContext {
  id: string;
  role: UserRole;
  vendorId?: string | undefined;
}

/**
 * The single authorization ruleset, shared by the API and by the web/mobile
 * clients so a button is never shown for an action the server will reject.
 *
 * Caution: `ability.can('update', 'Product')` with a bare type string ignores
 * every condition below and answers `true` if any Product rule exists at all.
 * Ownership must be checked against a real record with
 * `subject('Product', product)` — see docs/03-auth-flow-va-casl-abac.md 3.1.
 */
export function defineAbilityFor(user: UserContext): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);
  // A vendor role with no vendorId is a data bug; '' matches no row, which
  // fails closed instead of matching every row.
  const vendorId = user.vendorId ?? '';

  switch (user.role) {
    case 'PLATFORM_ADMIN': {
      can('manage', 'all');
      break;
    }
    case 'VENDOR_ADMIN': {
      can('manage', 'Product', { vendorId });
      can('manage', 'Order', { vendorId });
      can('manage', 'Payout', { vendorId });
      can('read', 'Vendor', { id: vendorId });
      can('update', 'Vendor', { id: vendorId });
      can('read', 'User', { vendorId });
      break;
    }
    case 'VENDOR_STAFF': {
      can('read', 'Product', { vendorId });
      can('create', 'Product', { vendorId });
      can('update', 'Product', { vendorId });
      can('read', 'Order', { vendorId });
      break;
    }
    default: {
      // CUSTOMER. The `isPublished` condition is load-bearing: without it a
      // shopper can read every vendor's unpublished drafts.
      can('read', 'Product', { isPublished: true });
      can('read', 'Vendor', { isActive: true });
      can('create', 'Order');
      can('read', 'Order', { customerId: user.id });
      break;
    }
  }

  return build();
}

/** Ability for a caller with no session. Never leave the context null. */
export function defineAnonymousAbility(): AppAbility {
  return new AbilityBuilder<AppAbility>(createMongoAbility).build();
}
