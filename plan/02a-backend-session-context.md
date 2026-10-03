# GIAI ĐOẠN 2A: BACKEND TRẢ SESSION CONTEXT CHO CLIENT

> **Mã Phase:** `PHASE-02A`  
> **Độ ưu tiên:** `HIGH`  
> **Trạng thái:** `PLANNED`  
> **Chủ sở hữu:** Team Backend (`apps/api`)  
> **Phụ thuộc:** Không. Chạy **song song** với Phase 1.  
> **Bị phụ thuộc bởi:** Phase 2 — chỉ các bước cần dữ liệu vendor thật (xem mục 5).  
> **Mục tiêu:** Trả về cho client đúng authorization context mà `JwtAuthGuard` đang dùng để kiểm tra quyền, để CASL ở Frontend hiển thị khớp với quyết định của backend.

---

## 1. VẤN ĐỀ

- `defineAbilityFor()` cấp quyền vendor dựa trên `activeVendorId` + `activeVendorRole === 'OWNER'`.
- Backend tính 2 giá trị này **mỗi request** trong [`AuthorizationContextService.resolveUserContext()`](../apps/api/src/core/auth/authorization-context.service.ts), với đầu vào `(payload.sub, payload.role, payload.vendorId)` ([`jwt-auth.guard.ts`](../apps/api/src/core/guards/jwt-auth.guard.ts)).
- Response của `/auth/login`, `/auth/refresh`, `/auth/me` chỉ chứa `PublicUser` (`id`, `email`, `fullName`, `role`, `vendorId`). Client không biết `activeVendorId`, `activeVendorRole`, `memberships`.
- Hệ quả: Frontend không thể dựng ability giống backend. Nút hành động của vendor sẽ luôn bị ẩn, hoặc nếu Frontend tự suy luận thì sẽ lệch với backend.

---

## 2. QUY TẮC CHỌN VENDOR ĐANG THAO TÁC (GIỮ NGUYÊN HÀNH VI HIỆN TẠI)

Phase này **không** thay đổi cách backend chọn vendor. Chỉ công bố kết quả cho client.

| Trường hợp                                          | `activeVendorId`         | Nguồn                                                                       |
| --------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------- |
| `PLATFORM_ADMIN`                                    | `undefined`              | Có `manage all`, không cần vendor                                           |
| 0 membership `ACTIVE`                               | `undefined`              | —                                                                           |
| 1 membership `ACTIVE`                               | vendor của membership đó | Tự chọn                                                                     |
| ≥ 2 membership, `users.vendor_id` khớp 1 membership | `users.vendor_id`        | Claim `vendorId` trong access token                                         |
| ≥ 2 membership, không khớp                          | `undefined`              | **Không có quyền vendor** cho tới khi có tính năng chuyển gian hàng (mục 6) |

**Ràng buộc nhất quán:** context trong response phải được tính bằng **cùng hàm và cùng đầu vào** với guard: `resolveUserContext(user.id, user.role, user.vendorId)`. Không viết logic chọn vendor thứ hai ở chỗ khác.

---

## 3. HỢP ĐỒNG DỮ LIỆU (CONTRACT-FIRST)

Định nghĩa type trong `@repo/shared-types` **trước** khi code backend, để Frontend (Phase 2) code song song dựa trên type này.

- **Vị trí tạo mới:** `packages/shared-types/src/auth/session-context.ts` (export qua `src/index.ts`)

  ```typescript
  import type { VendorMembershipRole, VendorMembershipSummary } from './ability.js';

  export interface SessionContext {
    activeVendorId: string | null;
    activeVendorRole: VendorMembershipRole | null;
    /** Chỉ membership có status ACTIVE. */
    memberships: VendorMembershipSummary[];
  }
  ```

- **Thay đổi response** (thêm field, không đổi field cũ → tương thích ngược, mobile không bị ảnh hưởng):

  | Endpoint                    | Trước                                               | Sau                                        |
  | --------------------------- | --------------------------------------------------- | ------------------------------------------ |
  | `POST /api/v1/auth/login`   | `{ accessToken, user, csrfToken? , refreshToken? }` | + `context: SessionContext`                |
  | `POST /api/v1/auth/refresh` | như trên                                            | + `context: SessionContext`                |
  | `GET /api/v1/auth/me`       | `PublicUser`                                        | `PublicUser & { context: SessionContext }` |

  Dùng `null` thay cho `undefined` để field luôn có mặt trong JSON và OpenAPI mô tả được.

---

## 4. KẾ HOẠCH TRIỂN KHAI

### Bước 1: Type dùng chung

- Tạo `session-context.ts` như mục 3. Merge **riêng** thành PR đầu tiên để Frontend dùng được ngay.

### Bước 2: Backend

- `apps/api/src/modules/auth/auth.types.ts`: thêm `context: SessionContext` vào `AuthBody`; thêm type `MeResponse`.
- `apps/api/src/modules/auth/auth.service.ts`:
  - Inject `AuthorizationContextService`.
  - Thêm hàm private `sessionContextFor(user: PublicUser): Promise<SessionContext>` gọi `resolveUserContext(user.id, user.role, user.vendorId)` rồi ánh xạ `undefined → null`.
  - Dùng trong `deliver()` (login, refresh) và `getProfile()` (me).
- `apps/api/src/modules/auth/auth.controller.ts`, `auth.openapi.ts`: cập nhật kiểu trả về và schema OpenAPI.
- `apps/api/src/modules/auth/auth.module.ts`: bảo đảm `AuthorizationContextService` được provide.

### Bước 3: Contract

- Chạy `just contract` để sinh lại `@repo/api-contract`.
- Commit file sinh ra **trong cùng PR** với thay đổi backend.

### Bước 4: Test

`apps/api/src/modules/auth/__tests__/auth.service.spec.ts`:

