import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';

import { DemoNoticeLayout } from './components/demo-notice';
import { ErrorBoundary } from './components/error-boundary';
import { PageLoader } from './components/page-loader';
import { RouteGuard } from './components/route-guard';
import { AppLayout } from './layouts/app-layout';
import { WizardLayout } from './layouts/wizard-layout';

/*
 * Every page is `lazy()`: the onboarding wizard and the approvals table are
 * reachable by a fraction of visitors, and a storefront shopper should not pay
 * for either in the first bundle.
 *
 * No route carries its own permission predicate. The requirement lives in
 * `app/navigation/nav.ts` and `RouteGuard` reads it from there, so a page
 * cannot be reachable by URL while hidden from the menu (rule: plan §3).
 */

const HomePage = lazy(() =>
  import('@/features/home').then((module) => ({ default: module.HomePage })),
);

const StoriesPage = lazy(() =>
  import('@/features/home').then((module) => ({ default: module.StoriesPage })),
);

const StoryDetailPage = lazy(() =>
  import('@/features/home').then((module) => ({ default: module.StoryDetailPage })),
);

const OcopMapPage = lazy(() =>
  import('@/features/home').then((module) => ({ default: module.OcopMapPage })),
);

const HelpAndPoliciesPage = lazy(() =>
  import('@/features/home').then((module) => ({ default: module.HelpAndPoliciesPage })),
);

const SearchResultsPage = lazy(() =>
  import('@/features/catalog').then((module) => ({ default: module.SearchResultsPage })),
);

const LoginPage = lazy(() =>
  import('@/features/auth').then((module) => ({ default: module.LoginPage })),
);

const OAuthCallbackPage = lazy(() =>
  import('@/features/auth').then((module) => ({ default: module.OAuthCallbackPage })),
);

const RegisterPage = lazy(() =>
  import('@/features/auth').then((module) => ({ default: module.RegisterPage })),
);

const StatusPage = lazy(() =>
  import('@/features/status').then((module) => ({ default: module.StatusPage })),
);

const ProductDetailPage = lazy(() =>
  import('@/features/products').then((module) => ({ default: module.ProductDetailPage })),
);

const VendorApplyPage = lazy(() =>
  import('@/features/vendor-onboarding').then((module) => ({
    default: module.VendorApplyPage,
  })),
);

const ApplicationStatusPage = lazy(() =>
  import('@/features/vendor-onboarding').then((module) => ({
    default: module.ApplicationStatusPage,
  })),
);

const VendorDashboardPage = lazy(() =>
  import('@/features/vendor-dashboard').then((module) => ({
    default: module.VendorDashboardPage,
  })),
);

const VendorProductsPage = lazy(() =>
  import('@/features/vendor-catalog').then((module) => ({
    default: module.VendorProductsPage,
  })),
);

const VendorProductDetailPage = lazy(() =>
  import('@/features/vendor-catalog').then((module) => ({
    default: module.VendorProductDetailPage,
  })),
);

const VendorProductFormPage = lazy(() =>
  import('@/features/vendor-catalog').then((module) => ({
    default: module.VendorProductFormPage,
  })),
);

const VendorPromotionsPage = lazy(() =>
  import('@/features/vendor-ops').then((module) => ({
    default: module.VendorPromotionsPage,
  })),
);

const VendorReviewsPage = lazy(() =>
  import('@/features/vendor-ops').then((module) => ({
    default: module.VendorReviewsPage,
  })),
);

const VendorSettingsPage = lazy(() =>
  import('@/features/vendor-ops').then((module) => ({
    default: module.VendorSettingsPage,
  })),
);

const VendorCertificationsPage = lazy(() =>
  import('@/features/vendor-ops').then((module) => ({
    default: module.VendorCertificationsPage,
  })),
);

const VendorOrdersPage = lazy(() =>
  import('@/features/vendor-orders').then((module) => ({
    default: module.VendorOrdersPage,
  })),
);

const VendorChatPage = lazy(() =>
  import('@/features/chat').then((module) => ({
    default: module.VendorChatPage,
  })),
);

const AiAssistantPage = lazy(() =>
  import('@/features/ai-assistant').then((module) => ({
    default: module.AiAssistantPage,
  })),
);

