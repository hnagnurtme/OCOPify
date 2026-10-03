# GIAI ĐOẠN 1: QUẢN LÝ PHIÊN ĐĂNG NHẬP & TOKEN LIFECYCLE

> **Mã Phase:** `PHASE-01`  
> **Độ ưu tiên:** `CRITICAL`  
> **Trạng thái:** `PLANNED`  
> **Phụ thuộc:** Bước 0 của [`05-testing-and-verification.md`](./05-testing-and-verification.md) (hạ tầng test) phải xong trước.  
> **Mục tiêu:** Khôi phục phiên đăng nhập tự động khi F5/reload trang (Auth Rehydration) và xây dựng 401 Interceptor tự động làm mới token trong `apiClient`, **không bao giờ gửi cùng một refresh token hai lần**.

---

## 1. PHÂN TÍCH HIỆN TRẠNG & NGUYÊN NHÂN GỐC RỄ (ROOT CAUSE)

1. **Mất phiên khi F5 (In-RAM State Loss)**:
   - File [`apps/web/src/entities/session/store.ts`](../apps/web/src/entities/session/store.ts) lưu `accessToken` và `user` hoàn toàn trong RAM của Zustand.
   - Khi reload trang, toàn bộ state về `null`.
   - Backend gửi refresh token qua cookie `httpOnly` `refresh_token` (`path=/api/v1/auth`, `SameSite=Lax`), nhưng Frontend không kích hoạt luồng kiểm tra phiên khi khởi chạy.

2. **Thiếu 401 Interceptor**:
   - Trong [`apps/web/src/lib/http/client.ts`](../apps/web/src/lib/http/client.ts), khi request nhận `401`, `handleError` chỉ gọi `unauthorizedHandler?.()` (xóa token, logout) mà không thử refresh.

3. **Backend thu hồi cả family khi refresh token bị dùng lại** ([`session.service.ts`](../apps/api/src/modules/auth/session.service.ts) `rotate()`):
   - Một refresh token đến lần thứ 2 → thu hồi **toàn bộ** family → trả `401 TOKEN_REUSE_DETECTED`.
   - Vì vậy mọi lần gọi refresh song song đều đăng xuất người dùng. Có 3 nguồn gây song song:
     - `main.tsx` bọc app trong `<StrictMode>`: ở dev, effect chạy 2 lần → hook khởi tạo gọi refresh 2 lần.
     - Lúc bootstrap, hook khởi tạo và interceptor (query đầu tiên nhận 401) cùng gọi refresh.
     - 2 tab F5 cùng lúc: cả 2 gửi cùng cookie. Mutex trong RAM không chia sẻ giữa các tab.

4. **CSRF double-submit** ([`csrf.middleware.ts`](../apps/api/src/core/middleware/csrf.middleware.ts)):
   - `POST /api/v1/auth/refresh` phải gửi header `x-csrf-token` khớp cookie `csrf_token`.
   - Mỗi lần refresh, server cấp CSRF cookie **mới**. Request retry phải đọc cookie mới (`buildHeaders` hiện đọc cookie tại thời điểm build, nên chỉ cần build lại header khi retry).

5. **`RouteGuard` không biết phiên đang khởi tạo**:
   - F5 tại `/vendor/apply` → `isAuthenticated=false` lúc mount → guard redirect `/login` trước khi refresh trả về.

6. **Ràng buộc kiến trúc** (`boundaries/element-types` trong `@repo/eslint-config/react`):
   - `lib` chỉ được import `config`. Vì vậy `lib/http` **không được** import `useAuthStore` (`entities`). Mọi tương tác với store phải đi qua callback được đăng ký từ `main.tsx` (giống `setTokenProvider` hiện có).

---

## 2. KẾ HOẠCH TRIỂN KHAI CHI TIẾT (STEP-BY-STEP)

### Bước 1: Mở rộng session store với trạng thái khởi tạo

- **Vị trí sửa đổi:** `apps/web/src/entities/session/store.ts`
- Thêm `status: 'initializing' | 'authenticated' | 'anonymous'`. Giá trị ban đầu là `'initializing'`.
- `isAuthenticated` giữ lại như selector dẫn xuất (`status === 'authenticated'`) để không phá code cũ.
- `setAuth` → `authenticated`; `clearAuth` → `anonymous`.

