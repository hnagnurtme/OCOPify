# GIAI ĐOẠN 2: TÍCH HỢP PHÂN QUYỀN CHI TIẾT (CASL / ABAC)

> **Mã Phase:** `PHASE-02`  
> **Độ ưu tiên:** `HIGH`  
> **Trạng thái:** `PLANNED`  
> **Phụ thuộc:** Phase 1 (store có `status`; `RouteGuard` đã chờ khởi tạo); Bước 1 của [Phase 2A](./02a-backend-session-context.md) (type `SessionContext` trong `@repo/shared-types`).  
> **Không bị chặn bởi:** phần backend của Phase 2A. Xem mục 1.3.  
> **Mục tiêu:** Tích hợp bộ quy tắc CASL từ `@repo/shared-types` vào `apps/web`, cung cấp hook `useAbility()` và component `<CanAction />` để ẩn/vô hiệu hóa hành động theo điều kiện của từng entity.

**Nguyên tắc bảo mật:** CASL ở Frontend chỉ phục vụ **UX** (ẩn/khóa nút). Quyền thực sự do `PoliciesGuard` ở backend quyết định. Mọi test Frontend không thay thế test phân quyền ở API.

---

## 1. PHÂN TÍCH HIỆN TRẠNG & NGUYÊN NHÂN GỐC RỄ (ROOT CAUSE)

1. **Phân quyền thô ở tầng Router (Coarse-grained RBAC)**:
   - [`RouteGuard`](../apps/web/src/app/components/route-guard.tsx) chỉ kiểm tra `allowedRoles`.
   - Không kiểm tra được quyền theo instance, ví dụ: chỉ sửa sản phẩm khi `product.vendorId === activeVendorId`.

2. **CASL rules đã có nhưng Frontend chưa dùng**:
   - [`packages/shared-types/src/auth/ability.ts`](../packages/shared-types/src/auth/ability.ts) có `defineAbilityFor(user: UserContext)` và `defineAnonymousAbility()`.
   - `apps/web` chưa có `@casl/react` và chưa có Context truyền `ability`.
   - Rule CASL dùng chung cho API và Web nhưng **chưa có unit test nào**.

3. **Frontend thiếu dữ liệu để tính ability**:
   - Quyền vendor trong `defineAbilityFor` phụ thuộc `activeVendorId` + `activeVendorRole === 'OWNER'`.
   - Backend tính các giá trị này mỗi request nhưng **không trả về cho client**.
   - Phần backend được tách thành [Phase 2A](./02a-backend-session-context.md), do team Backend sở hữu, chạy song song với Phase 1.
   - Phase 2 code theo type `SessionContext` (contract-first). Trước khi 2A merge, `sessionContext` luôn `null` → không có quyền vendor trên UI. Trạng thái này **an toàn** vì backend vẫn kiểm tra quyền. Khi 2A merge, chỉ cần đọc `body.context` (Bước 1).
   - User thuộc ≥ 2 vendor mà không có vendor mặc định: `activeVendorId = null`, không có quyền vendor. Chuyển gian hàng nằm ngoài phạm vi (xem [Phase 2A mục 6](./02a-backend-session-context.md)).

4. **Ràng buộc kiến trúc** (`boundaries/element-types`):
   - `lib` chỉ được import `config`; `shared` chỉ được import `config`, `lib`.
   - Vì vậy Provider đọc `useAuthStore` **không được** đặt trong `lib/auth` như plan cũ. Phải đặt ở `entities/session` (được import `lib`, `shared`).

---

## 2. KẾ HOẠCH TRIỂN KHAI CHI TIẾT (STEP-BY-STEP)

### Bước 1: Cập nhật session store

- **Vị trí sửa đổi:** `apps/web/src/entities/session/store.ts`
- Thêm `sessionContext: SessionContext | null` (type từ `@repo/shared-types`). `setAuth(accessToken, user, context?)` ghi cùng lúc với `user`; thiếu `context` thì ghi `null`.
- Thêm selector `selectUserContext(state): UserContext | null` ánh xạ `user` + `sessionContext` sang `UserContext` của `@repo/shared-types` (`null → undefined`).
- **Sau khi Phase 2A merge:** `refreshHandler` (Phase 1) và luồng login truyền `body.context` vào `setAuth`. Đây là thay đổi duy nhất cần làm khi backend sẵn sàng.

### Bước 2: Cài `@casl/react`

- `pnpm --filter @repo/web add @casl/react @casl/ability`.
- Version `@casl/ability` phải trùng với version trong `@repo/shared-types` (kiểm tra `pnpm why @casl/ability` chỉ ra 1 version).

### Bước 3: Context + hook thuần (không đọc store)

- **Vị trí tạo mới:** `apps/web/src/lib/auth/ability-context.ts`, `apps/web/src/lib/auth/index.ts`

  ```typescript
  export const AbilityContext = createContext<AppAbility | null>(null);

  export function useAbility(): AppAbility {
    const ability = useContext(AbilityContext);
    if (!ability) throw new Error('useAbility must be used within AbilityProvider');
    return ability;
  }
  ```

### Bước 4: `AbilityProvider` đọc store

