# Handoff — Vendor Onboarding, bước 1–5 của `plan/01-plan.md`

> **Viết cho:** phiên làm việc tiếp theo (người hoặc agent) nhận lại nhánh này.
>
> **Ngày:** 2026-10-16. **Nhánh:** `feat/vendor`. Đã commit thành 9 commit; `git log --oneline eb4b6f0..HEAD` là toàn bộ phiên này.
>
> **Đọc kèm:** [`plan/01-plan.md`](01-plan.md) là kế hoạch gốc, §13 là thứ tự 11 bước. Tài liệu này nói **đã làm đến đâu**, **chỗ nào đang vỡ**, và **việc tiếp theo là gì**.

---

## 1. Trạng thái một dòng

Bước 1–5 của §13 **xong và xanh**. Mọi gate đều pass.

| Gate                                    | Trạng thái                                                   |
| :-------------------------------------- | :----------------------------------------------------------- |
| `pnpm lint`                             | ✅ 7/7 package                                               |
| `pnpm typecheck`                        | ✅ 7/7 package                                               |
| `pnpm test`                             | ✅ 356 test — api 236, web 98, shared-types 22               |
| `pnpm --filter web build`               | ✅                                                           |
| `node scripts/check-ui-conventions.mjs` | ⚠️ 864 vi phạm, **0 trong code mới** (nợ cũ, xem plan §2.7b) |
| i18n vi/en parity                       | ✅ 7 namespace, 527 key, khớp tuyệt đối                      |

**Cập nhật 2026-11-06 — `/vendor/settings`:** card "Thay đổi tài khoản ngân hàng" (Figma `497:42421`) đã thi công hai đầu theo [`plan/11`](11-vendor-settings-bank-change.md) và DR-0053: migration `0046` (`vendor_payout_accounts`), `core/otp`, năm endpoint `/vendor/bank-account`, nhóm thứ năm của `Mức độ hoàn thiện`. Chưa commit; xem `docs/ai/LANES.md` đợt tám.

**Việc đầu tiên của phiên sau:** lane `vendor` — nối bước 4 của wizard vào reference data đã có. Lane `contract` đã xong phần backend ngày 2026-10-17: `GET /api/v1/provinces` (đã có từ trước), `GET /api/v1/wards?provinceCode=` và `GET /api/v1/banks` (mới), cộng hai quyết định đã chốt — địa chỉ lấy hàng hai cấp ([DR-0002](../docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md)) và danh mục ngân hàng trong bảng `banks` ([DR-0003](../docs/ai/decisions/0003-danh-muc-ngan-hang-nhan-tien.md)). `TODO(provinces)` không còn trong code.

Hai thứ lane `vendor` phải làm vì lane `contract` không được chạm file của lane khác: thay `PAYOUT_BANKS` trong `features/vendor-onboarding/banks.ts` bằng `GET /api/v1/banks`, và gửi `bankCode` thay vì gửi mã ngân hàng vào `bankName`. Chi tiết: `docs/ai/LANES.md` §4e.

Dữ liệu tham chiếu là dữ liệu thật, không phải bảng rỗng: `apps/api/data/administrative-units.json` nay nằm trong repo và `just db-seed-master` nạp 34 tỉnh thành, 3.321 phường/xã và 40 ngân hàng ([DR-0005](../docs/ai/decisions/0005-nguon-du-lieu-hanh-chinh.md)). Cùng lần đó, hằng số tỉnh thành được sửa về đúng 34 đơn vị — nó từng có 40 dòng, gồm tám tỉnh đã sáp nhập.

Một lỗ bảo mật ngoài phạm vi plan cũng đã bịt trong lane này: `vendor_collections`, `vendor_collection_products` và `vendor_vouchers` không có RLS kể từ migration `0013`, nên một phiên `accessMode: 'vendor'` đọc và ghi được nội dung của mọi gian hàng khác. Migration `0017` cách ly cả ba theo `app.vendor_id` ([DR-0004](../docs/ai/decisions/0004-rls-cho-ba-bang-vendor-content.md)).

