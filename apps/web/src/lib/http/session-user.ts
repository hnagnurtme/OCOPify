/**
 * The signed-in user as every auth response carries them.
 *
 * It lives in `lib/http` rather than `entities/session` because `refresh.ts`
 * needs it and `lib` may not import `entities` (rule 04 §A1). `entities/session`
 * re-exports it as `PublicUser`, so there is still one shape.
 */
export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: 'PLATFORM_ADMIN' | 'VENDOR_ADMIN' | 'VENDOR_STAFF' | 'CUSTOMER';
  vendorId?: string | null;
  avatarUrl?: string | null;
  hasPassword?: boolean;
}
