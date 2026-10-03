# KẾ HOẠCH CHI TIẾT: SỬA LỖI TỒN ĐỌNG & TỐI ƯU HÓA FRONTEND

> **Thư mục:** `plan/`  
> **Index Task JSON:** [`plan/index.json`](./index.json)  
> **Trạng thái:** Sẵn sàng thực thi (Ready for Execution)  
> **Mục tiêu:** Xử lý triệt để các lỗ hổng phiên đăng nhập, tích hợp phân quyền CASL/ABAC và dọn dẹp các thành phần giao diện chưa hoàn thiện trước khi triển khai tiếp tính năng mới (Vendor Onboarding & Marketplace).

---

## 📋 TỔNG QUAN CÁC GIAI ĐOẠN

```
Luồng Frontend:
  [5·Bước 0: Hạ tầng test] ─► [Phase 1: Auth & Session] ─► [Phase 2: CASL/ABAC] ─► [Phase 3: UI Cleanup] ─► [Phase 4: Routing & Onboarding] ─► [Phase 5: E2E + just verify]

Luồng Backend (song song với Phase 1):
  [2A·Bước 1: type SessionContext] ─► [2A: API trả context + contract]
            │                                   │
            └─► mở khóa Phase 2 (code)          └─► mở khóa Phase 2 DoD-02.8 (dữ liệu vendor thật)
```

Mỗi phase tự viết test theo ma trận trong [`05-testing-and-verification.md`](./05-testing-and-verification.md) mục 3 trước khi được đánh dấu `DONE`.

---

## 1. GIAI ĐOẠN 1: QUẢN LÝ PHIÊN ĐĂNG NHẬP & VÒNG ĐỜI TOKEN (CRITICAL)

### Vấn đề hiện tại:

- `useAuthStore` lưu `accessToken` và `user` trên RAM Zustand. Khi F5 hoặc mở lại trình duyệt, toàn bộ state bị mất, người dùng bị văng ra trạng thái chưa đăng nhập dù cookie `refreshToken` vẫn còn hiệu lực.
- `apiClient` (`apps/web/src/lib/http/client.ts`) khi gặp mã `401 Unauthorized` chỉ đơn thuần xóa auth và đăng xuất người dùng, không có cơ chế chặn để tự động refresh token và thử lại request (Auto-retry).

### Checklist công việc:

Chi tiết: [`01-auth-lifecycle-and-token.md`](./01-auth-lifecycle-and-token.md).

- [ ] **Task 1.1: Trạng thái khởi tạo phiên**
  - [ ] Store có `status: 'initializing' | 'authenticated' | 'anonymous'`.
  - [ ] `RouteGuard` hiển thị `PageLoader` khi `initializing`, không redirect.

- [ ] **Task 1.2: Hàm refresh dùng chung `refreshSession()`** (`lib/http/refresh.ts`)
  - [ ] Single-flight trong tab: mọi lời gọi đồng thời dùng chung một promise.
  - [ ] Khóa giữa các tab bằng `navigator.locks` — backend thu hồi cả family nếu cùng một refresh token đến 2 lần.
  - [ ] Gửi `x-csrf-token`; phân loại kết quả `refreshed` / `unauthenticated` / `reuse-detected` / `unavailable`.
  - [ ] `429`/`5xx`/lỗi mạng **không** đăng xuất người dùng.

- [ ] **Task 1.3: 401 Interceptor trong `apiClient`**
  - [ ] Request `401` → `await refreshSession()` → retry 1 lần với token + CSRF mới.
  - [ ] Refresh thất bại → mọi request đang chờ reject; logout đúng 1 lần.
  - [ ] Không retry request refresh; không retry lần 2.

- [ ] **Task 1.4: Khôi phục phiên khi mount** (`useInitAuthSession`)
  - [ ] Gọi `refreshSession()` (an toàn với StrictMode); không toast lỗi.

- [ ] **Task 1.5: Đồng bộ giữa các tab**
  - [ ] `BroadcastChannel('ocopify_session')` cho `logout` và `refreshed`.

---

## 2. GIAI ĐOẠN 2: TÍCH HỢP PHÂN QUYỀN CHI TIẾT (CASL / ABAC) (HIGH)

### Vấn đề hiện tại:

- Frontend mới chỉ có [`RouteGuard`](file:///Users/anhnon/OCOPify/apps/web/src/app/components/route-guard.tsx) kiểm tra role thô (`allowedRoles?: string[]`).
- Package [`@repo/shared-types`](file:///Users/anhnon/OCOPify/packages/shared-types/src/auth/ability.ts) đã có hàm `defineAbilityFor(user)` đầy đủ theo CASL nhưng Frontend chưa tận dụng.
- Chưa thể ẩn/hiện hoặc vô hiệu hóa các nút bấm hành động (Xem doanh thu, Sửa sản phẩm, Nộp hồ sơ, Duyệt hồ sơ) theo điều kiện động của từng entity.

### Checklist công việc:

Chi tiết: [`02-casl-abac-authorization.md`](./02-casl-abac-authorization.md).

- [ ] **Task 2.0: Dùng type `SessionContext`** (contract-first, không chờ backend)
  - [ ] Store lưu `sessionContext`; trước khi Phase 2A merge giá trị luôn `null` (an toàn: không có quyền vendor).
  - [ ] Sau khi Phase 2A merge: ghi `body.context` từ login/refresh vào store.

- [ ] **Task 2.1: Tích hợp `@casl/react`**
  - [ ] Cài `@casl/react`; chỉ 1 version `@casl/ability` trong lockfile.
  - [ ] `AbilityContext` + `useAbility()` tại `lib/auth` (không đọc store).
  - [ ] `AbilityProvider` tại `entities/session` (đọc store, cập nhật bằng `ability.update`).

- [ ] **Task 2.2: Component `<CanAction />`** (`shared/ui/can-action.tsx`)
  - [ ] Chế độ `hide` và `disable` (kèm tooltip khi hover và focus).
  - [ ] Prop `data` có type theo `SubjectShapes` để kiểm tra ABAC theo instance.

- [ ] **Task 2.3: Nâng cấp `RouteGuard`**
  - [ ] Thêm `checkAbility?: (ability: AppAbility) => boolean`.

---

## 2A. GIAI ĐOẠN 2A: BACKEND TRẢ SESSION CONTEXT (HIGH — TEAM BACKEND, SONG SONG PHASE 1)

Chi tiết và nội dung ticket: [`02a-backend-session-context.md`](./02a-backend-session-context.md).

- [ ] **Task 2A.1:** Thêm type `SessionContext` vào `@repo/shared-types` — merge PR riêng, trước tiên.
- [ ] **Task 2A.2:** `/auth/login`, `/auth/refresh`, `/auth/me` trả `context`, tính bằng `resolveUserContext(user.id, user.role, user.vendorId)` (cùng hàm với guard).
- [ ] **Task 2A.3:** `just contract`; test C1–C7 + integration refresh.
- [ ] **Ngoài phạm vi:** chuyển gian hàng cho user thuộc nhiều vendor (backlog).

---

## 3. GIAI ĐOẠN 3: DỌN DẸP & KHẮC PHỤC DEAD UI / CÁC THÀNH PHẦN MỒ CÔI (MEDIUM)

### Vấn đề hiện tại:

- Nút Đăng nhập Google (`FastAuthButtons`) không có handler, bấm không phản hồi.
- Nút "Cần hỗ trợ?" trỏ vào anchor chết (`#support`).
- Các component thiết kế sẵn (`RoleSelector`, `CustomerBanner`, `VendorBanner`, `CustomerNav`, `VendorNav`) không được tích hợp vào form đăng ký/đăng nhập.

### Checklist công việc:

- [ ] **Task 3.1: Xử lý nút Social Login (Google Auth)**
  - [ ] Bổ sung event handler cho nút Google: Nếu hệ thống chưa bật Google OAuth Client, hiển thị thông báo Toast: _"Tính năng đăng nhập Google đang được tích hợp, vui lòng đăng nhập bằng Email"_.
  - [ ] Thêm trạng thái `disabled` hoặc biến môi trường `VITE_ENABLE_GOOGLE_AUTH` để điều khiển hiển thị.

- [ ] **Task 3.2: Sửa liên kết "Cần hỗ trợ?" (`AuthHeader`)**
  - [ ] Thay thế `<a href="#support">` bằng hành động mở Modal Hỗ trợ (hiển thị Hotline, Email bộ phận CSKH OCOPify) hoặc mở liên kết `mailto:support@ocopify.vn`.

- [ ] **Task 3.3: Tích hợp hoặc dọn dẹp các Component thiết kế mồ côi**
  - [ ] Đánh giá `RoleSelector`: Tích hợp vào trang Đăng ký để phân định rõ ràng giữa "Đăng ký Khách mua hàng" và "Đăng ký Chủ thể OCOP / Hợp tác xã".
  - [ ] Chuẩn hóa các banner (`LoginHeroBanner`, `VendorBanner`, `CustomerBanner`): Đưa vào đúng chế độ xem theo vai trò người dùng lựa chọn.

---

## 4. GIAI ĐOẠN 4: ĐIỀU HƯỚNG & CẤU TRÚC TUYẾN ĐƯỜNG ONBOARDING (HIGH)

### Vấn đề hiện tại:

- Backend đã có đầy đủ API Onboarding Vendor (`apps/api/src/modules/vendor-applications`) nhưng Frontend chưa có tuyến đường và giao diện tương ứng.
- Tuyến `/vendor/*` và `/admin/*` chỉ hiển thị text tạm _"Coming Soon"_.

### Checklist công việc:

- [ ] **Task 4.1: Định tuyến cho luồng Đăng ký Nhà bán hàng (`/vendor/apply`)**
  - [ ] Thêm route `/vendor/apply` hoặc `/vendor/onboarding` vào [`router.tsx`](file:///Users/anhnon/OCOPify/apps/web/src/app/router.tsx).
  - [ ] Cho phép tài khoản `CUSTOMER` truy cập để thực hiện các bước: Khai báo thông tin HTX, upload chứng từ lên Cloudflare R2 và đăng ký danh mục sản phẩm OCOP sơ bộ.

- [ ] **Task 4.2: Xây dựng Khung Layout (AdminLayout & VendorLayout)**
  - [ ] Tạo `VendorLayout`: Bao gồm Header HTX, Sidebar (Hồ sơ, Sản phẩm, Đơn hàng), Menu người dùng.
  - [ ] Tạo `AdminLayout`: Bao gồm Sidebar (Xét duyệt đối tác OCOP, Quản lý toàn sàn), Breadcrumb, Badge thông báo.

---

## 5. GIAI ĐOẠN 5: HẠ TẦNG KIỂM THỬ & CỔNG NGHIỆM THU

Chi tiết: [`05-testing-and-verification.md`](./05-testing-and-verification.md).

### Checklist:

- [ ] **Task 5.0: Hạ tầng test (làm TRƯỚC Phase 1)**
  - [ ] `tsconfig.test.json`: typecheck cả `test/`.
  - [ ] Script `lint`: `eslint src test --max-warnings=0` (giống CI).
  - [ ] Coverage `@vitest/coverage-v8` + ngưỡng cho `lib/http`, `lib/auth`, `route-guard`, `features/auth/api`.
  - [ ] `test/setup.ts`: reset store/http client/cookie; fetch chưa mock → test fail.
  - [ ] Fixture typed từ `@repo/api-contract`; helper `render-app.tsx`.

- [ ] **Task 5.1: Ma trận test theo phase** (mỗi phase tự viết)
  - [ ] Phase 1: `http-client-refresh.test.ts` (R1–R10), `auth-rehydration.test.tsx` (H1–H8), `session-sync.test.ts` (S1–S3).
  - [ ] Phase 2: `packages/shared-types/test/ability.test.ts` (A1–A5), `ability-provider.test.tsx` (P1–P5), `route-guard.test.tsx` (G1–G4).
  - [ ] Phase 3: `auth-modals.test.tsx` (U1–U2).
  - [ ] Phase 4: `vendor-onboarding-routing.test.tsx` (O1–O5).

- [ ] **Task 5.2: E2E smoke** (Playwright hoặc checklist thủ công đính kèm PR)
  - [ ] F5 giữ phiên; logout đồng bộ 2 tab; 2 tab F5 cùng lúc vẫn đăng nhập; access token hết hạn giữa phiên; deep link `/vendor/apply` sau F5.

- [ ] **Task 5.3: Cổng nghiệm thu**
  - [ ] `just verify` (format-check → lint → typecheck → test → build → audit) exit code `0`.
  - [ ] `pnpm test:integration` khi PR chạm vào backend auth.

---

## 🎯 TIÊU CHÍ HOÀN THÀNH (DEFINITION OF DONE)

1. F5 hoặc reload không mất phiên, kể cả tại route được bảo vệ và khi mở nhiều tab.
2. Refresh token không bao giờ bị gửi 2 lần (không có `TOKEN_REUSE_DETECTED` trong luồng bình thường).
3. Giao diện phân quyền tới từng nút hành động bằng CASL, đúng theo instance (ABAC), dựa trên session context do backend cung cấp.
4. Không còn dead link `#support` hay nút social login bấm không có phản hồi.
5. Có khung Layout và tuyến đường Onboarding cho Vendor.
6. Ma trận test và E2E smoke pass; `just verify` xanh 100%.