## 2. Đã xong, có thể tin được

### Bước 1 — Backend trả `context` (blocker cũ, đã mở)

`AuthBody.context` và `MeBody.context` nay có mặt trên `/auth/login`, `/auth/refresh`, `/auth/me`. Tính bằng `AuthorizationContextService.resolveUserContext(user.id, user.role, user.vendorId)` — **cùng hàm, cùng đầu vào** với `JwtAuthGuard`, nên ability client dựng không thể lệch ability API cưỡng chế. Có test khẳng định đúng ba tham số đó.

Chuỗi đi hết: `refresh.ts` → `main.tsx` handler → `useAuthStore.setAuth` → `AbilityProvider` → `defineAbilityFor`. Test `H9` trong `auth-rehydration.test.tsx` chứng minh một refresh mang vendor context làm `activeVendorId` xuất hiện trong store.

Dọn kèm: bỏ hết `as never` trên đường này, thêm `lib/http/session-user.ts` làm một shape duy nhất cho user, `broadcastRefreshed` nay mang cả `context` (thiếu nó thì tab thứ hai mất quyền vendor một mình).

### Bước 2 — Ability đúng tầng

| Thứ                            | Ở đâu bây giờ                                        |
| :----------------------------- | :--------------------------------------------------- |
| `AbilityContext`, `useAbility` | `apps/web/src/lib/auth/ability-context.ts`           |
| `AbilityProvider`              | `apps/web/src/entities/session/ability-provider.tsx` |
| `CanAction`                    | `apps/web/src/shared/ui/can-action.tsx`              |

`features/auth/index.ts` còn re-export cả ba để import cũ không vỡ — **xoá được** khi đã sửa hết call site.

`CanAction` viết lại: thêm `mode="disable"` (giữ control, `disabled` + `aria-disabled` + `title`), bỏ prop chết `passThrough`, bỏ `as never` bằng `Parameters<AppAbility['can']>[1]`. 4 test mới P7–P10.

### Bước 3 — Schema dùng chung + migration

`packages/shared-types/src/domain/vendor-application.schema.ts` là **nguồn duy nhất** của luật. API bọc bằng `createZodDto`, web `.pick()` theo bước. Gồm:

- `normalizeTaxId` — nhận cả `0101234567001` và `0101234567-001`, chuẩn hoá về dạng có gạch. **Câu hỏi mở số 2 của plan đã chốt.**
- `isoDateSchema` — ngày đi trên wire là `YYYY-MM-DD`, **không** phải `z.coerce.date()`: coerce không có biểu diễn OpenAPI nên contract sinh ra `unknown` và web mất field.
- `VENDOR_APPLICATION_STEPS` + `stepForField` — bản đồ field→bước, dùng cho cả wizard và modal "yêu cầu bổ sung" của admin.

Migration `apps/api/drizzle/0013_wooden_shocker.sql` **đã apply**: `hotline_zalo_enabled`, `pickup_address_province/district/ward`.

`zod` của `shared-types` phải **khớp đúng version** với `apps/api` (`3.25.76`). Lệch version → `createZodDto` mất type và `dto.productName` báo không tồn tại. Đã gặp, đã sửa.

**Lưu ý vận hành:** `packages/shared-types` build ra `dist/`, nên sau khi sửa schema phải `pnpm --filter @repo/shared-types build` trước khi `api typecheck` thấy thay đổi.

### Bước 4 — 61 primitive trong `shared/ui`

Port từ `/Users/anhnon/Viot/rts/apps/web/src/shared/ui/` (cùng gốc boilerplate, cùng bộ token). **0 vi phạm `lint-ui`** trong toàn bộ số này.

Sửa khi port, đều là lỗi thật:

