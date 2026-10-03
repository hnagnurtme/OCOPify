# GIAI ĐOẠN 5: HẠ TẦNG KIỂM THỬ & CỔNG NGHIỆM THU TÍCH HỢP

> **Mã Phase:** `PHASE-05`  
> **Độ ưu tiên:** `HIGH`  
> **Trạng thái:** `PLANNED`  
> **Mục tiêu:** (1) Dựng hạ tầng kiểm thử đủ chặt để các DoD về chất lượng thực sự được công cụ kiểm chứng; (2) định nghĩa ma trận test bắt buộc cho từng Phase 1–4; (3) làm cổng nghiệm thu tích hợp cuối cùng bằng `just verify` + E2E smoke.

---

## 0. NGUYÊN TẮC

- **Test được viết trong chính phase tạo ra tính năng**, không dồn về cuối. DoD-01.6 và DoD-02.6 đã yêu cầu điều này. Mục 3 dưới đây là _ma trận bắt buộc_ mà mỗi phase phải hoàn thành trước khi được đánh dấu `DONE`.
- Phase 5 chỉ sở hữu: **Bước 0 (hạ tầng test, làm TRƯỚC Phase 1)**, **E2E smoke** và **cổng nghiệm thu cuối**.
- Mỗi DoD phải kiểm chứng được bằng một lệnh hoặc một test cụ thể. DoD không có công cụ kiểm chứng thì không được chấp nhận.

---

## 1. HIỆN TRẠNG (ĐÃ ĐỐI CHIẾU VỚI CODE)

### 1.1. Test hiện có tại `apps/web/test/`

`http-client.test.ts`, `shared-ui.test.tsx`, `auth-modals.test.tsx`, `register-flow.test.tsx`, `status-page.test.tsx`. Chạy bằng Vitest 4 + jsdom ([`vite.config.ts`](../apps/web/vite.config.ts)), mock `fetch` qua `vi.stubGlobal`.

### 1.2. Lỗ hổng hạ tầng khiến DoD chất lượng không kiểm chứng được

| Lỗ hổng                              | Bằng chứng                                                                                                        | Hệ quả                                                                                  |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `test/` không được typecheck         | `apps/web/tsconfig.json` có `include: ["src"]`; Vitest không typecheck                                            | Test file có thể chứa `any`, sai type fixture mà không ai phát hiện                     |
| `test/` không được lint              | `apps/web/package.json`: `"lint": "eslint src"`                                                                   | `@ts-ignore`, `any` trong test lọt qua                                                  |
| `--max-warnings=0` chỉ có ở CI       | [`ci.yml:151`](../.github/workflows/ci.yml) dùng `pnpm turbo run lint -- --max-warnings=0`; `just lint` thì không | Local xanh, CI đỏ                                                                       |
| Không có coverage                    | Không có `@vitest/coverage-v8`, không có `thresholds`                                                             | "Pass 100%" không nói lên mức độ bao phủ                                                |
| Không có E2E                         | Không có Playwright                                                                                               | jsdom không mô phỏng được cookie `httpOnly`, `path=/api/v1/auth`, `SameSite`, nhiều tab |
| State cấp module trong `client.ts`   | `tokenProvider`, `unauthorizedHandler` (và sắp tới `isRefreshing`, hàng đợi) là biến module                       | Rò state giữa các test, test chạy đơn lẻ pass nhưng chạy cả suite thì fail              |
| `defineAbilityFor` chưa có unit test | Chỉ được dùng ở `policies.guard.ts`, không có test trong `packages/shared-types/test`                             | Rule CASL dùng chung cho cả API và Web nhưng không được bảo vệ                          |

### 1.3. Ràng buộc từ backend mà test phải bám theo

- **Refresh token rotation + reuse detection** ([`session.service.ts`](../apps/api/src/modules/auth/session.service.ts) `rotate()`): một refresh token đến lần thứ 2 → **thu hồi cả family** và trả `401 TOKEN_REUSE_DETECTED`. Mọi tình huống gọi refresh song song (StrictMode double-mount, rehydration chạy cùng interceptor, 2 tab F5 cùng lúc) đều làm người dùng bị đăng xuất.
- **CSRF double-submit** ([`csrf.middleware.ts`](../apps/api/src/core/middleware/csrf.middleware.ts)): `POST /api/v1/auth/refresh` bắt buộc có header `x-csrf-token` khớp cookie `csrf_token`. Mỗi lần refresh, server cấp **CSRF cookie mới**.
- **Rate limit** (`@Throttle` trên endpoint refresh): refresh có thể nhận `429`.
- **Response envelope**: `{ data: { accessToken, user, csrfToken } }`.