const CustomerChatPage = lazy(() =>
  import('@/features/chat').then((module) => ({
    default: module.CustomerChatPage,
  })),
);

const VendorOrderDetailPage = lazy(() =>
  import('@/features/vendor-orders').then((module) => ({
    default: module.VendorOrderDetailPage,
  })),
);

const VendorFinancePage = lazy(() =>
  import('@/features/vendor-finance').then((module) => ({
    default: module.VendorFinancePage,
  })),
);

// Finance desk (plan/10 §2.2, DR-0045).
const FinanceOverviewPage = lazy(() =>
  import('@/features/finance').then((module) => ({
    default: module.FinanceOverviewPage,
  })),
);

const FinanceEscrowPage = lazy(() =>
  import('@/features/finance').then((module) => ({
    default: module.FinanceEscrowPage,
  })),
);

const FinancePayoutsPage = lazy(() =>
  import('@/features/finance').then((module) => ({
    default: module.FinancePayoutsPage,
  })),
);
const FinanceTaxPage = lazy(() =>
  import('@/features/finance').then((module) => ({
    default: module.FinanceTaxPage,
  })),
);
const FinanceReconciliationPage = lazy(() =>
  import('@/features/finance').then((module) => ({
    default: module.FinanceReconciliationPage,
  })),
);

const FinanceRefundsPage = lazy(() =>
  import('@/features/finance').then((module) => ({
    default: module.FinanceRefundsPage,
  })),
);

const AdminDashboardPage = lazy(() =>
  import('@/features/admin-dashboard').then((module) => ({
    default: module.AdminDashboardPage,
  })),
);

const AdminProductDetailPage = lazy(() =>
  import('@/features/admin-products').then((module) => ({
    default: module.AdminProductDetailPage,
  })),
);

const AdminProductsPage = lazy(() =>
  import('@/features/admin-products').then((module) => ({
    default: module.AdminProductsPage,
  })),
);

const AdminStorefrontPage = lazy(() =>
  import('@/features/admin-storefront').then((module) => ({
    default: module.AdminStorefrontPage,
  })),
);

const AdminOperationsPage = lazy(() =>
  import('@/features/admin-operations').then((module) => ({
    default: module.AdminOperationsPage,
  })),
);

const AdminCertificationsPage = lazy(() =>
  import('@/features/admin-operations').then((module) => ({
    default: module.AdminCertificationsPage,
  })),
);

const AdminPromotionsPage = lazy(() =>
  import('@/features/admin-promotions').then((module) => ({
    default: module.AdminPromotionsPage,
  })),
);

const AdminReviewsPage = lazy(() =>
  import('@/features/admin-reviews').then((module) => ({
    default: module.AdminReviewsPage,
  })),
);

const AdminUsersPage = lazy(() =>
  import('@/features/admin-users').then((module) => ({
    default: module.AdminUsersPage,
  })),
);

const AdminVendorsPage = lazy(() =>
  import('@/features/admin-vendors').then((module) => ({
    default: module.AdminVendorsPage,
  })),
);

const AdminVendorDetailPage = lazy(() =>
  import('@/features/admin-vendors').then((module) => ({
    default: module.AdminVendorDetailPage,
  })),
);

const ApplicationsListPage = lazy(() =>
  import('@/features/compliance-review').then((module) => ({
    default: module.ApplicationsListPage,
  })),
);

const ApplicationDetailPage = lazy(() =>
  import('@/features/compliance-review').then((module) => ({
    default: module.ApplicationDetailPage,
  })),
);

const ComplianceOverviewPage = lazy(() =>
  import('@/features/compliance-review').then((module) => ({
    default: module.ComplianceOverviewPage,
  })),
);

const SlaBacklogPage = lazy(() =>
  import('@/features/compliance-review').then((module) => ({
    default: module.SlaBacklogPage,
  })),
);

const RenewalsListPage = lazy(() =>
  import('@/features/compliance-review').then((module) => ({
    default: module.RenewalsListPage,
  })),
);

const RenewalReviewPage = lazy(() =>
  import('@/features/compliance-review').then((module) => ({
    default: module.RenewalReviewPage,
  })),
);