- `primary-solid*` → `primary*`: ramp đó tồn tại ở `rts` vì brand vàng không thể vừa làm text vừa làm fill; xanh OCOPify làm được cả hai.
- **5 primitive không tự sinh `id`** (`input`, `textarea`, `number-field`, `datetime-field`, `select`) → `<label>` không nối được control, `getByLabelText` không tìm thấy, screen reader không đọc tên. `rts` không lộ vì form của nó luôn truyền `id`. Nay dùng `useId()`.
- `hintId` gác theo `id === undefined` nên hint không bao giờ nối được khi id tự sinh.
- `otp-input` có `id` bắt buộc → trả lại, không generate.

Viết mới 3 cái đặc thù: `upload-progress` (có state `confirming` riêng cho nhịp 3 của R2), `tax-id-field` (format khi gõ, không validate), `address-select` (cascade, khoá cấp dưới khi cấp trên chưa trả lời). 13 test trong `apps/web/test/shared-ui-onboarding.test.tsx`.

Dependency mới: `class-variance-authority`, `@radix-ui/react-dropdown-menu`, `@fontsource-variable/inter`.

### Ngoài §13 — hạ tầng local + mail

- `docker compose`: thêm **Mailpit** (1025 SMTP, 8025 UI, `just mail`) và **MinIO** (9000 API, 9001 console, `just storage`, 2 bucket tạo lúc boot). Đã verify thật: 2 container healthy, 3 mail gửi qua SMTP, HTML đọc được ở `:8025`.
- `R2_ENDPOINT` trỏ S3 client sang MinIO và bật `forcePathStyle`. Để trống → về R2 thật.
- `core/mail`: vá **2 lỗi bảo mật** (không escape HTML khi render template; OTP bị log ở mọi môi trường), thêm `_layout.html` dùng chung + `notification.html`, preheader, phần `text:` thuần, 12 test (trước đó 0).
- `accept`/`reject`/`request-info` nay **gửi mail**, sau khi transaction commit. **Câu hỏi mở số 1 của plan đã chốt.**
- `42501` → 403 trong `global-exception.filter.ts` + test.
- `docs/rules/11-ui-design-system.md` (387 dòng) + `scripts/check-ui-conventions.mjs` + `just lint-ui`. `globals.css` dựng lại hai tầng, 476 dòng, có dark mode.

---

## 3. Bước 5 — đã xong

```
apps/web/src/app/navigation/nav.ts          ← registry, guardFor(), visibleNavEntries()
apps/web/src/app/navigation/{sidebar,header,user-menu}.tsx
apps/web/src/app/layouts/{app-layout,wizard-layout,use-sidebar-collapsed}
apps/web/src/entities/vendor-application/   ← destinationFor(), ApplicationStatusBadge
apps/web/src/features/vendor-onboarding/
  endpoints.ts  types.ts  index.ts
  api/          keys, use-my-application, use-save-application, use-submit-application,
                use-products, use-upload-document, upload-document
  components/   legal-step, certification-step, storefront-step, document-slot
  hooks/        use-wizard-step, use-draft-storage
  pages/        vendor-apply-page, application-status-page, use-apply-form
  schemas/      wizard.schema.ts
apps/web/src/features/compliance-review/
  api/          keys, use-applications, use-application-detail, use-review-actions
  components/   event-timeline, reject-modal, revision-modal
  pages/        applications-list-page, application-detail-page
  sla.ts        index.ts
apps/web/src/features/vendor-dashboard/     ← trang tối thiểu để route /vendor không vỡ
```

`RouteGuard` lấy predicate từ `guardFor(location.pathname)` khi không được truyền `checkAbility` — menu và guard không thể lệch nhau.

Backend có đủ OpenAPI: `vendor-applications.openapi.ts` (16 response schema) + `@ApiBody` cho 8 DTO. Mọi type web đều lấy từ `operations[...]`, không có shape viết tay.

---

## 4. Hai lỗi loại `exactOptionalPropertyTypes` đã sửa, và cách sửa đúng

Nếu gặp lại dạng này, **đừng** tắt flag hay rải `as never`. Nó đang nói đúng một điều có thật: gửi `{ field: undefined }` lên API là **yêu cầu xoá giá trị**, khác với không gửi field.

