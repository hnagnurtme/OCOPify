import {
  AbilityBuilder,
  createMongoAbility,
  type ForcedSubject,
  type MongoAbility,
} from '@casl/ability';

export type Action = 'manage' | 'create' | 'read' | 'update' | 'delete';

export interface SubjectShapes {
  User: { id: string; vendorId?: string };
  Vendor: { id: string; isActive?: boolean };
  Product: { id: string; vendorId: string; isPublished: boolean };
  Order: { id: string; vendorId: string; customerId: string };
  Payout: { id: string; vendorId: string };
  VendorApplication: { id: string; applicantUserId: string; status: string };
  VendorDocument: { id: string; applicationId: string; applicantUserId: string };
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

export const VENDOR_MEMBERSHIP_ROLES = ['OWNER', 'ADMIN', 'STAFF'] as const;
export type VendorMembershipRole = (typeof VENDOR_MEMBERSHIP_ROLES)[number];

export interface VendorMembershipSummary {
  vendorId: string;
  role: VendorMembershipRole;
  status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
}

export interface UserContext {
  id: string;
  role: UserRole;
  vendorId?: string | undefined;
  isCustomer?: boolean;
  activeVendorId?: string | undefined;
  activeVendorRole?: VendorMembershipRole | undefined;
  memberships?: VendorMembershipSummary[];
}

export function defineAbilityFor(user: UserContext): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);

  // 1. Quản trị viên sàn toàn quyền
  if (user.role === 'PLATFORM_ADMIN') {
    can('manage', 'all');
    return build();
  }

  // 2. Quyền Customer mặc định: Quản lý hồ sơ đăng ký vendor của chính mình
  can(['read', 'create', 'update'], 'VendorApplication', { applicantUserId: user.id });
  can(['read', 'create', 'delete'], 'VendorDocument', { applicantUserId: user.id });
  can('read', 'Product', { isPublished: true });
  can('read', 'Vendor', { isActive: true });
  can('create', 'Order');
  can('read', 'Order', { customerId: user.id });

  // 3. Quyền Vendor Owner động: Gắn với gian hàng đang thao tác (chỉ khi membership ACTIVE đã xác thực)
  const vendorId = user.activeVendorId ?? '';
  const vendorRole = user.activeVendorRole;

  if (vendorId && vendorRole === 'OWNER') {
    can('manage', 'Product', { vendorId });
    can('manage', 'Order', { vendorId });
    can('manage', 'Payout', { vendorId });
    can('read', 'Vendor', { id: vendorId });
    can('update', 'Vendor', { id: vendorId });
    can('read', 'User', { vendorId });
  }

  return build();
}

export function defineAnonymousAbility(): AppAbility {
  return new AbilityBuilder<AppAbility>(createMongoAbility).build();
}