const OcopCertificationsPage = lazy(() =>
  import('@/features/compliance-review').then((module) => ({
    default: module.OcopCertificationsPage,
  })),
);

const VendorDetailPage = lazy(() =>
  import('@/features/vendors').then((module) => ({ default: module.VendorDetailPage })),
);

const VendorCollectionDetailPage = lazy(() =>
  import('@/features/vendors').then((module) => ({ default: module.VendorCollectionDetailPage })),
);

const CartPage = lazy(() =>
  import('@/features/cart').then((module) => ({ default: module.CartPage })),
);

const DeliveryPage = lazy(() =>
  import('@/features/cart').then((module) => ({ default: module.DeliveryPage })),
);

const OrderTrackingPage = lazy(() =>
  import('@/features/checkout').then((module) => ({ default: module.OrderTrackingPage })),
);

const UserProfileLayout = lazy(() =>
  import('@/features/profile').then((module) => ({ default: module.UserProfileLayout })),
);

const ProfileInfoPage = lazy(() =>
  import('@/features/profile').then((module) => ({ default: module.ProfileInfoPage })),
);

const ProfileBanksPage = lazy(() =>
  import('@/features/profile').then((module) => ({ default: module.ProfileBanksPage })),
);

const ProfileAddressesPage = lazy(() =>
  import('@/features/profile').then((module) => ({ default: module.ProfileAddressesPage })),
);

const ProfilePasswordPage = lazy(() =>
  import('@/features/profile').then((module) => ({ default: module.ProfilePasswordPage })),
);

const ProfileOrdersPage = lazy(() =>
  import('@/features/profile').then((module) => ({ default: module.ProfileOrdersPage })),
);

const ProfileNotificationsPage = lazy(() =>
  import('@/features/profile').then((module) => ({ default: module.ProfileNotificationsPage })),
);

const ProfileVouchersPage = lazy(() =>
  import('@/features/profile').then((module) => ({ default: module.ProfileVouchersPage })),
);

const ShipperSimulatorPage = lazy(() =>
  import('@/features/logistics').then((module) => ({
    default: module.ShipperSimulatorPage,
  })),
);

const DisputeOverviewPage = lazy(() =>
  import('@/features/disputes').then((module) => ({
    default: module.DisputeOverviewPage,
  })),
);

const DisputeCasesPage = lazy(() =>
  import('@/features/disputes').then((module) => ({
    default: module.DisputeCasesPage,
  })),
);

const DisputeCaseDetailPage = lazy(() =>
  import('@/features/disputes').then((module) => ({
    default: module.DisputeCaseDetailPage,
  })),
);

const DisputeReturnDetailPage = lazy(() =>
  import('@/features/disputes').then((module) => ({
    default: module.DisputeReturnDetailPage,
  })),
);

const DisputeReturnsPage = lazy(() =>
  import('@/features/disputes').then((module) => ({
    default: module.DisputeReturnsPage,
  })),
);