Hai nguyên nhân đã gặp trong phiên này:

1. **`.pick()` với mask tính lúc runtime.** TypeScript không hẹp được type theo mask động nên trả về toàn bộ shape — đó là lý do một lần parse bước 2 báo có `bankAccountHolder`. Đã sửa bằng key literal trong [`schemas/wizard.schema.ts`](../apps/web/src/features/vendor-onboarding/schemas/wizard.schema.ts), kèm test `apps/web/test/step-fields.test.ts` khẳng định hai danh sách khớp `VENDOR_APPLICATION_STEPS` — thiếu test đó thì hai nguồn sự thật lại tách ra.
2. **`.default()` trong Zod làm field thành required ở input.** Gặp hai lần: `certificateNumber`/`issuingAuthority` và `hotlineZaloEnabled`. Cột DB đã `notNull().default(...)` nên default chỉ nên nằm ở DB.

---

## 5. Quyết định đã chốt trong phiên này, đừng mở lại

1. **Bước 2 của wizard rộng hơn Figma.** `getOrCreateDraft` cần `hotline` + địa chỉ pháp lý (cột NOT NULL), nên draft chỉ tạo được khi bước 2 có cả hai. Figma đặt hotline ở bước 4. Lấy giấy tờ làm trọng tài: ĐKKD mang tên, mã số thuế, địa chỉ trụ sở và số liên hệ — đọc một lượt, điền một lượt. Địa chỉ ở bước 4 là **việc khác**: nơi shipper tới lấy hàng. Đã ghi comment trong `VENDOR_APPLICATION_STEPS`.
2. **Ngày đi trên wire là `YYYY-MM-DD`**, chuyển sang `Date` ở `vendor-applications.service.ts` — tức ở ranh giới, không trong Zod transform.
3. **`certificateNumber`/`issuingAuthority`: `.optional()` không `.default()`.** `.default()` làm output type thành required, contract đọc ra là request field bắt buộc, và browser phải gửi chuỗi rỗng cho thứ ứng viên có thể chưa có. Cột NOT NULL nên service điền `?? ''`.
4. **Không port `nav.ts` của `rts`** (458 dòng): nó đọc rule CASL để phân biệt `own_record` / `own_tenant`, thuộc kiến trúc permission-trong-DB. OCOPify mang `role` + `vendorId` trong JWT. Registry hiện tại 140 dòng, trả lời bằng `ability.can(action, subject)`.
5. **Không port luồng đăng nhập của `rts`:** nó đã xoá self sign-up và Google sign-in. OCOPify cần cả hai.
6. **`MAIL_LOGO_URL` phải là PNG.** Gmail, Outlook, Apple Mail đều strip SVG. `env.schema.ts` từ chối giá trị `.svg` kèm lý do. Logo đang dùng: Cloudinary PNG 63 KB, cao 56px.

---

## 6. Việc còn lại, theo thứ tự

