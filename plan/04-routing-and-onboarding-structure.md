# GIAI ĐOẠN 4: CẤU TRÚC TUYẾN ĐƯỜNG & KHUNG LAYOUT ONBOARDING

> **Mã Phase:** `PHASE-04`  
> **Độ ưu tiên:** `HIGH`  
> **Trạng thái:** `PLANNED`  
> **Mục tiêu:** Thiết lập cấu trúc định tuyến (routing) cho luồng Onboarding Nhà bán hàng OCOP (`/vendor/apply`) và xây dựng bộ khung Layout chuyên nghiệp (`VendorLayout`, `AdminLayout`) thay thế các placeholder _"Coming Soon"_.

---

## 1. PHÂN TÍCH HIỆN TRẠNG & NGUYÊN NHÂN GỐC RỄ (ROOT CAUSE)

1. **Backend đã xong nhưng Frontend chưa có "cửa vào" (Missing Routing Entrypoint)**:
   - Backend đã có trọn vẹn API Onboarding (`apps/api/src/modules/vendor-applications`) gồm: Khởi tạo nháp, lưu thông tin thuế/CCCD, upload chứng từ lên Cloudflare R2, đăng ký sản phẩm OCOP sơ bộ, nộp hồ sơ.
   - Tuy nhiên, trên Frontend, router [`router.tsx`](file:///Users/anhnon/OCOPify/apps/web/src/app/router.tsx) chỉ có route `/vendor/*` chặn role `VENDOR_ADMIN`, trong khi một người dùng mới đăng ký (`CUSTOMER`) muốn trở thành Vendor thì **không có route nào để truy cập** (ví dụ `/vendor/apply` hoặc `/onboarding`).

2. **Giao diện placeholder thô sơ**:
   - Tuyến `/vendor/*` và `/admin/*` chỉ hiển thị 1 thẻ `<div>` có nội dung `"Dashboard Quản Trị HTX (Coming Soon)"`. Khi mở rộng tính năng, việc thiếu layout shell sẽ khiến code bị phân mảnh và không đồng bộ về mặt UX/UI.

---

## 2. KẾ HOẠCH TRIỂN KHAI CHI TIẾT (STEP-BY-STEP)

### Bước 1: Thêm tuyến đường Onboarding (`/vendor/apply`)

- **Vị trí sửa đổi:** `apps/web/src/app/router.tsx`
- **Định nghĩa Route:**
  ```tsx
  <Route
    path="/vendor/apply"
    element={
      <RouteGuard>
        <VendorOnboardingPage />
      </RouteGuard>
    }
  />
  ```
- Bất kỳ user nào đã đăng nhập đều có thể truy cập `/vendor/apply`.
- Hook kiểm tra trạng thái hồ sơ:
  - Gọi `GET /api/v1/vendor-applications/me`:
    - Nếu chưa có hồ sơ: Hiển thị màn hình giới thiệu & nút "Bắt đầu đăng ký gian hàng OCOP".
    - Nếu trạng thái `DRAFT`: Dẫn vào form Wizard tiếp tục điền.
    - Nếu trạng thái `SUBMITTED`: Hiển thị màn hình "Hồ sơ đang chờ xét duyệt" kèm mốc thời gian và nút "Rút hồ sơ".
    - Nếu trạng thái `NEED_INFO`: Hiển thị ghi chú phản hồi từ Quản trị viên và mở lại các trường/chứng từ cần sửa đổi.
    - Nếu trạng thái `APPROVED`: Thông báo chúc mừng → gọi `refreshSession()` (Phase 1) để nhận access token và `context` mới (membership vừa tạo) → chuyển hướng vào `/vendor/dashboard`. Bỏ bước refresh thì ability vẫn là bản cũ và owner không thấy nút quản lý.

### Bước 2: Xây dựng Khung `VendorLayout` cho Quản trị HTX

- **Vị trí tạo mới:** `apps/web/src/features/vendor-dashboard/layouts/vendor-layout.tsx`
- **Các thành phần chính:**
  - **Sidebar**: Logo OCOPify, Tên Hợp tác xã, Menu điều hướng (Tổng quan, Sản phẩm OCOP, Đơn hàng, Chứng nhận & Hồ sơ pháp lý, Cài đặt).
  - **Header**: Breadcrumbs, Nút chuyển đổi nhanh ngôn ngữ, Thông báo (Notifications), Avatar & Menu cá nhân (Đăng xuất, Đổi mật khẩu).
  - **Main Content Area**: `<Outlet />` để render các trang con bên trong.
- **Trường hợp nhiều gian hàng:** `sessionContext.memberships.length >= 2` và `activeVendorId === null` → hiển thị thông báo _"Tài khoản của bạn thuộc nhiều gian hàng. Vui lòng liên hệ hỗ trợ để chọn gian hàng mặc định."_ thay cho nội dung dashboard. Chuyển gian hàng nằm trong backlog (xem [Phase 2A mục 6](./02a-backend-session-context.md)).

### Bước 3: Xây dựng Khung `AdminLayout` cho Quản trị Toàn Sàn

- **Vị trí tạo mới:** `apps/web/src/features/admin-dashboard/layouts/admin-layout.tsx`
- **Các thành phần chính:**
  - **Sidebar**: Menu Quản trị (Tổng quan sàn, **Xét duyệt hồ sơ đối tác OCOP**, Quản lý sản phẩm toàn quốc, Danh mục & Phân hạng sao OCOP, Quản trị người dùng).
  - **Header**: Trạng thái hệ thống, Thông tin Admin, Logout.
  - **Main Content Area**: `<Outlet />`.

---

## 3. DANH SÁCH FILE ẢNH HƯỞNG

- `apps/web/src/app/router.tsx`
- `apps/web/src/features/vendor-dashboard/layouts/vendor-layout.tsx` _(Mới)_
- `apps/web/src/features/admin-dashboard/layouts/admin-layout.tsx` _(Mới)_
- `apps/web/src/features/home/pages/home-page.tsx`
- `apps/web/src/entities/session/store.ts`

---

## 4. TIÊU CHÍ NGHIỆM THU (DEFINITION OF DONE - DoD)

- [ ] **DoD-04.1**: Tuyến đường `/vendor/apply` được đăng ký trong router và được bảo vệ bởi `RouteGuard` (bắt buộc đăng nhập).
- [ ] **DoD-04.2**: Tại Trang chủ hoặc Menu người dùng, xuất hiện nút bấm/liên kết _"Đăng ký bán hàng OCOP"_ dẫn đến `/vendor/apply`.
- [ ] **DoD-04.3**: Khung `VendorLayout` được xây dựng hoàn chỉnh với thiết kế chuẩn theo tone màu thương hiệu OCOPify (Xanh lá OCOP `#168a5b`, Be Vietnam Pro), hỗ trợ thu phóng sidebar trên màn hình nhỏ.
- [ ] **DoD-04.4**: Khung `AdminLayout` được phân quyền chặt chẽ (chỉ `PLATFORM_ADMIN` mới được truy cập, các role khác bị chuyển hướng về `/`).
- [ ] **DoD-04.5**: Toàn bộ các link trong Sidebar/Header đều có trạng thái active trực quan và không bị reload lại toàn bộ trang (sử dụng React Router `Link` / `NavLink`).