---

## 2. BƯỚC 0 — HẠ TẦNG KIỂM THỬ (LÀM TRƯỚC PHASE 1)

1. **Typecheck cho test**
   - Tạo `apps/web/tsconfig.test.json` (extends `./tsconfig.json`, `include: ["src", "test"]`, `noEmit: true`).
   - Cập nhật script: `"typecheck": "tsc -b --pretty false && tsc -p tsconfig.test.json --pretty false"`.
2. **Lint cho test**
   - Đổi script thành `"lint": "eslint src test --max-warnings=0"` để local khớp CI.
   - Nếu rule `boundaries/*` không áp dụng được cho `test/`, thêm block override riêng cho `test/**` trong `apps/web/eslint.config.js`. **Không** tắt `@typescript-eslint/no-explicit-any` hoặc `ban-ts-comment`.
3. **Coverage**
   - Thêm `@vitest/coverage-v8` (cùng major với `vitest`).
   - Trong `vite.config.ts` → `test.coverage`: provider `v8`, `include: ['src/**']`, và đặt `thresholds` theo glob cho các module mới (xem mục 5).
4. **Cách ly state giữa các test**
   - `client.ts` export `resetHttpClientForTests()`: reset `tokenProvider`, `unauthorizedHandler` và trạng thái `refreshSession()` (`inFlight`, handler) ở `lib/http/refresh.ts`. Hàm chỉ dùng trong test.
   - `test/setup.ts` thêm `afterEach`: reset http client, `useAuthStore.setState(initialState, true)`, xóa cookie, `vi.unstubAllGlobals()`, `vi.useRealTimers()`.
   - `test/setup.ts` stub `fetch` mặc định: trả `401` cho `/api/v1/auth/refresh` và **throw** cho mọi URL khác chưa được mock. Mục đích: khi App gọi refresh lúc mount, các test cũ (`auth-modals`, `register-flow`) không gọi mạng thật, và test nào quên mock sẽ fail rõ ràng.
5. **Fixture typed**
   - Tạo `apps/web/test/fixtures/auth.ts`: `makeUser()`, `makeRefreshResponse()`, `problem(status, code)`. Type lấy từ `@repo/api-contract` để fixture không lệch khỏi contract.
6. **Helper render**
   - Tạo `apps/web/test/utils/render-app.tsx`: bọc `QueryClientProvider` (`retry: false`), `MemoryRouter` (`initialEntries`), `AbilityProvider` và cho phép bật `StrictMode`. Mục đích: không phải render toàn bộ `<App />` cho mỗi case.
7. **Rule test cho CASL ở package dùng chung**
   - Tạo `packages/shared-types/test/ability.test.ts` để test rule thuần, không React.

> Quyết định mở: giữ `vi.stubGlobal('fetch')` hay chuyển sang **MSW**. MSW xử lý tốt hơn kịch bản nhiều request đồng thời và gần với runtime thật, đổi lại thêm 1 dev dependency. Mặc định: giữ `stubGlobal` + helper `mockRoutes()` tự viết. Chuyển sang MSW nếu test của Phase 1 trở nên khó đọc.

---

## 3. MA TRẬN TEST BẮT BUỘC THEO PHASE

### 3.1. Phase 1 — 401 Interceptor (`apps/web/test/http-client-refresh.test.ts`)

| #   | Case                                     | Kỳ vọng                                                                                                                           |
| --- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Request A nhận 401, refresh 200          | A được retry đúng 1 lần với `Authorization: Bearer <new>` và trả data                                                             |
| R2  | A, B, C đồng thời nhận 401               | Refresh được gọi **đúng 1 lần**; cả 3 retry thành công                                                                            |
| R3  | A, B, C nhận 401, refresh thất bại (401) | Cả 3 **reject** với `ApiError` (không treo — dùng timeout để chứng minh); `unauthorizedHandler` gọi **đúng 1 lần**; hàng đợi rỗng |
| R4  | Chính request refresh nhận 401           | Không retry, không gọi refresh lồng nhau                                                                                          |
| R5  | Request đã retry vẫn nhận 401            | Dừng, không retry lần 2 (cờ `_retry`)                                                                                             |
| R6  | Refresh nhận `429` / `5xx` / lỗi mạng    | Request gốc reject; **không** gọi `clearAuth`/`unauthorizedHandler`                                                               |
| R7  | Refresh nhận `401 TOKEN_REUSE_DETECTED`  | `clearAuth` + phát tín hiệu riêng (để UI hiển thị cảnh báo bảo mật), khác với `UNAUTHENTICATED`                                   |
| R8  | CSRF                                     | Request refresh có `x-csrf-token` = cookie hiện tại; request retry dùng **cookie mới** do refresh trả về                          |
| R9  | Retry request có body `FormData`         | Body được gửi lại nguyên vẹn                                                                                                      |
| R10 | Request 403                              | Không kích hoạt refresh                                                                                                           |