export function AppRouter() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route element={<DemoNoticeLayout />}>
            {/* Storefront: public. */}
            <Route path="/" element={<HomePage />} />
            <Route path="/map" element={<OcopMapPage />} />
            <Route path="/stories" element={<StoriesPage />} />
            <Route path="/stories/:slug" element={<StoryDetailPage />} />
            <Route path="/catalog" element={<SearchResultsPage />} />
            <Route path="/search" element={<SearchResultsPage />} />
            <Route path="/cart" element={<CartPage />} />
            <Route
              path="/chat"
              element={
                <RouteGuard>
                  <CustomerChatPage />
                </RouteGuard>
              }
            />
            <Route path="/checkout" element={<DeliveryPage />} />
            <Route path="/delivery" element={<DeliveryPage />} />
            <Route
              path="/orders/:orderCode"
              element={
                <RouteGuard>
                  <OrderTrackingPage />
                </RouteGuard>
              }
            />
            <Route path="/products/:slug" element={<ProductDetailPage />} />
            <Route path="/vendors/:slug" element={<VendorDetailPage />} />
            <Route
              path="/vendors/:slug/collections/:collectionSlug"
              element={<VendorCollectionDetailPage />}
            />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/auth/oauth/callback" element={<OAuthCallbackPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/status" element={<StatusPage />} />
            <Route path="/dev/shipper-simulator" element={<ShipperSimulatorPage />} />

            {/* Trợ giúp & Chính sách OCOPify */}
            <Route path="/help" element={<HelpAndPoliciesPage />} />
            <Route path="/policies/:policySlug" element={<HelpAndPoliciesPage />} />
            <Route path="/ocop-standards" element={<HelpAndPoliciesPage />} />
            <Route path="/about" element={<HelpAndPoliciesPage />} />
            <Route path="/terms" element={<HelpAndPoliciesPage />} />
            <Route path="/privacy" element={<HelpAndPoliciesPage />} />

            {/* User Profile, protected by RouteGuard and UserProfileLayout */}
            <Route
              path="/profile"
              element={
                <RouteGuard>
                  <UserProfileLayout />
                </RouteGuard>
              }
            >
              <Route index element={<ProfileInfoPage />} />
              <Route path="banks" element={<ProfileBanksPage />} />
              <Route path="addresses" element={<ProfileAddressesPage />} />
              <Route path="password" element={<ProfilePasswordPage />} />
              <Route path="orders" element={<ProfileOrdersPage />} />
              <Route path="notifications" element={<ProfileNotificationsPage />} />
              <Route path="vouchers" element={<ProfileVouchersPage />} />
            </Route>

            {/*
            The wizard gets its own frame, not the signed-in shell: an applicant
            holds no vendor ability yet, so every row the sidebar could offer is
            one they may not open, and a menu of refusals reads as a broken
            account rather than an application in progress.
          */}
            <Route
              element={
                <RouteGuard>
                  <WizardLayout />
                </RouteGuard>
              }
            >
              <Route path="/vendor/apply" element={<VendorApplyPage />} />
              <Route path="/vendor/apply/status" element={<ApplicationStatusPage />} />
            </Route>
          </Route>

          {/* Working pages, behind the shell. */}
          <Route
            element={
              <RouteGuard>
                <AppLayout />
              </RouteGuard>
            }
          >
            <Route path="/vendor" element={<VendorDashboardPage />} />
            {/* The review queue moved to the compliance desk (plan/10, DR-0043).
                The old paths stay as redirects: emails and bookmarks carry them. */}
            <Route
              path="/admin/vendor-applications"
              element={<Navigate to="/compliance/applications" replace />}
            />
            <Route path="/admin/vendor-applications/:id" element={<LegacyApplicationRedirect />} />

            {/*
              Registered now, built later. These three rows are in the sidebar
              already, and without a route the catch-all below sends anybody who
              clicks one back to the storefront — which reads as an account that
              lost its permissions rather than a feature in progress. The wave
              three lanes swap the element for their page and touch nothing else
              in this file (docs/ai/decisions/0007-bon-entry-sidebar-chua-co-route.md).
            */}
            <Route path="/vendor/products" element={<VendorProductsPage />} />
            {/* "Đăng sản phẩm mới" is a page of its own, Figma `737:29934`:
                a back link, its own title strip and an action card at the foot
                are a destination, not an overlay (DR-0030). */}
            <Route path="/vendor/products/new" element={<VendorProductFormPage />} />
            <Route path="/vendor/products/:productId/edit" element={<VendorProductFormPage />} />
            {/* "Xem chi tiết" is a page, not a side panel: the variants, the
                certificates and the album never fit a 480px column, and the
                row keeps the same shape as the edit screen (DR-0031). The
                `:productId` route sits after `/new` so the literal wins. */}
            <Route path="/vendor/products/:productId" element={<VendorProductDetailPage />} />
            {/* Wave five: the shop's order desk (plan/08 §4.1, DR-0037). The
                detail route is a page of its own rather than a panel, for the
                reason DR-0031 gives for the product detail screen. */}
            <Route path="/vendor/orders" element={<VendorOrdersPage />} />
            <Route path="/vendor/orders/:subOrderCode" element={<VendorOrderDetailPage />} />
            <Route path="/vendor/chat" element={<VendorChatPage />} />
            <Route
              path="/vendor/ai-assistant"
              element={<AiAssistantPage persona="VENDOR_STRATEGIST" />}
            />
            {/* "Doanh số & Đối soát", read-only (plan/08 §4.2, DR-0038). The
                sidebar row is gated on `manage Payout`, which only OWNER
                holds, and the page's endpoints refuse anybody else. */}
            <Route path="/vendor/finance" element={<VendorFinancePage />} />
            {/* Wave four: the shop's self-serve surface (plan/06, plan/07). */}
            <Route path="/vendor/promotions" element={<VendorPromotionsPage />} />
            <Route path="/vendor/reviews" element={<VendorReviewsPage />} />
            <Route path="/vendor/certifications" element={<VendorCertificationsPage />} />
            <Route path="/vendor/settings" element={<VendorSettingsPage />} />
            {/* The facility certificate queue is now the `facility` tab under
                `/compliance/certifications` (DR-0048, DR-0062). Old paths stay as redirects. */}
            <Route
              path="/admin/vendor-certifications"
              element={<Navigate to="/compliance/certifications?tab=facility" replace />}
            />
            {/* The platform's half of the catalogue: a different surface, a
                different set of endpoints and a different rule about who may
                publish (DR-0016). */}
            <Route path="/admin/products" element={<AdminProductsPage />} />
            <Route path="/admin/products/:productId" element={<AdminProductDetailPage />} />
            {/* Wave six: the Figma admin surface (plan/09, DR-0041). Registered
                first, filled in by one lane per page. */}
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/admin/operations" element={<AdminOperationsPage />} />
            <Route path="/admin/operations/certifications" element={<AdminCertificationsPage />} />
            <Route path="/admin/promotions" element={<AdminPromotionsPage />} />
            <Route path="/admin/storefront" element={<AdminStorefrontPage />} />
            <Route path="/admin/reviews" element={<AdminReviewsPage />} />
            <Route path="/admin/vendors" element={<AdminVendorsPage />} />
            <Route path="/admin/vendors/:vendorId" element={<AdminVendorDetailPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />

            {/* Wave seven: one surface per platform desk (plan/10, DR-0043).
                Registered with their sidebar rows; each desk lane swaps the
                stub for its page. */}
            <Route path="/compliance" element={<ComplianceOverviewPage />} />
            <Route path="/compliance/applications" element={<ApplicationsListPage />} />
            {/* Static segment, ranked above `:id` (plan/10 4a, DR-0044 §6). */}
            <Route path="/compliance/applications/sla" element={<SlaBacklogPage />} />
            <Route path="/compliance/applications/:id" element={<ApplicationDetailPage />} />
            <Route path="/compliance/certifications" element={<OcopCertificationsPage />} />
            {/* Renewal review sits under "Quản lý chứng nhận" (plan/10 4b, §5.2). */}
            <Route path="/compliance/certifications/renewals" element={<RenewalsListPage />} />
            <Route path="/compliance/certifications/renewals/:id" element={<RenewalReviewPage />} />
            <Route
              path="/compliance/vendor-certifications"
              element={<Navigate to="/compliance/certifications?tab=facility" replace />}
            />
            <Route path="/finance" element={<FinanceOverviewPage />} />
            <Route path="/finance/escrow" element={<FinanceEscrowPage />} />
            <Route path="/finance/payouts" element={<FinancePayoutsPage />} />
            <Route path="/finance/reconciliation" element={<FinanceReconciliationPage />} />
            <Route path="/finance/refunds" element={<FinanceRefundsPage />} />
            <Route path="/finance/tax" element={<FinanceTaxPage />} />
            <Route path="/disputes" element={<DisputeOverviewPage />} />
            <Route path="/disputes/cases" element={<DisputeCasesPage />} />
            <Route path="/disputes/cases/:caseId" element={<DisputeCaseDetailPage />} />
            <Route path="/disputes/returns" element={<DisputeReturnsPage />} />
            <Route path="/disputes/returns/:parcelId" element={<DisputeReturnDetailPage />} />
            <Route
              path="/admin/ai-assistant"
              element={<AiAssistantPage persona="ADMIN_COPILOT" />}
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

/** Keeps an old `/admin/vendor-applications/:id` link working after the move. */
function LegacyApplicationRedirect() {
  const { id = '' } = useParams();
  return <Navigate to={`/compliance/applications/${id}`} replace />;
}