|   # | Việc                                                                                         | Ghi chú                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --: | :------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|   0 | ~~**§4 — sửa 7 lỗi typecheck**~~                                                             | **Xong.** `just typecheck` sạch; 7 lỗi còn lại nằm trong `apps/api/test/**`, ngoài mọi TS project — xem `docs/ai/LANES.md` §4i                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
|   1 | ~~`ApplicationStatusPage` (plan §5.3)~~                                                      | **Xong.** `apps/web/src/features/vendor-onboarding/pages/application-status-page.tsx`, test `apps/web/test/status-page.test.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
|   2 | ~~`compliance-review`: ApprovalsTab + chi tiết + RejectModal/RevisionModal (plan §5.4–5.5)~~ | **Xong 2026-10-17 (lane `admin`).** `applications-list-page.tsx`, `application-detail-page.tsx`, ba modal; test `compliance-queue-envelope.test.tsx` và `compliance-review-actions.test.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                     |
|   3 | ~~Reference data cho bước 4~~                                                                | **Xong 2026-10-17 (lane `contract`).** `GET /api/v1/provinces`, `/wards?provinceCode=`, `/banks`, tất cả `@Public()` qua `runAsPublic`. Dữ liệu phường/xã cần một dataset ngoài repo; bảng rỗng cho tới khi có                                                                                                                                                                                                                                                                                                                                                                                                                   |
|   4 | ~~plan §2.5 `SupportModal`, §2.6 dọn 6 component mồ côi, §5.1 `/register` phân nhánh~~       | **Xong 2026-10-17 (lane `auth-polish`).** Ba việc đầu đã có từ phiên trước; lane này làm `RoleSelector` thành `role="radiogroup"` ([DR-0008](../docs/ai/decisions/0008-role-selector-la-radiogroup.md)), đưa ba trạng thái gửi lại OTP về locale, và xoá ba re-export cũ trong `features/auth/index.ts`                                                                                                                                                                                                                                                                                                                          |
|   5 | ~~Test cho wizard~~                                                                          | **Xong.** `apps/web/test/vendor-onboarding-wizard.test.tsx`, `step-fields.test.ts`, `vendor-reference-data.test.tsx`, cộng 6 test Playwright ở mục 6                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
|   6 | ~~E2E smoke (plan §13 bước 10)~~                                                             | **Xong 2026-10-17 (lane `qa`).** Playwright + Chromium, API chặn ở tầng mạng ([DR-0009](../docs/ai/decisions/0009-e2e-smoke-chan-api-o-tang-mang.md)), `just e2e` — 6 test xanh. Chính bộ này tìm ra ba lỗ: không nộp được hồ sơ ([DR-0010](../docs/ai/decisions/0010-buoc-2-thu-du-truong-cua-schema.md)), submit bị từ chối không hiện lỗi, `NEED_INFO` mở sai bước                                                                                                                                                                                                                                                            |
|   7 | ~~Dọn 864 vi phạm `lint-ui`, rồi bật `--color-*: initial` và thêm `lint-ui` vào `verify`~~   | **Xong 2026-10-17 (lane `ui-foundation`).** Về 0 theo bảy nhóm của [DR-0006](../docs/ai/decisions/0006-ban-do-doi-class-tailwind-sang-token.md); hai công tắc đã bật trong cùng PR                                                                                                                                                                                                                                                                                                                                                                                                                                               |
|   8 | ~~Nối `/vendor/apply` vào router và chỉnh vỏ wizard theo Figma~~                             | **Xong 2026-10-22 (nhánh `refactor/ui`).** Logo giữa trang, `StepRail`, một `Card` cho mỗi bước, lối vào từ header storefront và lối ra từ trang trạng thái. "Đã có gian hàng" nay trả lời bằng một selector `selectHasActiveVendor`. Chi tiết: [DR-0020](../docs/ai/decisions/0020-vo-ngoai-wizard-dang-ky-htx.md)                                                                                                                                                                                                                                                                                                              |
|   9 | ~~Sửa lệch giao diện luồng đăng ký HTX (21 lỗi, 12 bước)~~                                   | **Xong 2026-10-22 (nhánh `refactor/ui`).** 11 bước của [`plan/05`](05-vendor-onboarding-ui-fix.md) đã làm, kèm sửa upload cho người nộp chưa có nháp và xem trước ảnh. Hai câu còn mở đã đóng ở [DR-0022](../docs/ai/decisions/0022-anh-tai-lieu-ho-so-va-xac-nhan-mat-khau.md). Bucket public đã xử lý ở [DR-0023](../docs/ai/decisions/0023-ban-chup-quyet-dinh-ocop-va-bucket-private.md): môi trường thật cần `R2_MEDIA_PRIVATE_BUCKET_NAME` trước khi deploy, rồi chạy `pnpm --filter @repo/api storage:move-vendor-docs --apply`. Quyết định: [DR-0021](../docs/ai/decisions/0021-sua-lech-giao-dien-luong-dang-ky-htx.md) |

**Đợt bốn mở ngày 2026-10-22 — bề mặt tự phục vụ của gian hàng.** Hai file plan, một lane mới
`vendor-ops`:

