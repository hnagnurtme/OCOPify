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
  /*
   * The three platform desks (DR-0043). Nobody outside platform staff holds
   * them, so a type-level check on them is safe for nav and controllers — unlike
   * `Payout` or `Order`, which every gian hàng OWNER or member also holds.
   */
  ComplianceDesk: Record<string, never>;
  FinanceDesk: Record<string, never>;
  DisputeDesk: Record<string, never>;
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

/**
 * Which desk a `PLATFORM_ADMIN` works at (`users.platform_desk`, DR-0043).
 * Absent means the full platform admin, who keeps `manage all`.
 */
export const PLATFORM_DESKS = ['COMPLIANCE', 'FINANCE', 'DISPUTE'] as const;
export type PlatformDesk = (typeof PLATFORM_DESKS)[number];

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
  /** Only read when `role` is `PLATFORM_ADMIN`; see `PlatformDesk`. */
  platformDesk?: PlatformDesk | undefined;
}

export function defineAbilityFor(user: UserContext): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);

  // 1. Nhân sự sàn: không có bàn là quản trị tổng (toàn quyền), có bàn thì chỉ giữ quyền của bàn đó.
  //    Nhân sự một bàn không nhận quyền customer mặc định bên dưới (DR-0043).
  if (user.role === 'PLATFORM_ADMIN') {
    switch (user.platformDesk) {
      case undefined:
        can('manage', 'all');
        break;
      case 'COMPLIANCE':
        can('manage', 'ComplianceDesk');
        can('manage', 'VendorApplication');
        can('read', 'Vendor');
        can('read', 'Product');
        break;
      case 'FINANCE':
        can('manage', 'FinanceDesk');
        can('read', 'Order');
        can('read', 'Vendor');
        can('read', 'Payout');
        break;
      case 'DISPUTE':
        can('manage', 'DisputeDesk');
        can('read', 'Order');
        can('read', 'Vendor');
        break;
    }
    return build();
  }

  // 2. Quyền Customer mặc định: Quản lý hồ sơ đăng ký vendor của chính mình
  can(['read', 'create', 'update'], 'VendorApplication', { applicantUserId: user.id });
  can(['read', 'create', 'delete'], 'VendorDocument', { applicantUserId: user.id });
  can('read', 'Product', { isPublished: true });
  can('read', 'Vendor', { isActive: true });
  can('create', 'Order');
  can('read', 'Order', { customerId: user.id });

  // 3. Quyền thành viên gian hàng động: gắn với gian hàng đang thao tác (chỉ khi membership ACTIVE đã xác thực)
  const vendorId = user.activeVendorId ?? '';
  const vendorRole = user.activeVendorRole;

  if (vendorId && vendorRole !== undefined) {
    /*
     * Hàng và đơn là việc hằng ngày của gian hàng, nên mọi thành viên ACTIVE
     * đều nắm — khoá STAFF khỏi đây là khoá họ khỏi chính công việc của họ.
     * Chỉ dừng ở đó: bản ghi gian hàng và dòng tiền là của OWNER và ADMIN.
     */
    can('manage', 'Product', { vendorId });
    can('manage', 'Order', { vendorId });
    can('read', 'Vendor', { id: vendorId });
    can('read', 'User', { vendorId });

    if (vendorRole === 'OWNER' || vendorRole === 'ADMIN') {
      can('update', 'Vendor', { id: vendorId });
    }

    if (vendorRole === 'OWNER') {
      can('manage', 'Payout', { vendorId });
    }
  }

  return build();
}

export function defineAnonymousAbility(): AppAbility {
  return new AbilityBuilder<AppAbility>(createMongoAbility).build();
}