- **Vị trí tạo mới:** `apps/web/src/entities/session/ability-provider.tsx` (export qua `entities/session/index.ts`).
- **Logic:**
  1. Tạo **một** instance ability bằng `useState(() => defineAnonymousAbility())`.
  2. `useEffect` theo `selectUserContext`: khi thay đổi, gọi `ability.update(defineAbilityFor(ctx).rules)` (hoặc rules anonymous khi `null`). Giữ nguyên instance để component con đang subscribe không mất tham chiếu.
  3. Bọc trong `AppProviders` ([`apps/web/src/app/providers.tsx`](../apps/web/src/app/providers.tsx)).

### Bước 5: Component `<CanAction />`

- **Vị trí tạo mới:** `apps/web/src/shared/ui/can-action.tsx` (import `useAbility` từ `@/lib/auth` — hợp lệ với luật layer).
- **Đặc tả:**

  ```tsx
  interface CanActionProps<S extends Subject> {
    action: Action;
    subject: S;
    data?: SubjectShapes[S]; // instance cho ABAC; bọc bằng subject(S, data) bên trong
    mode?: 'hide' | 'disable'; // mặc định 'hide'
    reason?: string; // nội dung tooltip ở chế độ 'disable'
    fallback?: ReactNode; // chỉ dùng ở chế độ 'hide'
    children: ReactElement<{ disabled?: boolean }>;
  }
  ```

- Chế độ `disable`: `cloneElement(children, { disabled: true, 'aria-disabled': true })` và bọc tooltip hiển thị `reason`. Tooltip phải hiện khi hover **và** khi focus bằng bàn phím. Vì nút `disabled` không nhận sự kiện, tooltip gắn vào phần tử bọc ngoài.
- `data` có type theo `SubjectShapes`, không dùng `Record<string, unknown>`.

### Bước 6: Nâng cấp `RouteGuard`

- **Vị trí sửa đổi:** `apps/web/src/app/components/route-guard.tsx`
- Thêm prop `checkAbility?: (ability: AppAbility) => boolean`.
- Thứ tự kiểm tra: `status === 'initializing'` → `PageLoader`; chưa đăng nhập → `/login`; sai `allowedRoles` → `/`; `checkAbility` trả `false` → `/`.

---

## 3. DANH SÁCH FILE ẢNH HƯỞNG

**Backend + Contract:** xem [Phase 2A](./02a-backend-session-context.md).

**Frontend:**

- `apps/web/package.json`
- `apps/web/src/entities/session/store.ts`
- `apps/web/src/entities/session/ability-provider.tsx` _(Mới)_
- `apps/web/src/entities/session/index.ts`
- `apps/web/src/lib/auth/ability-context.ts` _(Mới)_
- `apps/web/src/lib/auth/index.ts` _(Mới)_
- `apps/web/src/shared/ui/can-action.tsx` _(Mới)_
- `apps/web/src/shared/ui/index.ts`
- `apps/web/src/app/providers.tsx`
- `apps/web/src/app/components/route-guard.tsx`

**Test** (mã case theo mục 3.4 của [`05-testing-and-verification.md`](./05-testing-and-verification.md)):

- `packages/shared-types/test/ability.test.ts` _(Mới — A1–A6)_
- `apps/web/test/ability-provider.test.tsx` _(Mới — P1–P5)_
- `apps/web/test/route-guard.test.tsx` _(Mới — G1–G4)_

---

## 4. TIÊU CHÍ NGHIỆM THU (DEFINITION OF DONE - DoD)

- [ ] **DoD-02.0**: Store và Provider dùng type `SessionContext` từ `@repo/shared-types`. `sessionContext = null` cho ra ability không có quyền vendor, và app không lỗi. Kiểm chứng: P6.
- [ ] **DoD-02.1**: `@casl/react` cài xong; chỉ có 1 version `@casl/ability` trong lockfile; build và typecheck xanh.
- [ ] **DoD-02.2**: `AbilityProvider` cập nhật quyền (cùng một instance, qua `ability.update`) khi `user` hoặc `sessionContext` đổi. Kiểm chứng: P1.
- [ ] **DoD-02.3**: `useAbility()` kiểm tra được quyền theo instance: owner vendor A sửa được Product của A, **không** sửa được Product của B. Kiểm chứng: A3, P5.
- [ ] **DoD-02.4**: `<CanAction />` đúng ở cả 2 chế độ: `hide` không render DOM; `disable` render `disabled` + tooltip hiện khi hover và focus. Kiểm chứng: P3, P4.
- [ ] **DoD-02.5**: `RouteGuard` hỗ trợ `allowedRoles` + `checkAbility`, và không redirect khi đang khởi tạo phiên. Kiểm chứng: G1–G4.
- [ ] **DoD-02.6**: Rule CASL có unit test cho Anonymous, Customer, Vendor Owner, Vendor Staff, Platform Admin. Kiểm chứng: A1–A6.
- [ ] **DoD-02.7**: Lint `boundaries` xanh: `lib/auth` không import `entities`; `shared/ui` chỉ import `lib`/`config`.
- [ ] **DoD-02.8** _(chỉ sau khi Phase 2A merge)_: Login và refresh ghi `body.context` vào store; owner thấy được nút quản lý gian hàng với dữ liệu thật. Kiểm chứng: E2E thủ công.