| #   | Case                                       | Kỳ vọng                                                                         |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------- |
| C1  | `PLATFORM_ADMIN`                           | `context` = `{ activeVendorId: null, activeVendorRole: null, memberships: [] }` |
| C2  | `CUSTOMER`, 0 membership                   | `activeVendorId: null`, `memberships: []`                                       |
| C3  | 1 membership `OWNER` `ACTIVE`              | `activeVendorId` = vendor đó, `activeVendorRole: 'OWNER'`                       |
| C4  | 2 membership, `users.vendor_id` khớp 1 cái | `activeVendorId` = `users.vendor_id`                                            |
| C5  | 2 membership, không khớp                   | `activeVendorId: null`, `memberships` có đủ 2 phần tử                           |
| C6  | Membership `SUSPENDED`/`REVOKED`           | Không xuất hiện trong `memberships`                                             |
| C7  | Login, refresh, me cho cùng một user       | Trả về **cùng** `context`                                                       |

Integration (`pnpm test:integration`): 1 case end-to-end `POST /auth/refresh` có `context` khớp contract đã sinh.

---

## 5. PHASE 2 CÓ THỂ LÀM GÌ TRƯỚC KHI 2A MERGE

Sau khi Bước 1 (type dùng chung) merge, Frontend làm được toàn bộ Phase 2 **trừ** việc đọc `context` từ API thật:

- Store lưu `sessionContext: SessionContext | null`. Trước khi 2A merge, giá trị này luôn `null` → ability không có quyền vendor. Đây là trạng thái **an toàn**: chỉ ẩn bớt nút, backend vẫn kiểm tra quyền.
- Test Frontend dùng fixture `SessionContext` (không cần backend).
- Khi 2A merge: chỉ cần đọc `body.context` trong `refreshHandler` và luồng login. Không phải sửa Provider, `<CanAction>`, `RouteGuard`.

---

## 6. NGOÀI PHẠM VI — CHUYỂN GIAN HÀNG (BACKLOG)

Không làm trong đợt này. Ghi lại để không bị quên:

- Endpoint đề xuất: `POST /api/v1/auth/active-vendor { vendorId }` → kiểm tra membership `ACTIVE` → cấp lại access token với claim `vendorId` mới → trả `AuthBody` mới (kèm `context`).
- Frontend: menu chọn gian hàng trong `VendorLayout`; sau khi chuyển, invalidate toàn bộ cache React Query.
- Điều kiện kích hoạt: khi có user thật thuộc ≥ 2 vendor.

Trong lúc chưa có tính năng này, user thuộc trường hợp cuối của bảng mục 2 sẽ thấy thông báo trong `VendorLayout` (Phase 4): _"Tài khoản của bạn thuộc nhiều gian hàng. Vui lòng liên hệ hỗ trợ để chọn gian hàng mặc định."_

---

## 7. LIÊN QUAN TỚI PHASE 4

Khi hồ sơ vendor chuyển sang `APPROVED`, membership mới được tạo nhưng access token và `context` ở client vẫn là bản cũ. Màn hình `APPROVED` ở `/vendor/apply` phải gọi `refreshSession()` (Phase 1) trước khi chuyển sang `/vendor/dashboard`.

---

## 8. DANH SÁCH FILE ẢNH HƯỞNG

- `packages/shared-types/src/auth/session-context.ts` _(Mới)_
- `packages/shared-types/src/index.ts`
- `apps/api/src/modules/auth/auth.types.ts`
- `apps/api/src/modules/auth/auth.service.ts`
- `apps/api/src/modules/auth/auth.controller.ts`
- `apps/api/src/modules/auth/auth.openapi.ts`
- `apps/api/src/modules/auth/auth.module.ts`
- `apps/api/src/modules/auth/__tests__/auth.service.spec.ts`
- `packages/api-contract/` _(sinh lại)_

---

## 9. TIÊU CHÍ NGHIỆM THU (DEFINITION OF DONE - DoD)

- [ ] **DoD-02A.1**: `SessionContext` có trong `@repo/shared-types` và đã merge trước thay đổi backend.
- [ ] **DoD-02A.2**: `/auth/login`, `/auth/refresh`, `/auth/me` trả `context`; field cũ giữ nguyên (mobile không đổi).
- [ ] **DoD-02A.3**: `context` được tính bằng `resolveUserContext(user.id, user.role, user.vendorId)` — cùng hàm và đầu vào với `JwtAuthGuard`. Không có logic chọn vendor thứ hai.
- [ ] **DoD-02A.4**: Test C1–C7 pass; integration test refresh pass.
- [ ] **DoD-02A.5**: `just contract` đã chạy; `packages/api-contract` trong PR khớp OpenAPI; `just verify` xanh.

---

## 10. TICKET (DÁN VÀO TRACKER)

**Tiêu đề:** [API] Trả session context (active vendor + memberships) trong response auth

**Mô tả:**
Frontend cần dựng CASL ability giống hệt backend để ẩn/khóa nút hành động đúng quyền. Hiện `AuthorizationContextService` tính `activeVendorId`, `activeVendorRole`, `memberships` mỗi request nhưng không trả về cho client.

Yêu cầu: thêm field `context: SessionContext` vào response của `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me`. Type `SessionContext` định nghĩa trong `@repo/shared-types`. Context phải tính bằng `resolveUserContext(user.id, user.role, user.vendorId)`. Không đổi cách chọn vendor. Thay đổi chỉ thêm field, tương thích ngược.

**Acceptance criteria:** DoD-02A.1 → DoD-02A.5 ở trên.

**Ngoài phạm vi:** chuyển gian hàng cho user thuộc nhiều vendor (mục 6).

**Chi tiết:** `plan/02a-backend-session-context.md`