### 3.2. Phase 1 — Auth Rehydration (`apps/web/test/auth-rehydration.test.tsx`)

| #   | Case                                                | Kỳ vọng                                                                       |
| --- | --------------------------------------------------- | ----------------------------------------------------------------------------- |
| H1  | Refresh 200 lúc bootstrap                           | Store có `user` + `accessToken`; UI hiển thị `fullName`                       |
| H2  | Refresh 401 (chưa đăng nhập)                        | Trạng thái khách; không có toast lỗi; không redirect khỏi trang public        |
| H3  | Render dưới `<StrictMode>`                          | Endpoint refresh được gọi **đúng 1 lần**                                      |
| H4  | Rehydration đang chạy, đồng thời một query nhận 401 | Cả hai dùng **chung một promise refresh** (refresh gọi 1 lần)                 |
| H5  | Trong lúc refresh chưa xong                         | Hiển thị `PageLoader` (DoD-01.2)                                              |
| H6  | F5 tại `/vendor/apply` khi cookie còn hạn           | `RouteGuard` **chờ** init xong rồi mới quyết định; không redirect về `/login` |
| H7  | F5 tại `/vendor/apply` khi cookie hết hạn           | Sau init → redirect `/login`                                                  |
| H8  | Refresh `429`/`5xx` lúc bootstrap                   | Không `clearAuth`; ứng dụng vẫn dùng được ở chế độ khách, có thể thử lại      |

### 3.3. Phase 1 — Cross-tab sync (`apps/web/test/session-sync.test.ts`)

| #   | Case                                             | Kỳ vọng                              |
| --- | ------------------------------------------------ | ------------------------------------ |
| S1  | Nhận message logout từ `BroadcastChannel` (mock) | `clearAuth()` được gọi               |
| S2  | Tab hiện tại logout                              | Message được phát đúng 1 lần         |
| S3  | Unmount                                          | Channel được đóng, không rò listener |

> Tình huống 2 tab F5 cùng lúc (cùng gửi một refresh token) **không** test được trong jsdom. Xem E2E ở mục 4 và blocker B1 ở mục 6.

### 3.4. Phase 2 — CASL

**Rule thuần** — `packages/shared-types/test/ability.test.ts`:

| #   | Case                                              | Kỳ vọng                                                                                       |
| --- | ------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| A1  | Anonymous                                         | Không có quyền nào                                                                            |
| A2  | `CUSTOMER`                                        | `create VendorApplication` của chính mình; **không** `update` hồ sơ có `applicantUserId` khác |
| A3  | Vendor Owner của vendor A                         | `update Product {vendorId: A}` được; `update Product {vendorId: B}` **bị chặn**               |
| A4  | Membership `STAFF` hoặc không có `activeVendorId` | Không có quyền quản lý Product/Order                                                          |
| A5  | `PLATFORM_ADMIN`                                  | `manage all`                                                                                  |
| A6  | ≥ 2 membership, `activeVendorId` không có         | Không có quyền quản lý Product/Order/Payout của vendor nào                                    |

**Wiring React** — `apps/web/test/ability-provider.test.tsx` (dùng component harness trong test, không phụ thuộc nút trong UI sản phẩm):

| #   | Case                                                         | Kỳ vọng                                                        |
| --- | ------------------------------------------------------------ | -------------------------------------------------------------- |
| P1  | User thay đổi trong store (login → logout → login role khác) | Ability được tính lại, UI cập nhật                             |
| P2  | `useAbility()` ngoài Provider                                | Throw lỗi rõ ràng                                              |
| P3  | `<CanAction mode="hide">` không có quyền                     | Không render DOM; render `fallback` nếu có                     |
| P4  | `<CanAction mode="disable">` không có quyền                  | Con có `disabled`; tooltip giải thích hiển thị khi hover/focus |
| P5  | `<CanAction>` với `data` instance (ABAC)                     | Kết quả phụ thuộc điều kiện của instance, không chỉ role       |
| P6  | `sessionContext = null` (trước khi Phase 2A merge)           | Ability không có quyền vendor; app không lỗi                   |