| #   | Việc                                                                                                                            | Ghi chú                                                                                                                                                                                                                                                     |
| :-- | :------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 10  | ~~[`plan/06-vendor-selfserve.md`](06-vendor-selfserve.md) — voucher, trả lời đánh giá, hồ sơ cửa hàng, vá Sản phẩm & Kho~~      | **Xong 2026-10-22** (`feat/lane-vendor-ops`). 7 endpoint voucher, 2 hồ sơ cửa hàng, 3 trả lời đánh giá; §4.4c bật/tắt theo lô bằng n request và §4.4d tách `Lưu bản nháp` khỏi `Gửi duyệt`. §4.4a đã có sẵn từ đợt ba                                       |
| 11  | ~~[`plan/07-vendor-compliance-aftersales.md`](07-vendor-compliance-aftersales.md) — media gian hàng, chứng nhận ATTP, hậu mãi~~ | **Xong 2026-10-22** (cùng nhánh). Migration `0025`, 3 endpoint media gian hàng, 5 + 3 chứng nhận, 4 + 2 phiếu hỗ trợ, logo vào `PATCH vendor/profile`. Q18 đóng. Quyết định thi công: [DR-0026](../docs/ai/decisions/0026-be-mat-thi-cong-dot-bon.md)       |
| 12  | **Chạy `pnpm db:migrate` rồi bộ integration**                                                                                   | Migration `0025` chưa chạy trên Postgres nào: môi trường phiên 2026-10-22 từ chối lệnh chạm hạ tầng dùng chung. Sau khi migrate: `pnpm --filter @repo/api test:integration`, gồm `vendor-ops-rls.integration.spec.ts` mới. Chi tiết: `docs/ai/LANES.md` §4r |

Ba mục sidebar mà Figma `61:4211` vẽ — Tổng quan, Đơn hàng, Doanh số — **không** thuộc đợt bốn: cả
ba đứng trên một domain chưa tồn tại (không bảng `orders`, không bảng payout, không module `orders`).
Mười một câu hỏi mở Q21–Q31 ở `docs/ai/LANES.md` §3.

---

## 7. Mẹo vận hành cho phiên sau

```bash
just up                      # postgres, redis, mailpit, minio
just mail                    # hộp thư Mailpit :8025
just storage                 # MinIO console :9001
pnpm contract:generate       # sau mỗi lần đổi DTO hoặc *.openapi.ts
pnpm --filter @repo/shared-types build   # sau mỗi lần đổi schema dùng chung
node scripts/check-ui-conventions.mjs    # lint-ui, nay nằm trong just verify
```

**~~Một lỗi có sẵn trong `.env` local~~ — đã sửa 2026-10-16, và chẩn đoán cũ ở đây sai.** Mục này trước ghi: `DATABASE_URL` dòng 13 chứa `Boilerplate_App_2026$Secure!Key`, Docker Compose nội suy `$Secure` thành rỗng, sửa bằng cách escape thành `$$Secure`. Thật ra vai `boilerplate_app` có mật khẩu `'app'` (`sql/00-roles.sql:17`, khớp `.env.example:11`) — mật khẩu kia không thuộc vai nào, nên escape không sửa được gì; và dotenv không nội suy biến nên `$$` sẽ thành hai ký tự `$` thật. Đã đặt về `app` và xác minh đăng nhập được với `is_superuser = off`. Phân tích đầy đủ: `docs/ai/LANES.md` §4b.

**Nguồn tham khảo:** `/Users/anhnon/Viot/rts` là hậu duệ mới nhất của cùng boilerplate — `docs/rules/` của nó giống `react-nest-monorepo` từng byte, và `shared/ui/` của nó còn 12 primitive chưa port (`chart/`, `weekday-picker`, `time-field`, `reorder-list`, `tabs`, `side-panel`, `panel-form`, `data-list`, `disclosure-row`, `fact-strip`, `toggle-chip`, `collapsible`). Lấy thêm khi cần, đừng port cả bộ.
