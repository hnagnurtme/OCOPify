import {
  Activity,
  BadgeCheck,
  Bot,
  CalendarClock,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  Landmark,
  MessageSquare,
  MessageSquareHeart,
  MonitorSmartphone,
  Package,
  PackageX,
  ReceiptText,
  Scale,
  Truck,
  Undo2,
  Wallet,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  TicketPercent,
  Users,
  type LucideIcon,
} from 'lucide-react';

import type { Action, AppAbility, Subject } from '@repo/shared-types';

/**
 * The one registry of signed-in routes.
 *
 * Both the sidebar and `RouteGuard` read it, so a page cannot be reachable by
 * URL while hidden from the menu, or listed in the menu and then refused on
 * arrival. Writing the guard predicate inline in the router is how those two
 * drift apart.
 *
 * Permission is expressed as an ability question, never as a role name: a user
 * is a gian hàng owner because they hold an ACTIVE membership, which the role
 * column does not say (`CUSTOMER` is the role of every applicant who was just
 * approved, until their next login).
 */

export interface NavRequirement {
  action: Action;
  /**
   * `'all'` is in the union because of the trap `docs/rules/07-security.md` §B2
   * names: a CASL check at type level ignores conditions, so
   * `{ action: 'manage', subject: 'Product' }` is answered `true` by every
   * ACTIVE member of any gian hàng — they hold `manage Product { vendorId }`.
   * A platform-only row therefore cannot be expressed with a domain subject at
   * all; `manage all` is the one question only `PLATFORM_ADMIN` satisfies, and
   * `AbilitySubject` already accepts it, so no cast is needed anywhere
   * (DR-0018).
   */
  subject: Subject | 'all';
}

export interface NavEntry {
  /** Path as registered in the router. No trailing slash. */
  path: string;
  /** Key in the `nav` i18n namespace, so a typo is a build error. */
  labelKey: string;
  icon: LucideIcon;
  can: NavRequirement;
  /**
   * Shown in the sidebar. A route can be guarded without being advertised —
   * `/vendor/apply/status` is reached from a link in an email, not from a menu.
   */
  inSidebar: boolean;
  /** Sidebar grouping. Entries with the same group render under one heading. */
  group?: 'storefront' | 'vendor' | 'admin' | 'compliance' | 'finance' | 'dispute';
  /*
   * The page acts on one gian hàng, so it needs a session bound to one. An
   * ability cannot say this: `PLATFORM_ADMIN` holds `manage all`, which answers
   * yes to every question on this registry, and the vendor endpoints still
   * refuse it — they read `activeVendorId` from the session and there is none,
   * so the API returns 403 "Phiên làm việc chưa gắn với gian hàng nào". Without
   * this flag the sidebar offers a platform admin three rows that cannot load.
   */
  requiresActiveVendor?: boolean;
}