**RouteGuard** — `apps/web/test/route-guard.test.tsx`:

| #   | Case                       | Kỳ vọng                                            |
| --- | -------------------------- | -------------------------------------------------- |
| G1  | Chưa đăng nhập             | Redirect `/login`                                  |
| G2  | Sai `allowedRoles`         | Redirect `/`                                       |
| G3  | `checkAbility` trả `false` | Redirect `/`                                       |
| G4  | Đang init session          | Render `PageLoader`, không redirect (trùng với H6) |

### 3.5. Phase 3 — UI cleanup (mở rộng `apps/web/test/auth-modals.test.tsx`)

| #   | Case                                     | Kỳ vọng                                                                                                               |
| --- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| U1  | Click "Cần hỗ trợ?"                      | `SupportModal` mở (`role="dialog"`), có hotline + email; đóng bằng nút đóng và phím `Esc`; focus trả về nút kích hoạt |
| U2  | Click nút Google khi chưa cấu hình OAuth | Có toast `info` **hoặc** nút ở trạng thái `disabled` kèm nhãn "Sắp ra mắt"                                            |

> DoD-03.1 (không còn `href="#..."`) kiểm bằng **lint** (`jsx-a11y/anchor-is-valid` đã có trong preset) thay vì viết test.

### 3.6. Phase 4 — Routing & Onboarding (`apps/web/test/vendor-onboarding-routing.test.tsx`)

| #   | Case                                                                  | Kỳ vọng                                                                                          |
| --- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| O1  | Khách vào `/vendor/apply`                                             | Redirect `/login`                                                                                |
| O2  | `CUSTOMER` vào `/vendor/apply`, `GET /vendor-applications/me` trả 404 | Màn hình giới thiệu + nút "Bắt đầu đăng ký"                                                      |
| O3  | Hồ sơ `DRAFT` / `SUBMITTED` / `NEED_INFO` / `APPROVED`                | Lần lượt: Wizard / màn chờ duyệt + nút rút hồ sơ / ghi chú phản hồi / chuyển `/vendor/dashboard` |
| O4  | Non-admin vào `/admin`                                                | Redirect `/`                                                                                     |
| O5  | Link trong Sidebar                                                    | Dùng `NavLink`, có class active, không reload trang                                              |

---

## 4. E2E SMOKE (PLAYWRIGHT — CHẠY VỚI API THẬT)

Chỉ phủ những gì jsdom không làm được. Giữ ở mức smoke, tối đa 5 kịch bản:

1. Đăng nhập → F5 → vẫn đăng nhập (DoD-01.1).
2. Mở 2 tab → logout ở tab 1 → tab 2 về trạng thái khách (DoD-01.5).
3. Mở 2 tab → F5 đồng thời cả 2 → **cả 2 vẫn đăng nhập**, backend không trả `TOKEN_REUSE_DETECTED`.
4. Access token hết hạn giữa phiên (TTL ngắn ở môi trường test) → thao tác tiếp tục bình thường.
5. Deep link `/vendor/apply` sau F5 → không bị đá về `/login`.

> Nếu chưa kịp dựng Playwright trong đợt này: chuyển 5 kịch bản trên thành **checklist test thủ công bắt buộc**, đính kèm kết quả vào PR. Không bỏ qua.

---

## 5. CỔNG NGHIỆM THU CUỐI

Chạy từ root, theo thứ tự:

```bash
just verify   # format-check → lint → typecheck → test → build → audit
```

Bổ sung khi PR chạm vào backend auth:

```bash
pnpm test:integration   # cần Postgres + Redis (just up)
```

Ngưỡng coverage (`test.coverage.thresholds` trong `apps/web/vite.config.ts`):

| Glob                                 | Lines | Branches |
| ------------------------------------ | ----- | -------- |
| `src/lib/http/**`                    | 90%   | 85%      |
| `src/lib/auth/**`                    | 90%   | 85%      |
| `src/app/components/route-guard.tsx` | 100%  | 100%     |
| `src/features/auth/api/**`           | 85%   | 80%      |

---

## 6. BLOCKER ĐÃ CHUYỂN VỀ PHASE SỞ HỮU

Các điểm dưới đây là điều kiện để ma trận test ở mục 3 viết được. Phase 5 không tự sửa; cách xử lý đã được ghi vào plan của phase tương ứng.