### Bước 2: Hàm refresh dùng chung (single-flight + cross-tab lock)

- **Vị trí tạo mới:** `apps/web/src/lib/http/refresh.ts`
- **Hợp đồng:**

  ```typescript
  export type RefreshOutcome =
    | { kind: 'refreshed'; accessToken: string; user: unknown }
    | { kind: 'unauthenticated' } // 401 UNAUTHENTICATED: chưa đăng nhập / hết hạn
    | { kind: 'reuse-detected' } // 401 TOKEN_REUSE_DETECTED: family bị thu hồi
    | { kind: 'unavailable' }; // 429 / 5xx / lỗi mạng: KHÔNG được logout

  export function refreshSession(): Promise<RefreshOutcome>;
  export function setRefreshHandler(handler: (outcome: RefreshOutcome) => void): void;
  ```

- **Logic:**
  1. **Single-flight trong tab:** giữ một biến `inFlight: Promise<RefreshOutcome> | null`. Nếu đang có promise thì trả về promise đó. Xóa `inFlight` trong `finally`.
  2. **Khóa giữa các tab:** bọc lời gọi mạng trong `navigator.locks.request('ocopify-refresh', ...)`. Bên trong lock, nếu tab khác vừa refresh xong (tín hiệu qua BroadcastChannel ở Bước 5 kèm `accessToken` mới), dùng kết quả đó và **không** gửi refresh nữa. Trình duyệt không hỗ trợ `navigator.locks` → bỏ qua lock (chấp nhận rủi ro, ghi log).
  3. Gọi `fetch` trực tiếp (không qua `rawRequest`, để tránh interceptor tự gọi chính nó): `POST /api/v1/auth/refresh`, `credentials: 'include'`, header `x-csrf-token` từ cookie.
  4. Phân loại kết quả theo `status` + `code` của Problem Details thành `RefreshOutcome`.
  5. Gọi `refreshHandler(outcome)` đúng 1 lần cho mỗi lần refresh thật.
- **Đăng ký handler tại `main.tsx`:**
  - `refreshed` → `useAuthStore.getState().setAuth(accessToken, user)`.
  - `unauthenticated` → `clearAuth()`.
  - `reuse-detected` → `clearAuth()` + phát sự kiện để UI hiển thị cảnh báo bảo mật ("Phiên đăng nhập đã bị thu hồi vì lý do an toàn").
  - `unavailable` → không đổi store. Nếu store đang `initializing` thì chuyển sang `anonymous` để app không treo ở loader.

### Bước 3: 401 Interceptor trong `rawRequest`

- **Vị trí sửa đổi:** `apps/web/src/lib/http/client.ts`
- **Logic** (thay cho mẫu `isRefreshing` + `refreshSubscribers` cũ, vốn không reject hàng đợi khi refresh thất bại):

  ```typescript
  // Trong rawRequest, sau khi nhận response:
  if (response.status === HTTP_STATUS.UNAUTHORIZED && !options.skipAuthRefresh && !isRetry) {
    const outcome = await refreshSession(); // mọi request 401 đồng thời dùng chung 1 promise
    if (outcome.kind === 'refreshed') {
      return rawRequest<T>(endpoint, { ...options, isRetry: true }); // build lại header: token + CSRF mới
    }
    // unauthenticated / reuse-detected / unavailable: rơi xuống handleError → reject ApiError
  }
  ```

- Quy tắc:
  - Request đã retry (`isRetry`) mà vẫn `401` → không retry nữa.
  - Chỉ `401` mới kích hoạt refresh. `403` thì không.
  - `handleError` **không** gọi `unauthorizedHandler` cho `401` nữa. Việc logout do `refreshHandler` quyết định, nên chỉ xảy ra **1 lần** cho mỗi đợt refresh thất bại, kể cả khi nhiều request cùng 401.
  - Body là `string` hoặc `FormData` gửi lại được. Không hỗ trợ retry body dạng `ReadableStream` (ghi rõ trong JSDoc).
- Thêm `resetHttpClientForTests()` (chỉ dùng trong test) để reset `inFlight`, handler, provider.

### Bước 4: Khởi tạo phiên khi app mount