export const NAV_ENTRIES: readonly NavEntry[] = [
  /* ── Applicant: the onboarding wizard ─────────────────────────────────── */
  {
    path: '/vendor/apply',
    labelKey: 'vendorApply',
    icon: FileText,
    can: { action: 'create', subject: 'VendorApplication' },
    inSidebar: false,
  },
  {
    path: '/vendor/apply/status',
    labelKey: 'vendorApplyStatus',
    icon: ClipboardCheck,
    can: { action: 'read', subject: 'VendorApplication' },
    inSidebar: false,
  },

  /* ── Gian hàng ────────────────────────────────────────────────────────── */
  {
    path: '/vendor',
    labelKey: 'vendorDashboard',
    icon: LayoutDashboard,
    /*
     * `manage Product`, not any check on `Vendor`: every signed-in customer may
     * `read` an active vendor — that is how the storefront works — and a CASL
     * type-level check ignores conditions, so `read Vendor` would put the gian
     * hàng dashboard in every customer's menu. `update Vendor` swings the other
     * way and hides the dashboard from STAFF, who are the people working in it.
     * Managing products is held by every ACTIVE member and by no customer.
     */
    can: { action: 'manage', subject: 'Product' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },
  {
    path: '/vendor/orders',
    labelKey: 'vendorOrders',
    icon: ShoppingBag,
    // Daily work of the shop, so every ACTIVE member holds it, STAFF included.
    can: { action: 'manage', subject: 'Order' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },
  {
    path: '/vendor/chat',
    labelKey: 'vendorChat',
    icon: MessageSquare,
    // Answering customers is daily shop work, so every active member holds it.
    can: { action: 'manage', subject: 'Product' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },
  {
    path: '/vendor/ai-assistant',
    labelKey: 'vendorAiAssistant',
    icon: Bot,
    // AI Business Strategist is daily shop work, so every active member holds it.
    can: { action: 'manage', subject: 'Product' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },
  {
    path: '/vendor/products',
    labelKey: 'vendorProducts',
    icon: Package,
    can: { action: 'manage', subject: 'Product' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },
  {
    path: '/vendor/finance',
    labelKey: 'vendorFinance',
    icon: Landmark,
    /*
     * `manage Payout` is held by OWNER alone (`ability.ts:88-90`), and the
     * type-level check is enough here precisely because nobody else holds the
     * ability at all — unlike `manage Product`, which every member holds and
     * whose `{ vendorId }` condition CASL would drop (DR-0018, DR-0038).
     */
    can: { action: 'manage', subject: 'Payout' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },

  {
    path: '/vendor/promotions',
    labelKey: 'vendorPromotions',
    icon: Tag,
    /*
     * `update Vendor`, the ability `ability.ts:84-86` gives to OWNER and ADMIN
     * only: a voucher commits the cooperative's money, so it sits with the
     * shop record rather than with daily product work (DR-0024 Q21).
     */
    can: { action: 'update', subject: 'Vendor' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },
  {
    path: '/vendor/reviews',
    labelKey: 'vendorReviews',
    icon: MessageSquareHeart,
    // Answering a customer is daily work, so STAFF holds it too.
    can: { action: 'manage', subject: 'Product' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },
  {
    path: '/vendor/certifications',
    labelKey: 'vendorCertifications',
    icon: BadgeCheck,
    can: { action: 'update', subject: 'Vendor' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },
  {
    path: '/vendor/settings',
    labelKey: 'vendorSettings',
    icon: Store,
    /*
     * `read Vendor` is held by every signed-in shopper — that is how the
     * storefront works — so `requiresActiveVendor` is what actually keeps this
     * row out of a customer's sidebar. Asking `update Vendor` instead would
     * hide the page from STAFF, who have to be able to look the hotline up.
     */
    can: { action: 'read', subject: 'Vendor' },
    inSidebar: true,
    group: 'vendor',
    requiresActiveVendor: true,
  },

  /* ── Quản trị sàn ─────────────────────────────────────────────────────── */
  /*
   * The five rows of the Figma admin sidebar (`181:1398`) come first, then the
   * review queue Figma draws outside it, then the rows that predate the design
   * (DR-0041). Every one asks `manage all`: a domain subject would be answered
   * yes by every chairperson of every HTX (DR-0018).
   */
  {
    path: '/admin',
    labelKey: 'adminOverview',
    icon: LayoutDashboard,
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },
  {
    path: '/admin/products',
    labelKey: 'adminProducts',
    icon: Package,
    /*
     * `manage all`, not `manage Product`: this is the platform's moderation
     * queue over every shop's catalogue, and the only ability that holds it is
     * `PLATFORM_ADMIN`'s. Asking about `Product` instead would offer the row to
     * every chairperson of every HTX, because CASL drops the `{ vendorId }`
     * condition when the question names only a type (DR-0016, DR-0018).
     *
     * No `requiresActiveVendor`: the whole point is a session bound to no shop.
     */
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },
  {
    path: '/admin/operations',
    labelKey: 'adminOperations',
    icon: Activity,
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },
  {
    // Reached from "Kiểm soát vận hành" and from the overview, not the menu:
    // Figma files it under that page's eyebrow (DR-0041).
    path: '/admin/operations/certifications',
    labelKey: 'adminCertificationExpiry',
    icon: CalendarClock,
    can: { action: 'manage', subject: 'all' },
    inSidebar: false,
    group: 'admin',
  },
  {
    path: '/admin/promotions',
    labelKey: 'adminPromotions',
    icon: TicketPercent,
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },
  {
    path: '/admin/storefront',
    labelKey: 'adminStorefront',
    icon: MonitorSmartphone,
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },
  {
    path: '/admin/reviews',
    labelKey: 'adminReviews',
    icon: MessageSquareHeart,
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },
  {
    path: '/admin/vendors',
    labelKey: 'adminVendors',
    icon: Store,
    // `manage all`, as every admin row: a domain subject is a type-level
    // question CASL may answer yes to for a cooperative's own staff (DR-0018).
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },
  {
    path: '/admin/users',
    labelKey: 'adminUsers',
    icon: Users,
    // `manage all`, as every admin row: a domain subject is a type-level
    // question CASL may answer yes to for a cooperative's own staff (DR-0018).
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },

  /* ── Bàn nhân sự sàn (DR-0043, plan/10) ───────────────────────────────── */
  /*
   * One group per desk, in the order of each Figma sidebar (`181:1395`,
   * `181:1396`, `181:1397`). Each row asks its desk subject, which only that
   * desk and the full admin (through `manage all`) hold — never a gian hàng
   * member, so the type-level check is safe (DR-0018).
   */
  {
    path: '/compliance',
    labelKey: 'complianceOverview',
    icon: LayoutDashboard,
    can: { action: 'manage', subject: 'ComplianceDesk' },
    inSidebar: true,
    group: 'compliance',
  },
  {
    path: '/compliance/applications',
    labelKey: 'complianceApplications',
    icon: ClipboardCheck,
    can: { action: 'manage', subject: 'ComplianceDesk' },
    inSidebar: true,
    group: 'compliance',
  },
  {
    path: '/compliance/certifications',
    labelKey: 'complianceCertifications',
    icon: ShieldCheck,
    can: { action: 'manage', subject: 'ComplianceDesk' },
    inSidebar: true,
    group: 'compliance',
  },
  {
    // Consolidated as the `facility` tab under `/compliance/certifications`
    // (DR-0062). Kept in the registry with `inSidebar: false` so `RouteGuard`
    // still enforces `ComplianceDesk` before redirecting legacy bookmarks.
    path: '/compliance/vendor-certifications',
    labelKey: 'complianceVendorCertifications',
    icon: BadgeCheck,
    can: { action: 'manage', subject: 'ComplianceDesk' },
    inSidebar: false,
    group: 'compliance',
  },
  {
    path: '/finance',
    labelKey: 'financeOverview',
    icon: LayoutDashboard,
    can: { action: 'manage', subject: 'FinanceDesk' },
    inSidebar: true,
    group: 'finance',
  },
  {
    path: '/finance/escrow',
    labelKey: 'financeEscrow',
    icon: Landmark,
    can: { action: 'manage', subject: 'FinanceDesk' },
    inSidebar: true,
    group: 'finance',
  },
  {
    path: '/finance/reconciliation',
    labelKey: 'financeReconciliation',
    icon: Truck,
    can: { action: 'manage', subject: 'FinanceDesk' },
    inSidebar: true,
    group: 'finance',
  },
  {
    path: '/finance/payouts',
    labelKey: 'financePayouts',
    icon: Wallet,
    can: { action: 'manage', subject: 'FinanceDesk' },
    inSidebar: true,
    group: 'finance',
  },
  {
    path: '/finance/refunds',
    labelKey: 'financeRefunds',
    icon: Undo2,
    can: { action: 'manage', subject: 'FinanceDesk' },
    inSidebar: true,
    group: 'finance',
  },
  {
    path: '/finance/tax',
    labelKey: 'financeTax',
    icon: ReceiptText,
    can: { action: 'manage', subject: 'FinanceDesk' },
    inSidebar: true,
    group: 'finance',
  },
  {
    path: '/disputes',
    labelKey: 'disputeOverview',
    icon: LayoutDashboard,
    can: { action: 'manage', subject: 'DisputeDesk' },
    inSidebar: true,
    group: 'dispute',
  },
  {
    path: '/disputes/cases',
    labelKey: 'disputeCases',
    icon: Scale,
    can: { action: 'manage', subject: 'DisputeDesk' },
    inSidebar: true,
    group: 'dispute',
  },
  {
    path: '/disputes/returns',
    labelKey: 'disputeReturns',
    icon: PackageX,
    can: { action: 'manage', subject: 'DisputeDesk' },
    inSidebar: true,
    group: 'dispute',
  },
  {
    path: '/admin/ai-assistant',
    labelKey: 'adminAiAssistant',
    icon: Bot,
    // Platform Admin Copilot over the whole platform.
    can: { action: 'manage', subject: 'all' },
    inSidebar: true,
    group: 'admin',
  },
];

/**
 * Can this ability open that path?
 *
 * The longest matching prefix wins, so `/vendor/apply/status` is answered by
 * its own entry rather than by `/vendor`. An unregistered path returns
 * `undefined` and the caller decides — `RouteGuard` treats that as "signed in
 * is enough", because a route nobody registered has no stated requirement and
 * guessing one would lock out a page by omission.
 */
export function navRequirementFor(path: string): NavRequirement | undefined {
  const matches = NAV_ENTRIES.filter(
    (entry) => path === entry.path || path.startsWith(`${entry.path}/`),
  ).sort((a, b) => b.path.length - a.path.length);

  return matches[0]?.can;
}

/** The registry entry that answers for a path, longest match first. */
export function navEntryFor(path: string): NavEntry | undefined {
  const matches = NAV_ENTRIES.filter(
    (entry) => path === entry.path || path.startsWith(`${entry.path}/`),
  ).sort((a, b) => b.path.length - a.path.length);

  return matches[0];
}

/**
 * What the viewer brings besides an ability. Only one field today, and it is
 * the one an ability cannot express: whether this session is acting as a
 * member of one gian hàng.
 */
export interface NavViewer {
  hasActiveVendor: boolean;
}

function isReachable(entry: NavEntry, ability: AppAbility, viewer: NavViewer): boolean {
  if (entry.requiresActiveVendor === true && !viewer.hasActiveVendor) return false;

  return ability.can(entry.can.action, entry.can.subject);
}

export function guardFor(
  path: string,
): ((ability: AppAbility, viewer: NavViewer) => boolean) | undefined {
  const entry = navEntryFor(path);
  if (entry === undefined) return undefined;

  return (ability, viewer) => isReachable(entry, ability, viewer);
}

/** The entries one viewer may see, in registry order, for the sidebar. */
export function visibleNavEntries(ability: AppAbility, viewer: NavViewer): NavEntry[] {
  return NAV_ENTRIES.filter((entry) => entry.inSidebar && isReachable(entry, ability, viewer));
}
