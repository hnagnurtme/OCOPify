# GIAI ĐOẠN 3: DỌN DẸP MOCK UI, DEAD LINKS & XỬ LÝ COMPONENT MỒ CÔI

> **Mã Phase:** `PHASE-03`  
> **Độ ưu tiên:** `MEDIUM`  
> **Trạng thái:** `PLANNED`  
> **Mục tiêu:** Xử lý triệt để các liên kết chết (dead links), các nút bấm tĩnh không có handler và dọn dẹp/tích hợp các component mồ côi để giao diện đạt độ hoàn thiện cao nhất.

---

## 1. PHÂN TÍCH HIỆN TRẠNG & NGUYÊN NHÂN GỐC RỄ (ROOT CAUSE)

1. **Liên kết chết `#support`**:
   - Trong [`apps/web/src/features/auth/components/auth-header.tsx`](file:///Users/anhnon/OCOPify/apps/web/src/features/auth/components/auth-header.tsx), nút _"Cần hỗ trợ?"_ được gắn cứng `<a href="#support">`. Khi người dùng click, trang web chỉ bị nhảy URL với hash `#support` mà không có bất kỳ hành động hỗ trợ nào.

2. **Nút đăng nhập mạng xã hội giả (Mock Social Login)**:
   - Trong [`FastAuthButtons`](file:///Users/anhnon/OCOPify/apps/web/src/features/auth/components/fast-auth-buttons.tsx) và [`RegisterForm`](file:///Users/anhnon/OCOPify/apps/web/src/features/auth/components/register-form.tsx), nút "Đăng nhập với Google" chỉ là thẻ `<Button type="button">` rỗng, không có `onClick`, không có thông báo, bấm vào không có bất kỳ phản hồi nào gây nhầm lẫn là ứng dụng bị treo.

3. **Component mồ côi (Orphan Components)**:
   - File [`role-selector.tsx`](file:///Users/anhnon/OCOPify/apps/web/src/features/auth/components/role-selector.tsx) đã được dựng sẵn nhưng không được nhúng vào bất kỳ trang nào.
   - Các file `customer-banner.tsx`, `vendor-banner.tsx`, `customer-nav.tsx`, `vendor-nav.tsx`, `customer-fast-auth-buttons.tsx`, `vendor-fast-auth-buttons.tsx` tồn tại song song với `login-hero-banner.tsx` nhưng không được sử dụng, gây dư thừa code và khó bảo trì.

---

## 2. KẾ HOẠCH TRIỂN KHAI CHI TIẾT (STEP-BY-STEP)

### Bước 1: Xây dựng `SupportModal` thay thế liên kết `#support`

- **Vị trí sửa đổi:** `apps/web/src/features/auth/components/auth-header.tsx`
- **Vị trí tạo mới:** `apps/web/src/features/auth/components/support-modal.tsx`
- **Nội dung modal hỗ trợ:**
  - Hotline hỗ trợ chủ thể OCOP & khách hàng: `1900 xxxx` (hoạt động 8h00 - 18h00).
  - Email liên hệ: `hotro@ocopify.vn`.
  - Hướng dẫn nhanh quy trình mở gian hàng dành cho Hợp tác xã OCOP.
- Chuyển thẻ `<a>` thành `<button type="button">` kích hoạt mở `SupportModal`.

### Bước 2: Xử lý trạng thái Nút Google Social Login

- **Vị trí sửa đổi:**
  - `apps/web/src/features/auth/components/fast-auth-buttons.tsx`
  - `apps/web/src/features/auth/components/register-form.tsx`
- **Logic thực hiện:**
  - Bổ sung sự kiện `onClick`:
    - Nếu hệ thống chưa kích hoạt Google OAuth (chưa có Client ID): Kích hoạt `showToast({ type: 'info', message: 'Tính năng đăng nhập qua Google đang trong giai đoạn thử nghiệm. Vui lòng đăng nhập bằng Email.' })`.
    - Hoặc đưa nút về trạng thái `disabled` kèm nhãn badge _(Sắp ra mắt)_ để tạo trải nghiệm người dùng minh bạch.

### Bước 3: Tổ chức lại hoặc Tích hợp các Component mồ côi

- **Tích hợp `RoleSelector` hoặc Điều hướng Đăng ký Đối tác OCOP**:
  - Tại trang Đăng ký [`register-page.tsx`](file:///Users/anhnon/OCOPify/apps/web/src/features/auth/pages/register-page.tsx), bổ sung liên kết/banner nổi bật:
    _"Bạn là Hợp tác xã / Chủ thể OCOP muốn mở gian hàng? [Đăng ký mở gian hàng OCOP tại đây]"_ dẫn trực tiếp tới luồng Onboarding thay vì để người dùng bối rối.
- **Dọn dẹp code thừa**:
  - Kiểm tra các component `customer-banner.tsx`, `vendor-banner.tsx`, `customer-nav.tsx`, `vendor-nav.tsx`. Nếu là code nháp của các phương án Figma cũ không còn dùng, tiến hành dọn dẹp hoặc gom vào thư mục archive để tránh phân tâm và giảm bundle size.

---

## 3. DANH SÁCH FILE ẢNH HƯỞNG

- `apps/web/src/features/auth/components/auth-header.tsx`
- `apps/web/src/features/auth/components/support-modal.tsx` _(Mới)_
- `apps/web/src/features/auth/components/fast-auth-buttons.tsx`
- `apps/web/src/features/auth/components/register-form.tsx`
- `apps/web/src/features/auth/components/role-selector.tsx`
- `apps/web/src/features/auth/pages/register-page.tsx`
- `apps/web/src/features/auth/index.ts`
- `apps/web/test/auth-modals.test.tsx`

---

## 4. TIÊU CHÍ NGHIỆM THU (DEFINITION OF DONE - DoD)

- [ ] **DoD-03.1**: Không còn bất kỳ thẻ `<a href="#">` hoặc `<a href="#support">` nào trong toàn bộ mã nguồn của `apps/web`.
- [ ] **DoD-03.2**: Khi nhấn vào "Cần hỗ trợ?" ở góc trên trang Đăng nhập / Đăng ký, modal `SupportModal` hiển thị mượt mà với thông tin liên hệ rõ ràng và nút đóng hoạt động chuẩn xác.
- [ ] **DoD-03.3**: Nút Đăng nhập Google có phản hồi trực quan khi tương tác (hiển thị thông báo toast hướng dẫn hoặc trạng thái disabled rõ ràng), tuyệt đối không để người dùng click mà không có bất kỳ phản hồi nào.
- [ ] **DoD-03.4**: Trang Đăng ký có đường dẫn rõ ràng phân biệt giữa Đăng ký tài khoản Khách hàng thông thường và Đăng ký Gian hàng HTX OCOP.
- [ ] **DoD-03.5**: Tất cả các component mồ côi được giải quyết triệt để (hoặc tích hợp hợp lý, hoặc dọn dẹp); không phát sinh bất kỳ warning nào khi chạy `just lint`.