- **Vị trí tạo mới:** `apps/web/src/features/auth/api/use-init-auth-session.ts`
- **Logic:**
  1. Nếu store `status === 'initializing'` → gọi `refreshSession()` (cùng hàm với interceptor, nên StrictMode mount 2 lần hay query 401 song song cũng chỉ ra **1** request).
  2. Kết quả được `refreshHandler` ghi vào store. Hook không tự ghi store để tránh 2 nguồn sự thật.
  3. Không hiển thị toast lỗi trong mọi trường hợp.
- Gắn hook trong `apps/web/src/app/app.tsx`. Trong lúc `initializing`, render `PageLoader` thay cho router (tránh FOUC).

### Bước 5: `RouteGuard` chờ khởi tạo

- **Vị trí sửa đổi:** `apps/web/src/app/components/route-guard.tsx`
- `status === 'initializing'` → render `PageLoader`, **không** redirect.
- `status === 'anonymous'` → `<Navigate to="/login" state={{ from: location }} replace />` để sau khi đăng nhập quay lại đúng trang.

### Bước 6: Đồng bộ phiên giữa các tab

- **Vị trí tạo mới:** `apps/web/src/entities/session/sync.ts`
- Dùng `BroadcastChannel('ocopify_session')`. Message:
  - `{ type: 'logout' }` → tab nhận gọi `clearAuth()`.
  - `{ type: 'refreshed', accessToken, user }` → tab nhận gọi `setAuth(...)`. Tín hiệu này cũng được `refreshSession()` dùng để bỏ qua refresh trùng (Bước 2.2).
- Đóng channel khi unmount. Không phát lại message nhận được (tránh vòng lặp).

---

## 3. DANH SÁCH FILE ẢNH HƯỞNG

- `apps/web/src/lib/http/client.ts`
- `apps/web/src/lib/http/refresh.ts` _(Mới)_
- `apps/web/src/lib/http/types.ts`
- `apps/web/src/entities/session/store.ts`
- `apps/web/src/entities/session/sync.ts` _(Mới)_
- `apps/web/src/entities/session/index.ts`
- `apps/web/src/main.tsx`
- `apps/web/src/app/app.tsx`
- `apps/web/src/app/components/route-guard.tsx`
- `apps/web/src/features/auth/api/use-init-auth-session.ts` _(Mới)_
- `apps/web/test/http-client-refresh.test.ts` _(Mới — case R1–R10)_
- `apps/web/test/auth-rehydration.test.tsx` _(Mới — case H1–H8)_
- `apps/web/test/session-sync.test.ts` _(Mới — case S1–S3)_

Mã case được định nghĩa tại mục 3.1–3.3 của [`05-testing-and-verification.md`](./05-testing-and-verification.md).

---

## 4. TIÊU CHÍ NGHIỆM THU (DEFINITION OF DONE - DoD)

- [ ] **DoD-01.1**: Đăng nhập → F5 → phiên vẫn còn, kể cả khi F5 tại route được bảo vệ (`/vendor/apply`). Kiểm chứng: H1, H6, E2E #1, #5.
- [ ] **DoD-01.2**: Trong lúc khởi tạo phiên, hiển thị `PageLoader`; `RouteGuard` không redirect. Kiểm chứng: H5, G4.
- [ ] **DoD-01.3**: Chưa đăng nhập hoặc cookie hết hạn → về trạng thái khách êm, không toast lỗi. `429`/`5xx`/lỗi mạng **không** đăng xuất người dùng. Kiểm chứng: H2, H8, R6.
- [ ] **DoD-01.4**: Endpoint refresh được gọi **đúng 1 lần** khi: 3 request 401 đồng thời (R2); StrictMode mount 2 lần (H3); khởi tạo + query 401 cùng lúc (H4); 2 tab F5 cùng lúc (E2E #3).
- [ ] **DoD-01.5**: Refresh thất bại → mọi request đang chờ đều reject (không treo), logout xảy ra đúng 1 lần. `TOKEN_REUSE_DETECTED` hiển thị cảnh báo bảo mật riêng. Kiểm chứng: R3, R7.
- [ ] **DoD-01.6**: Request refresh mang `x-csrf-token`; request retry dùng CSRF cookie mới. Kiểm chứng: R8.
- [ ] **DoD-01.7**: Đăng xuất ở tab 1 → tab 2 về trạng thái khách. Kiểm chứng: S1–S3, E2E #2.
- [ ] **DoD-01.8**: `lib/http` không import `entities`/`features` (lint `boundaries` xanh).