| Mã  | Vấn đề                                                                   | Xử lý tại                                                                                                                | Case phụ thuộc     |
| --- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| B1  | Refresh song song làm backend thu hồi cả family (`TOKEN_REUSE_DETECTED`) | [Phase 1 — Bước 2](./01-auth-lifecycle-and-token.md): `refreshSession()` single-flight + `navigator.locks`               | H3, H4, R2, E2E #3 |
| B2  | Hàng đợi refresh cũ không reject khi thất bại                            | [Phase 1 — Bước 3](./01-auth-lifecycle-and-token.md): mọi request 401 `await` chung một promise                          | R3                 |
| B3  | `RouteGuard` redirect trước khi khởi tạo phiên xong                      | [Phase 1 — Bước 1, 5](./01-auth-lifecycle-and-token.md): `status: 'initializing' \| 'authenticated' \| 'anonymous'`      | H6, G4             |
| B4  | Client không có `activeVendorId`/`activeVendorRole`/`memberships`        | [Phase 2A](./02a-backend-session-context.md) (backend, test C1–C7) + [Phase 2 — Bước 1](./02-casl-abac-authorization.md) | A3, A6, P5, P6     |
| B5  | Không phân loại lỗi refresh                                              | [Phase 1 — Bước 2](./01-auth-lifecycle-and-token.md): `RefreshOutcome`                                                   | R6, R7, H8         |

---

## 7. DANH SÁCH FILE ẢNH HƯỞNG

**Hạ tầng (Phase 5 sở hữu):**

- `apps/web/package.json` _(script `lint`, `typecheck`; devDependency `@vitest/coverage-v8`)_
- `apps/web/tsconfig.test.json` _(Mới)_
- `apps/web/eslint.config.js` _(override cho `test/**` nếu cần)_
- `apps/web/vite.config.ts` _(coverage + thresholds)_
- `apps/web/test/setup.ts`
- `apps/web/test/fixtures/auth.ts` _(Mới)_
- `apps/web/test/utils/render-app.tsx` _(Mới)_
- `apps/web/src/lib/http/client.ts` _(thêm `resetHttpClientForTests`; logic interceptor thuộc Phase 1)_
- `e2e/` hoặc `apps/web/e2e/` _(Mới — nếu dựng Playwright)_

**Test (do từng phase viết theo ma trận ở mục 3):**

- `apps/web/test/http-client-refresh.test.ts` _(Phase 1)_
- `apps/web/test/auth-rehydration.test.tsx` _(Phase 1)_
- `apps/web/test/session-sync.test.ts` _(Phase 1)_
- `packages/shared-types/test/ability.test.ts` _(Phase 2)_
- `apps/api/src/modules/auth/__tests__/auth.service.spec.ts` _(Phase 2A — C1–C7)_
- `apps/web/test/ability-provider.test.tsx` _(Phase 2)_
- `apps/web/test/route-guard.test.tsx` _(Phase 2)_
- `apps/web/test/auth-modals.test.tsx` _(Phase 3 — mở rộng)_
- `apps/web/test/vendor-onboarding-routing.test.tsx` _(Phase 4)_

---

## 8. TIÊU CHÍ NGHIỆM THU (DEFINITION OF DONE - DoD)

- [ ] **DoD-05.1**: Bước 0 hoàn tất **trước khi bắt đầu Phase 1**: `test/` được typecheck và lint; `just lint` dùng `--max-warnings=0` giống CI; fetch chưa mock sẽ làm test fail.
- [ ] **DoD-05.2**: Toàn bộ case trong ma trận mục 3 tồn tại và pass. Mỗi case được gắn mã (R1, H3, A3…) trong tên test để truy vết.
- [ ] **DoD-05.3**: Coverage đạt ngưỡng ở mục 5. `pnpm --filter @repo/web test -- --coverage` exit code `0`.
- [ ] **DoD-05.4**: `just verify` exit code `0` trên máy local và job CI tương ứng xanh.
- [ ] **DoD-05.5**: Không có `any`, `@ts-ignore`, `@ts-expect-error` không kèm lý do, hoặc ép kiểu `as unknown as` trong `src/` và `test/`. Được kiểm chứng bằng lint (không phải review thủ công).
- [ ] **DoD-05.6**: Test suite chạy 3 lần liên tiếp đều xanh (không flaky); chạy riêng lẻ từng file cũng xanh (không phụ thuộc thứ tự).
- [ ] **DoD-05.7**: 5 kịch bản E2E ở mục 4 pass. Nếu chưa có Playwright, kết quả checklist thủ công được đính kèm PR.
- [ ] **DoD-05.8**: Các test cũ (`auth-modals`, `register-flow`, `shared-ui`, `status-page`, `http-client`) vẫn pass mà không phải nới lỏng assertion.
