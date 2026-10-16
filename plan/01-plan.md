# OCOPify — Vendor Onboarding: trả nợ kỹ thuật & hoàn thiện luồng

> **Phạm vi:** luồng mở gian hàng OCOP từ lúc một `CUSTOMER` bấm "Đăng ký bán hàng" tới lúc Compliance Officer phê duyệt và vendor vào được dashboard. Gồm cả phần nợ kỹ thuật đang chặn luồng này.
>
> **Nguồn thiết kế:** Figma `OCOPify` (`sLdzayGzNkNAJdylyXy7o6`) — section `Đăng ký HTX` (`222:8979`), `Xét duyệt HTX` (`222:11156`), `Design System` (`61:4207`), `auth` (`264:9634`).
>
> **Nguồn hợp đồng:** `apps/api/src/modules/vendor-applications/`, `packages/shared-types/src/`, `packages/api-contract/`.
>
> **Quy ước UI và code:** `docs/rules/11-ui-design-system.md` (token, primitive, Tailwind, icon), `docs/rules/04-frontend-react.md`, `docs/rules/02-backend-nestjs.md`, `docs/rules/06-api-design.md`, `docs/rules/07-security.md`, `AGENTS.md`. Nơi nào tài liệu này mâu thuẫn với các file đó thì các file đó thắng.
>
> **Nguồn primitive để port:** `/Users/anhnon/Viot/rts` (`apps/web/src/shared/ui/`, 73 file) — repo cùng gốc boilerplate, đã dựng sẵn phần lớn tầng primitive mà luồng này cần.
>
> **Tiến độ:** bước 1–8 của §13 đã xong. Trạng thái hiện tại, quyết định đã chốt và việc còn lại: [`HANDOFF.md`](HANDOFF.md).

---

## 1. Bốn nguyên tắc

**Backend đã xong, frontend chưa có gì.** Module `vendor-applications` có đủ state machine, SLA, mask PII, presigned R2, 7 endpoint ứng viên và 5 endpoint admin. Frontend có đúng hai dòng chữ `Coming Soon`. Vì vậy đây không phải kế hoạch thiết kế lại nghiệp vụ — đây là kế hoạch dựng UI trên một hợp đồng đã có, và sửa những chỗ hợp đồng lệch với Figma.

**Figma chỉ cho logic tương tác và nhãn tiếng Việt.** Lấy ở đó: thứ tự bước, nhóm trường, nhãn, placeholder, trạng thái rỗng, nội dung toast. Không lấy ở đó: màu, bo góc, cỡ chữ, khoảng cách. Figma đang dùng bảng màu slate (`#0F172A`, `#64748B`, `#E2E8F0`, `#F8FAFC`) không có trong `@theme` của `apps/web/src/app/styles/globals.css`; mọi hình thức phải quy về token (§11).

**Quyền phải chạy được trước khi vẽ nút.** Hôm nay `defineAbilityFor` luôn nhận `activeVendorId = undefined` vì backend không trả `context`. Nghĩa là mọi `can(..., { vendorId })` đều false, và mọi nút vendor sẽ bị ẩn kể cả với chủ gian hàng thật. Không dựng màn hình vendor nào trước khi §2.1 xong.

**Một hồ sơ, một bản ghi, nhiều lần nộp.** Hồ sơ không phải form 4 trang nộp một lần. Nó là một `vendor_applications` row ở `DRAFT`, được `PUT` từng phần sau mỗi bước, có thể bị đẩy về `NEED_INFO` và `RESUBMITTED` nhiều lần. UI phải render được từ `status` của row, không từ state cục bộ của wizard.

---

## 2. Nợ kỹ thuật — làm trước, không làm song song

Tám món dưới đây đứng trước mọi màn hình. Mỗi món ghi kèm chứng cứ để không phải tìm lại.

### 2.1. Backend không trả session context (BLOCKER)

`AuthBody` tại `apps/api/src/modules/auth/auth.types.ts:22` chỉ có `accessToken`, `user`, `refreshToken`, `csrfToken`. Không có `context`. Trong khi `apps/web/src/entities/session/store.ts:19` đã khai `sessionContext: SessionContext | null`, và `ability-context.tsx` đọc `sessionContext?.activeVendorId` để dựng ability.

Kết quả: slot tồn tại, không ai ghi vào, giá trị vĩnh viễn `null`. Chủ gian hàng đăng nhập vào vẫn là một `CUSTOMER` dưới mắt CASL.

Hàm cần dùng đã có sẵn: `AuthorizationContextService.resolveUserContext(payload.sub, payload.role, payload.vendorId)` — chính là hàm `JwtAuthGuard` đang gọi (`apps/api/src/core/guards/jwt-auth.guard.ts:70`). Thêm `context` vào `AuthBody` và gọi cùng hàm đó trong `AuthService.deliver`, không viết logic chọn vendor thứ hai.

Chạm: `auth.types.ts` · `auth.service.ts` (`deliver`) · `auth.openapi.ts` · `/auth/login`, `/auth/refresh`, `/auth/me` · `just contract`. Tương thích ngược: field cũ giữ nguyên, `context` là field mới.

### 2.2. Ability nằm sai tầng, `shared/ui` không gate được quyền

`AbilityContext` và `useAbility` đang ở `apps/web/src/features/auth/ability/ability-context.tsx`. `packages/eslint-config/react.js` chặn `src/shared/**` import `@/features/*` (mục A4). Nghĩa là không primitive nào trong `shared/ui` có thể hỏi quyền — mà `CanAction` thì phải nằm ở `shared/ui` để cả hai feature dùng.

Tách theo đúng chiều phụ thuộc `lib → shared → entities → features`:

| Thứ                               | Về đâu                                  | Lý do                                                               |
| :-------------------------------- | :-------------------------------------- | :------------------------------------------------------------------ |
| `AbilityContext` + `useAbility()` | `lib/auth/ability-context.ts`           | `lib` chỉ được import `config`; context thuần React không cần store |
| `AbilityProvider`                 | `entities/session/ability-provider.tsx` | nó đọc `useAuthStore`, nên phải ở `entities`                        |
| `CanAction`                       | `shared/ui/can-action.tsx`              | dùng `useAbility` từ `lib/auth` — hợp lệ                            |

Giữ re-export từ `features/auth/index.ts` một nhịp để không vỡ import hiện có, rồi xoá trong cùng PR cuối.

### 2.3. `CanAction` thiếu chế độ `disable`, có một prop chết và một ép kiểu

Trong `can-action.tsx`: nhánh `passThrough` và nhánh mặc định có thân giống nhau từng ký tự, nên `passThrough` không làm gì cả. Và `ability.can(I, target as never, field)` dùng `as never` — `docs/rules/01-typescript.md` cấm ép kiểu kiểu này.

Sửa: bỏ `passThrough`; thêm `mode: 'hide' | 'disable'`, mặc định `hide`; chế độ `disable` render children với `disabled` và tooltip hiện cả khi hover và khi focus bàn phím; thay `as never` bằng overload theo `SubjectShapes` (đã có sẵn trong `packages/shared-types/src/auth/ability.ts:10`).

Lý do cần `disable`: trong ApprovalsTab, nút `Phê duyệt` ẩn đi làm Compliance Officer tưởng hồ sơ không có hành động nào; disable kèm lý do thì đọc được.

### 2.4. `/vendor/*` và `/admin/*` là placeholder

`apps/web/src/app/router.tsx:43` và `:53` trả về một `<div>` chữ `Coming Soon` bọc trong `RouteGuard`. Không có layout, không có `/vendor/apply`, không có nav. Xử lý ở §3 và §5.

### 2.5. Dead link `#support`

`apps/web/src/features/auth/components/auth-header.tsx:18` có `href="#support"`. Thay bằng `SupportModal` (hotline + email CSKH) hoặc `mailto:`. Ứng viên HTX là nhóm người dùng hay cần hỗ trợ nhất trong luồng này, nên nút đó phải chạy trước khi mở wizard cho họ.

### 2.6. Sáu component mồ côi

`role-selector`, `customer-banner`, `vendor-banner`, `customer-nav`, `vendor-nav`, `trust-badge` — không file nào import, không export qua `features/auth/index.ts`.

`role-selector` **được dùng lại** ở §5.1: trang `/register` cần phân nhánh "Đăng ký mua hàng" và "Đăng ký bán hàng OCOP". `vendor-banner` và `vendor-nav` dùng lại cho `/vendor/apply`. Bốn cái còn lại: nếu hết bước §13.3 vẫn không có chỗ dùng thì xoá, đừng để đó.

### 2.7. `shared/ui` chỉ có 11 primitive, wizard cần 20 cái nữa

Xem §4. Đây là lý do wizard không thể bắt đầu bằng việc viết page. Phần lớn đã có sẵn ở `/Users/anhnon/Viot/rts`, nên đây là việc port chứ không phải thiết kế.

### 2.7b. Nền design system vừa được đặt, 864 vi phạm đang chờ dọn

Đã port vào repo: `docs/rules/11-ui-design-system.md`, `scripts/check-ui-conventions.mjs`, `just lint-ui`, và `apps/web/src/app/styles/globals.css` dựng lại theo kiến trúc hai tầng (ramp `primary-50..950`/`base-*`/`success`/`warning`/`danger`/`info` → token ngữ nghĩa) kèm dark mode và thang radius / type / elevation.

Hai công tắc **chưa** bật, cố ý:

- `--color-*: initial` trong `@theme` (đóng palette, làm `bg-slate-500` không compile được nữa).
- `lint-ui` trong recipe `verify`.

Lý do: `node scripts/check-ui-conventions.mjs` đang báo **864 vi phạm trên 64 file**. Bật ngay là CI đỏ và không ai merge được gì. Phân bố:

| Nhóm                                                               |  Số | Việc phải làm                                                                                  |
| :----------------------------------------------------------------- | --: | :--------------------------------------------------------------------------------------------- |
| B2 cỡ chữ ngoài thang (`text-sm`, `text-xl`…)                      | 243 | → `text-body` / `text-label` / `text-heading` / `text-title` / `text-display` / `text-caption` |
| A2 radius ngoài thang (`rounded-lg`, `rounded-2xl`…)               | 179 | → `rounded-control` / `surface` / `overlay` / `inner` / `pill`                                 |
| B4 icon viết `h-N w-N`                                             | 173 | → `size-N`                                                                                     |
| A4 palette Tailwind mặc định (`bg-slate-100`, `text-emerald-600`…) | 144 | → token dự án                                                                                  |
| A4 màu hard-code `[#...]`                                          |  57 | → token                                                                                        |
| A5 arbitrary length (`-[16px]`)                                    |  33 | → khai token trong `@theme`                                                                    |
| A2 shadow ngoài thang (`shadow-sm`…)                               |  26 | → `shadow-raised` / `floating` / `overlay`                                                     |
| C4 emoji trên giao diện                                            |   9 | → icon `lucide-react` + token màu                                                              |

Phân bố theo vùng: `features/home` 269, `features/vendors` 223, `features/products` 212, `features/auth` 96, `shared/ui` 43, `app/components` 11, `lib/i18n` 6, `lib/utils.ts` 3, `shared/icons` 1. Script đếm một vi phạm cho mỗi cặp (dòng, luật), nên một dòng khớp hai luật bị đếm hai lần — con số cơ sở chốt trong `docs/ai/LANES.md` §1 theo đúng cách đếm đó.

Dọn theo từng PR, mỗi PR một nhóm, bắt đầu từ B4 và A2 (cơ học, không đổi hình). Hết 864 thì bật hai công tắc trong cùng một PR.

Ba token cũ (`surface-subtlest`, `gold-*`, `text-2xs`) hiện là alias có đánh dấu `TODO(ui-tokens)` trong `globals.css` để 33 call site đang dùng không vỡ — thay call site rồi xoá block alias.

### 2.8. Hợp đồng lệch Figma ở ba chỗ (cần migration)

| Figma                                                                                    | Hợp đồng hiện tại                                                                                  | Phải làm                                                                                                                                                                                                                          |
| :--------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Bước 4 — `Địa chỉ lấy hàng` có đủ Tỉnh/Thành · Quận/Huyện · Phường/Xã · Địa chỉ chi tiết | `vendor_applications` có `pickup_address_province`, `pickup_address_ward`, `pickup_address_detail` | **Đã làm, hai cấp không ba** — [DR-0002](../docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md). Cấp quận/huyện không còn trong bản đồ hành chính, nên Figma sai ở đây; cột `pickup_address_district` đã bị bỏ ở migration `0016` |
| Bước 4 — checkbox `Số này đã đăng ký Zalo để nhận thông báo đơn hàng tự động`            | không có cột                                                                                       | Thêm `hotline_zalo_enabled boolean not null default false`                                                                                                                                                                        |
| Bước 2 — placeholder `10 hoặc 13 số` cho mã số thuế                                      | `TAX_ID_REGEX = /^[0-9]{10}(-[0-9]{3})?$/` chỉ nhận dạng `0101234567-001`, không nhận 13 số liền   | Chốt một dạng. Khuyến nghị: backend chuẩn hoá — nhận cả `0101234567001` và `0101234567-001`, lưu dạng có gạch; đổi placeholder Figma thành `10 số, hoặc 13 số cho đơn vị trực thuộc`                                              |

Chú ý hai chỗ **không** lệch, đừng sửa: logo và ảnh bìa gian hàng đi qua bảng `vendor_application_documents` với `DOCUMENT_TYPES` đã có `STORE_LOGO`, `STORE_COVER`; chứng nhận OCOP nhiều bản đi qua `vendor_application_products` với endpoint `POST/PUT/DELETE :id/products`.

---

## 3. Route

Mọi page `lazy()` và nằm trong `RouteGuard`. `RouteGuard` đã hỗ trợ `checkAbility` (`route-guard.tsx:17`) — dùng nó, không thêm `allowedRoles` mới cho các route dưới đây.

| Route                            | Màn hình                                     | Điều kiện                                       |
| :------------------------------- | :------------------------------------------- | :---------------------------------------------- |
| `/register`                      | Chọn loại tài khoản + form đăng ký           | công khai                                       |
| `/vendor/apply`                  | Wizard 4 bước                                | `can('create', 'VendorApplication')`            |
| `/vendor/apply/status`           | PendingDashboard — hồ sơ đang thẩm định      | `can('read', 'VendorApplication')`              |
| `/vendor`                        | Dashboard HTX                                | `can('read', 'Vendor', { id: activeVendorId })` |
| `/admin/vendor-applications`     | ApprovalsTab — danh sách hồ sơ               | `can('manage', 'all')`                          |
| `/admin/vendor-applications/:id` | Chi tiết hồ sơ + RejectModal + RevisionModal | `can('manage', 'all')`                          |

`?step=1..4` trên `/vendor/apply` là **bắt buộc**. Hai lý do: email `NEED_INFO` phải trỏ đúng bước có trường bị trả lại, không trỏ vào đầu wizard; và F5 giữa bước 3 không được quay về bước 1.

Điều hướng vào luồng: trang chủ và `/register` có nút `Đăng ký bán hàng OCOP` trỏ `/vendor/apply`. Sau `POST :id/submit` thành công thì `navigate('/vendor/apply/status', { replace: true })` — replace, để nút back không đưa người dùng về form đã nộp.

Khi `GET /vendor-applications/me` trả `status`:

| `status`                   | `/vendor/apply` làm gì                                                                      |
| :------------------------- | :------------------------------------------------------------------------------------------ |
| không có hồ sơ, `DRAFT`    | mở wizard tại bước dở nhất                                                                  |
| `NEED_INFO`                | mở wizard, banner đỏ với `needInfoMessage`, highlight field trong `requestedChanges.fields` |
| `SUBMITTED`, `RESUBMITTED` | redirect `/vendor/apply/status`                                                             |
| `ACCEPTED`                 | redirect `/vendor`                                                                          |
| `REJECTED`                 | trang kết quả read-only với `rejectionReason`                                               |
| `WITHDRAWN`                | wizard trống, cho nộp hồ sơ mới                                                             |

Bảng này nằm trong một hàm thuần ở `entities/vendor-application/`, không rải `if` trong page.

---

## 4. Primitive: port từ `rts`, không thiết kế lại

`shared/ui` hiện có 11 file: `button`, `input`, `checkbox-field`, `divider-label`, `icon-text`, `logo`, `page-loader`, `segmented-control`, `footer`, `toast`, `use-toast`.

`/Users/anhnon/Viot/rts/apps/web/src/shared/ui/` có 73 file / 7322 dòng, viết trên **cùng** bộ token vừa port ở §2.7b và cùng bộ rule. Nghĩa là mọi primitive dưới đây copy sang là chạy — không phải viết lại, không phải chọn lại màu.

**Port nguyên bản** (~2400 dòng, không sửa logic, chỉ đổi chuỗi i18n và bỏ token không có ở đây):

| Primitive                                                                              | Dòng | Dùng ở đâu trong luồng này                                                                        |
| :------------------------------------------------------------------------------------- | ---: | :------------------------------------------------------------------------------------------------ |
| `field.ts` + `field-error` + `label`                                                   |  20+ | nền của mọi trường; nơi duy nhất map `invalidParams` RFC 9457 vào field (rule E3)                 |
| `control.ts` + `focus-ring.ts`                                                         |    — | thang chiều cao control và một vòng focus duy nhất                                                |
| `select`                                                                               |   87 | Loại hình chủ thể, Hạng sao, Ngân hàng, Tỉnh/Quận/Phường                                          |
| `textarea`                                                                             |   37 | lý do từ chối, nội dung yêu cầu bổ sung                                                           |
| `number-field`                                                                         |   91 | hạng sao, số tài khoản                                                                            |
| `datetime-field`                                                                       |   86 | ngày cấp / ngày hết hạn chứng nhận                                                                |
| `file-input` + `image-field`                                                           |  285 | ĐKKD, CCCD trước/sau, quyết định OCOP, logo, ảnh bìa                                              |
| `otp-input`                                                                            |  143 | bước 1, thay cho ô OTP tự dựng trong `otp-modal.tsx`                                              |
| `step-rail` + `step-chain`                                                             |  477 | header wizard desktop và mobile, 4 bước                                                           |
| `progress-bar`                                                                         |   50 | tiến độ bước                                                                                      |
| `badge` + `status-chip`                                                                |   64 | trạng thái hồ sơ, hạng sao OCOP                                                                   |
| `dialog` + `confirm-dialog`                                                            |  185 | RejectModal, RevisionModal, SupportModal                                                          |
| `field-array`                                                                          |   73 | danh sách chứng nhận OCOP (bước 3)                                                                |
| `missing-list`                                                                         |   58 | liệt kê mục còn thiếu trước khi nộp (§5.2)                                                        |
| `sticky-form-bar`                                                                      |   37 | chân wizard mobile, chân form admin                                                               |
| `type-card`                                                                            |  128 | `RoleSelector` ở `/register` (§5.1)                                                               |
| `data-list`                                                                            |   65 | khối `<dl>` ở chi tiết hồ sơ (§5.5)                                                               |
| `card`, `alert`, `skeleton`, `icon-button`, `empty-state`, `error-state`, `pagination` |  412 | khung chung                                                                                       |
| `table/` (11 file)                                                                     |  948 | ApprovalsTab — đủ sáu trạng thái, toolbar, filter-chips, column-visibility, stacked rows ở mobile |

Port kèm 3 dependency `apps/web` chưa có: `class-variance-authority` (rule 11 §D4 khai biến thể bằng `cva`), `@radix-ui/react-dropdown-menu` (column-visibility menu), `@fontsource-variable/inter` (tự host font, bỏ CDN).

**Viết mới** — không có ở `rts` vì đặc thù onboarding:

| Primitive         | Ghi chú dựng                                                                                  |
| :---------------- | :-------------------------------------------------------------------------------------------- |
| `upload-progress` | nhịp 2 của luồng R2 (§8) cần `onprogress`; `file-input` của `rts` nhận file, chưa biết upload |
| `tax-id-field`    | định dạng mã số thuế 10 / 13 số theo luật chốt ở §2.8, dựng trên `input`                      |
| `address-select`  | 2 cấp Tỉnh → Phường/Xã → chi tiết, load theo tầng, reset cấp dưới khi cấp trên đổi (DR-0002)  |

Không primitive nào nhận `h-*` hay `w-[88px]` từ call site: chiều cao đặt bằng prop `size` (rule 11 §B3). `file-input` không biết `DocumentType` là gì — nó nhận `accept`/`maxSizeBytes`/`onSelected`; ánh xạ sang `DOCUMENT_TYPES` là việc của feature (rule 04 §A4).

Chỉ port cái nào §5 thật dùng. `chart/`, `device-frame`, `weekday-picker`, `time-field`, `reorder-list`, `tenant-avatar`, `answer-buttons` là của phân hệ checklist bên `rts`, không mang sang.

---

## 5. Màn hình

### 5.1. `/register` — phân nhánh trước khi khai

Figma `auth` (`264:9634`) có `RoleSelector` nhưng code chưa dùng. Hai lựa chọn, hai hệ quả khác nhau: `Tôi mua hàng` đi tiếp form đăng ký thường; `Tôi là chủ thể OCOP / HTX` đăng ký tài khoản rồi chuyển thẳng `/vendor/apply`.

Không tách thành hai trang riêng: cùng một `POST /auth/register`, chỉ khác điểm đến sau khi xác thực OTP. Lưu lựa chọn vào URL (`/register?intent=vendor`) để F5 không mất ý định.

### 5.2. `/vendor/apply` — wizard 4 bước

Bốn bước đúng theo Figma `222:8999`: **Đăng ký** → **Khai báo pháp lý** → **Chứng nhận OCOP** → **Thiết lập gian hàng**. Desktop dựng trên `stepper` ngang trong card 768px; mobile dựng trên `step-progress` + `sticky-action-bar`, một bước một màn.

**Bước 1 — Đăng ký.** Không viết mới. Luồng này đã có: `useRegister`, `useVerifyEmail`, `useResendOtp`, `OtpModal`. Figma có ba trạng thái gửi lại OTP (`chờ gửi lại` có đồng hồ đếm, `có thể gửi lại`, `đã gửi lại thành công`) — kiểm `otp-modal.tsx` đã đủ ba trạng thái chưa, thiếu thì bổ sung, đừng dựng modal thứ hai. Nếu người dùng đã đăng nhập, bước 1 hiện ở trạng thái `done` và wizard mở ở bước 2.

**Bước 2 — Khai báo pháp lý & Đại diện.** Hai nhóm. _Thông tin doanh nghiệp/tổ chức_: Loại hình chủ thể (`ENTITY_TYPES`, nhãn tiếng Việt lấy từ comment trong `enums.ts`), Tên pháp nhân (placeholder `Nhập tên theo ĐKKD`), Mã số thuế (§2.8), Ảnh Giấy phép ĐKKD. _Thông tin Người đại diện_: Họ và tên, Số CCCD/CMND, ảnh CCCD mặt trước và mặt sau nằm cạnh nhau.

Dòng phụ đề `Thông tin bắt buộc phục vụ khai báo thuế NĐ91` giữ nguyên — nó giải thích vì sao form hỏi mã số thuế, và đó là câu hỏi đầu tiên của mọi HTX.

CCCD là PII. Backend đã có `maskCccd` cho hướng đọc; phía FE không log giá trị này, không đưa vào query key, không giữ trong draft `localStorage` (§7).

**Bước 3 — Chứng nhận OCOP.** Danh sách động, mỗi chứng nhận một card có header `Chứng nhận #n`: Tên sản phẩm được cấp, Hạng sao (3–5, backend chặn `min(3)`), ngày cấp và ngày hết hạn cạnh nhau, Bản chụp Quyết định OCOP. Nút nét đứt `Thêm chứng nhận khác` ở dưới.

Mỗi card là một bản ghi thật trên server, không phải một dòng field-array trong RAM: `POST :id/products` khi thêm, `PUT :id/products/:productId` khi sửa, `DELETE` khi xoá. Một HTX có thể khai 10 sản phẩm; mất mạng không được xoá cả 10.

Backend validate `expiresAt > issuedDate`. FE validate cùng luật bằng cùng schema (§6), và hiện lỗi tại chỗ ngay khi rời ô, không đợi submit.

**Bước 4 — Thiết lập Vận hành & Thanh toán.** Ba nhóm. _Nhận diện gian hàng_: Tên giao dịch, Logo (tròn 88px), Ảnh bìa. _Vận hành & Kho hàng_: Hotline, checkbox Zalo (§2.8), Địa chỉ lấy hàng 4 cấp. _Tài khoản nhận tiền_: Ngân hàng, Số tài khoản, Tên chủ tài khoản kèm dòng nhắc `Phải khớp với tên ĐKKD hoặc Người đại diện`.

Dòng nhắc đó không phải trang trí: lệch tên chủ tài khoản là lý do hoàn tiền thất bại phổ biến nhất. Nếu `bankAccountHolder` khác `legalName` và khác `legalRepName` sau khi bỏ dấu và viết hoa, hiện cảnh báo vàng — cảnh báo, không chặn, vì tên trên sao kê ngân hàng có thể viết tắt.

Địa chỉ 2 cấp: `Tỉnh/Thành` từ `GET /api/v1/provinces`, `Phường/Xã` từ `GET /api/v1/wards?provinceCode=`, load theo tầng; chọn lại tỉnh thì reset phường, nếu không sẽ gửi lên một tổ hợp không tồn tại. Cấp quận/huyện đã bỏ — [DR-0002](../docs/ai/decisions/0002-dia-chi-lay-hang-hai-cap.md). Ngân hàng từ `GET /api/v1/banks`, và trường gửi lên là `bankCode` kèm `bankName` — [DR-0003](../docs/ai/decisions/0003-danh-muc-ngan-hang-nhan-tien.md).

**Nộp hồ sơ.** `POST :id/submit`. Trước khi gọi, hiện một `dialog` liệt kê đúng những gì còn thiếu, mỗi mục là một link `scrollIntoView` + `focus()` tới control đó ở bước tương ứng. Không toast `Vui lòng điền đầy đủ`.

### 5.3. `/vendor/apply/status` — PendingDashboard

Figma `222:11134`. Card 571px giữa trang: icon, `Hồ sơ đang được thẩm định`, một đoạn giải thích, timeline, một nút chính.

Thêm thứ Figma không có: **mốc SLA đọc được**. Backend tính `reviewDueAt` bằng `calculateReviewDueAt` (24 giờ làm việc, bỏ cuối tuần). In ra `Dự kiến có kết quả trước 17:00 thứ Năm 18/10` thay vì `trong 24 giờ` — ứng viên nộp chiều thứ Sáu mà đọc "24 giờ" sẽ gọi hotline sáng thứ Bảy.

Trang này cũng là nơi hiện `NEED_INFO`: banner + nút `Bổ sung thông tin` trỏ `/vendor/apply?step=<bước chứa field bị trả lại>`.

### 5.4. `/admin/vendor-applications` — ApprovalsTab

`data-table` trong `AdminLayout` (sidebar `Compliance Officer Dashboard Sidebar`, Figma `181:1395`). Cột: mã hồ sơ · tên pháp nhân · loại hình · ngày nộp · hạn SLA · trạng thái · hành động.

- Dòng quá hạn SLA: nền `destructive-light`, không chỉ đổi chữ. Figma có hẳn một frame cho việc này (`504:50363` — `Hồ sơ quá hạn SLA 24 giờ`) với dải cảnh báo đỏ trên đầu danh sách và 3 thẻ KPI; dựng cả hai.
- Cột hạn SLA in thời gian còn lại, không in timestamp thô: `còn 6 giờ`, `quá hạn 2 giờ`.
- Một cột hành động, nhãn đổi theo `status`: `Thẩm định` → `Xem lại` → `Xem kết quả`.
- Filter `status`, khoảng ngày và phân trang sống trên URL search params (rule C3), map thẳng vào `QueryVendorApplicationsDto`. Phân trang server, không `sort` ở client.

### 5.5. `/admin/vendor-applications/:id` — chi tiết và ba hành động

Hai cột. Trái: thuộc tính hồ sơ bằng `<dl>`, CCCD gốc (endpoint admin trả giá trị chưa mask — đây là dữ liệu định danh, không log, không cho vào URL), danh sách tài liệu với signed URL mở trong tab mới. Phải: danh sách chứng nhận OCOP, và `events` — `GET :id` trả kèm `VendorApplicationEvent[]`, in thành timeline ai làm gì lúc nào.

Ba hành động, ba kết cục khác nhau, nên ba UI khác nhau:

| Hành động       | Endpoint                | UI                                                                                                                                |
| :-------------- | :---------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| Yêu cầu bổ sung | `POST :id/request-info` | `RevisionModal` (Figma `226:15400`) — `textarea-field` ≥ 5 ký tự + chọn field và tài liệu cần bổ sung, ghi vào `requestedChanges` |
| Từ chối         | `POST :id/reject`       | `RejectModal` (Figma `226:13721`) — `textarea-field` lý do ≥ 5 ký tự; là trạng thái kết thúc nên có bước xác nhận thứ hai         |
| Phê duyệt       | `POST :id/accept`       | xác nhận, rồi toast xanh `Đã phê duyệt hồ sơ thành công. Email đã được gửi cho đối tác.` (Figma `226:15451`)                      |

Phần `chọn field cần bổ sung` trong `RevisionModal` phải sinh từ cùng danh sách field mà wizard dùng để highlight, nếu không admin tích một field mà ứng viên không thấy nó sáng lên ở đâu.

Trước khi dùng nguyên văn câu toast: kiểm `VendorApplicationReviewService.acceptApplication` có thật gửi email hay chưa. Nếu chưa, đổi câu toast, đừng hứa một email không tồn tại.

---

## 6. Hợp đồng dễ sai nhất — một schema, bốn chỗ dùng

Dữ liệu hồ sơ đi qua bốn chỗ: backend validate khi ghi · FE dựng form · FE validate trước khi gửi · backend validate lại khi `submit`. Bốn chỗ, một luật.

Hôm nay luật chỉ tồn tại ở `apps/api/src/modules/vendor-applications/dto/`. Nếu FE viết lại Zod schema của mình thì hai bộ luật sẽ phân kỳ, và chỗ lộ ra sẽ là một hồ sơ HTX bị trả lại vì mã số thuế mà FE cho là hợp lệ.

Cách đúng duy nhất: **nâng schema lên `packages/shared-types/src/vendor/application.schema.ts`**, backend bọc bằng `createZodDto`, frontend dùng làm resolver cho `react-hook-form`. Cụ thể:

1. Thêm `zod` vào dependencies của `packages/shared-types` (hiện chưa có).
2. Chuyển `createVendorApplicationSchema`, `baseProductDeclarationSchema`, `getDocumentUploadUrlSchema` sang package đó, giữ nguyên nội dung và thông điệp lỗi tiếng Việt.
3. `apps/api/.../dto/*.ts` chỉ còn `export class X extends createZodDto(schemaTuPackage)`.
4. `apps/web/src/features/vendor-onboarding/schemas/` chỉ chứa phần **thuần UI**: chia schema theo bước để validate từng bước (`.pick()`), không định nghĩa lại luật nào.

Type response vẫn **chỉ** lấy từ `@repo/api-contract`; `just contract` chạy lại sau mỗi lần đổi DTO. Tự tay viết shape response là phân kỳ âm thầm.

---

## 7. State

| Loại                                                   | Dùng gì                                    |
| :----------------------------------------------------- | :----------------------------------------- |
| Hồ sơ, danh sách chứng nhận, tài liệu, danh sách admin | TanStack Query. Không copy sang Zustand    |
| `?step=`, filter và phân trang của ApprovalsTab        | URL search params                          |
| Form của bước đang mở                                  | `react-hook-form` cục bộ                   |
| Phiên và `sessionContext`                              | `entities/session` (Zustand), selector hẹp |

Query key: `['vendor-application', 'me']` · `['vendor-application', id]` · `['admin-vendor-applications', params]` · `['admin-vendor-application', id]`. Dùng key factory trong `features/*/api/`, không viết chuỗi thủ công (rule D3).

Invalidate hẹp: thêm chứng nhận thì `invalidate(['vendor-application', id])`, không đụng danh sách admin. Admin `accept` thì invalidate cả `['admin-vendor-applications']` và `['admin-vendor-application', id]`.

Mọi gọi API qua `lib/http/client.ts`. `fetch` thô và `axios` trong feature là ESLint error (`no-restricted-globals`, mục D1).

**Draft `localStorage`: có, nhưng không chứa PII.** Bước 2 và bước 4 dài; F5 mất sạch là không chấp nhận được. Lưu theo `applicationId`, có TTL, mọi truy cập bọc `try/catch`. Loại trừ khỏi draft: `legalRepCccd`, số tài khoản ngân hàng. Những trường đó gõ lại được; để chúng nằm trong `localStorage` của một máy tính dùng chung ở trụ sở HTX thì không.

---

## 8. Upload, lưu tiến độ và idempotency

**Upload R2 ba nhịp, không hai.** `POST :id/documents/presigned-url` → `PUT` thẳng lên R2 bằng URL vừa nhận → `POST :id/documents/confirm` để lưu metadata. Nhịp giữa **không** đi qua `lib/http/client.ts`: nó là một request tới R2, không mang access token của mình. Viết một hàm riêng trong `features/vendor-onboarding/api/upload-document.ts` dùng `XMLHttpRequest` để có `onprogress` cho thanh tiến trình.

Giới hạn: backend chặn 10MB và 4 MIME type (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`). Figma ghi `PNG, JPG tối đa 5MB`. **Đã chốt 10MB** — [DR-0001](../docs/ai/decisions/0001-gioi-han-file-upload-10mb.md). Code hai phía đã đúng và FE sinh dòng hướng dẫn từ `MAX_DOCUMENT_SIZE_BYTES`; việc còn lại là sửa dòng chữ trong Figma thành `PNG, JPG, WEBP, PDF — tối đa 10MB`.

Nếu nhịp 3 thất bại sau khi nhịp 2 đã xong thì có một file rác trên R2 không có bản ghi. Cho nút `Thử lại` gọi lại `confirm` với cùng `storageKey`, đừng upload lại từ đầu.

**Lưu từng bước, không lưu cả wizard.** `PUT /vendor-applications/:id` sau mỗi bước hoàn tất và khi bấm `Lưu nháp`. Mất mạng ở bước 4 thì bước 2 và 3 đã nằm trên server.

**Idempotency cho `submit` và cho ba hành động admin.** Nút `disabled` khi `isPending`. Bấm hai lần không được tạo hai lần chuyển trạng thái — `canTransitionApplicationState` đã chặn ở backend (`SUBMITTED` không chuyển được sang `SUBMITTED`), nhưng FE phải hiện lỗi đó cho ra lỗi, không phải một toast đỏ vô nghĩa.

---

## 9. Accessibility

- Nút là `<button>`. `<a href="#">` làm nút là lỗi — và đó chính là §2.5.
- `RoleSelector` là `role="radiogroup"` với `aria-checked`, không phải hai `div` bấm được.
- Lỗi field liên kết bằng `aria-describedby`; `form-field` là nơi duy nhất sinh id đó.
- Nhảy tới mục thiếu: `scrollIntoView({ block: 'center' })` **và** `focus()`. Chỉ scroll là bỏ rơi người dùng bàn phím.
- `file-upload` nét đứt vẫn phải là một control nhận được focus và kích hoạt bằng Space; vùng kéo-thả không thay thế được `<input type="file">`.
- Wizard mobile: mọi control cao 44px. Chủ thể HTX khai hồ sơ ngoài vườn, bằng điện thoại.
- `dialog` có focus trap, trả focus về nút đã mở nó khi đóng.
- Toast có `aria-live`.
- `eslint-plugin-jsx-a11y` đã bật ở `packages/eslint-config/react.js`; `just lint` chạy `--max-warnings=0`, nên vi phạm a11y là build đỏ, không phải gợi ý.

---

## 10. i18n và định dạng

- Namespace mới: `vendor-onboarding.json` và `compliance.json`, có mặt ở **cả** `lib/i18n/locales/vi` và `locales/en`.
- Nhãn `ENTITY_TYPES`, `APPLICATION_STATUSES`, `DOCUMENT_TYPES` nằm trong file locale, map từ hằng số — không hardcode `'Hợp tác xã'` trong JSX.
- Dữ liệu do ứng viên gõ (tên pháp nhân, tên sản phẩm) **không** vào file locale: nó là dữ liệu.
- Ngày: `<time dateTime>`, format theo locale. Hạn SLA in kèm thứ trong tuần (§5.3).
- Số: `Intl.NumberFormat`, cộng `tabular-nums` cho số trong bảng.
- Một trạng thái gọi một tên ở cả ba nơi — bảng admin, trang ứng viên, email. `NEED_INFO` không được lúc gọi "Cần bổ sung" lúc gọi "Chờ phản hồi".

---

## 11. Không lấy từ Figma

| Figma                                                           | Lý do bỏ                                                                                 | Thay bằng                                                                    |
| :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------- |
| `#0F172A`, `#64748B`, `#E2E8F0`, `#F8FAFC` (bảng slate)         | không có trong `@theme`; trộn vào sẽ thành hệ màu thứ hai, và `lint-ui` chặn             | `text-foreground`, `text-muted-foreground`, `border-border`, `bg-background` |
| `#1E6915` dùng làm màu nhấn của stepper                         | xanh vàng hơn brand, là một lượt lấy mẫu khác; hai hue xanh cạnh nhau đọc như lỗi render | `bg-primary` (ramp `primary-700` = `#006a43`)                                |
| `borderRadius: 3.4028234663852886e+38px`                        | giá trị tràn số của Figma                                                                | `rounded-pill`                                                               |
| `fontSize: 13`                                                  | không có bước nào trong type scale                                                       | `text-label` (0.8125rem)                                                     |
| `fontSize: 16` cho label trường                                 | lệch thang                                                                               | `text-body` (0.875rem) hoặc `text-heading` cho tiêu đề nhóm                  |
| `#F59E0B` cho sao OCOP viết trực tiếp                           | là tier chứng nhận, không phải màu                                                       | `text-ocop-star` / `bg-ocop-star-light`                                      |
| Thanh trạng thái iOS `9:41`, sóng, wifi, pin trong frame mobile | là khung chụp của Figma, không phải UI của mình                                          | bỏ hẳn                                                                       |
| Footer lặp lại trong từng frame wizard                          | layout dùng chung                                                                        | `StorefrontFooter` của `shared/ui`                                           |
| `gap: -41px` ở thanh điều hướng mobile                          | gap âm là lỗi dựng trong Figma                                                           | `justify-between`                                                            |
| Icon vẽ rời bằng SVG inline                                     | repo chốt một bộ icon                                                                    | `lucide-react`                                                               |
| `Đã chọn` dựng bằng frame vuông 20px có dấu check               | đã có primitive                                                                          | `CheckboxField`                                                              |

---

## 12. Definition of Done

Một bước của luồng xong khi:

1. `just typecheck` và `just lint` sạch — `--max-warnings=0` như CI.
2. Boundary xanh: `lib/auth` không import `entities`; `shared/ui/can-action.tsx` không import `features`; mọi import xuyên feature đi qua `index.ts`.
3. Không raw `<button>` / `<input>` / `<select>` / `<textarea>` ngoài `shared/ui`.
   3b. `node scripts/check-ui-conventions.mjs` sạch **cho những file PR chạm vào** — không hex, không palette Tailwind mặc định, không arbitrary px, không radius / cỡ chữ / shadow ngoài thang, không `h-4 w-4`, không emoji. File mới không được thêm vi phạm vào con số 864 ở §2.7b.
4. Không `any`, không `@ts-ignore`, không `as never` — kể cả trong `test/`.
5. Type response lấy từ `@repo/api-contract`; luật validate lấy từ `@repo/shared-types` (§6); `just contract` đã chạy nếu DTO đổi.
6. Mọi chuỗi UI có mặt ở cả `vi` và `en`.
7. Route đăng ký trong `router.tsx` và bảo vệ bằng `checkAbility`, không thêm `allowedRoles` rời.
8. Danh sách admin dùng đủ sáu trạng thái của `data-table`; không cột nào `sortable` khi `QueryVendorApplicationsDto` chưa allow-list.
9. Chạy được ở bề rộng 390px: gutter 16px, không scroll ngang, control 44px.
10. Keyboard đi hết màn hình; nhảy tới mục thiếu thì focus theo.
11. Test: xem §13 — mỗi bước tự viết test của mình trước khi đánh `DONE`.
12. `just verify` exit code `0`.

---

## 13. Thứ tự làm

| Bước | Nội dung                                                                                                                                              | Vì sao đứng ở đây                                                                                  |
| :--- | :---------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------- |
| 1    | §2.1 — backend trả `context`; `just contract`; FE ghi `body.context` vào store                                                                        | Không có nó thì mọi `can(..., { vendorId })` là false. Chặn tất cả phần sau                        |
| 2    | §2.2 + §2.3 — tách ability sang `lib/auth` / `entities/session` / `shared/ui`, sửa `CanAction`                                                        | Primitive ở bước 4 cần `CanAction` dùng được từ `shared/ui`                                        |
| 3    | §2.8 + §6 — migration 4 cột mới, nâng Zod schema lên `shared-types`, chốt luật mã số thuế                                                             | Form ở bước 6 sinh từ schema này; đổi sau nghĩa là viết lại form                                   |
| 4    | §4 — port ~2400 dòng primitive từ `rts` + 3 dependency, rồi viết 3 cái đặc thù                                                                        | Không có chúng thì mọi màn hình viết raw control, và lint chặn                                     |
| 5    | §2.4 — `VendorLayout`, `AdminLayout`, 6 route, hàm điều hướng theo `status` (§3)                                                                      | Khung trước, nội dung sau                                                                          |
| 6    | §5.2 bước 2 → 3 → 4 của wizard, cộng §8 upload                                                                                                        | Đây là phần chứng minh hợp đồng ở bước 3 đúng                                                      |
| 7    | §5.3 PendingDashboard + luồng `NEED_INFO` quay lại wizard                                                                                             | Khép vòng cho ứng viên                                                                             |
| 8    | §5.4 + §5.5 ApprovalsTab, chi tiết, ba modal, màn SLA quá hạn                                                                                         | Dựng được trên `data-table` và `dialog` đã có; phần lớn là wiring                                  |
| 9    | §2.5 `SupportModal`, §2.6 dọn component mồ côi, §5.1 `/register` phân nhánh                                                                           | Nhỏ, độc lập, nhưng phải xong trước khi mở luồng cho HTX thật                                      |
| 10   | E2E smoke: F5 giữa bước 3 · deep link `?step=` sau F5 · nộp hồ sơ hai lần · `NEED_INFO` → sửa → `RESUBMITTED` → `ACCEPTED` · upload mất mạng ở nhịp 2 | Năm kịch bản này là nơi wizard thật sự vỡ                                                          |
| 11   | Dọn 864 vi phạm `lint-ui` (§2.7b), rồi bật `--color-*: initial` và thêm `lint-ui` vào `verify`                                                        | Chạy song song được với mọi bước trên; chỉ phải xong trước khi nói design system đã được cưỡng chế |

Bước 1 không gộp vào bước nào khác và không chạy song song với bước 2. Nó là một PR backend riêng, merge trước, vì nếu `context` đổi shape sau khi FE đã dựng provider thì phải sửa cả hai phía cùng lúc.

Wizard (bước 6) đi trước ApprovalsTab (bước 8), không phải sau. ApprovalsTab là màn hình to hơn, nhưng wizard là nơi hợp đồng ở bước 3 bị kiểm tra thật.

---

## 14. Câu hỏi còn mở

Cả ba đã chốt. Giữ lại để biết chúng được chốt thế nào, không mở lại.

1. ~~**`acceptApplication` có gửi email không?**~~ **Đã xong.** Trước đó là không — `vendor-application-review.service.ts` không gửi gì, nên câu toast trong Figma hứa một email không tồn tại. Nay cả ba hành động `accept` / `reject` / `request-info` đều gửi thư qua `MailService.sendNotificationMail`, **sau khi** transaction commit (xem §15).
2. ~~**Mã số thuế 13 số** — dạng có gạch hay không gạch (§2.8).~~ **Đã chốt: lưu dạng có gạch.** `normalizeTaxId` trong `packages/shared-types/src/domain/vendor-application.schema.ts` nhận cả `0101234567001` và `0101234567-001`, chuẩn hoá về dạng có gạch (HANDOFF §2 bước 3).
3. ~~**Giới hạn file: 5MB hay 10MB** (§8).~~ **Đã chốt: 10MB** — [DR-0001](../docs/ai/decisions/0001-gioi-han-file-upload-10mb.md). Backend và FE đều đã 10MB, không phải sửa code; dòng chữ `5MB` trong Figma là chỗ sai.

---

## 15. Hạ tầng local (đã dựng)

`just up` nay bật đủ bốn thứ, nên toàn bộ luồng onboarding chạy được offline — không cần R2 thật, không cần SMTP thật:

| Dịch vụ     | Cổng                    | Dùng để                                                                                   |
| :---------- | :---------------------- | :---------------------------------------------------------------------------------------- |
| Postgres    | 5432                    | —                                                                                         |
| Redis       | 6379                    | —                                                                                         |
| **Mailpit** | 1025 SMTP · 8025 UI     | `just mail` mở hộp thư. Nhận mọi thư, không gửi đi đâu                                    |
| **MinIO**   | 9000 API · 9001 console | `just storage`. Hai bucket `ocopify-media-private` và `ocopify-media-public` tạo lúc boot |

MinIO thay R2 qua `R2_ENDPOINT`. Đặt biến đó thì `R2StorageService` bật `forcePathStyle` — MinIO trả `host/bucket/key`, R2 trả `bucket.host/key`; thiếu cờ này thì signed URL trỏ vào một subdomain không có DNS và upload chết với `NoSuchBucket`. Để trống biến trong staging/production là tự quay về R2 thật.

Mailpit cố ý **không** để trống `SMTP_USER`/`SMTP_PASS` trong `.env.example`: để trống thì `MailService` không dựng transporter nào cả và chỉ log `[Mail DEV MOCK]`, nghĩa là HTML của thư không bao giờ được render ra trong lúc phát triển. Có credential giả thì thư đi thật tới Mailpit và đọc được ở `:8025`.

### 15.1. Tầng mail — ba lỗi đã vá

Port từ `rts`, kèm `_layout.html` dùng chung và `notification.html` cho thư giao dịch:

- **Chèn HTML không escape.** `renderTemplateFromFile` trước đây `replaceAll` thẳng giá trị vào template. `recipientName` là họ tên người dùng tự gõ, nên một tài khoản tên `<script>` đưa thẻ đó vào hộp thư, và một tên chứa `</p>` làm vỡ layout của mọi thư tài khoản đó nhận. Nay có `escapeHtml` cộng allowlist `RAW_PLACEHOLDERS` cho phần HTML do chính service dựng.
- **OTP bị log ở mọi môi trường.** Mã xác thực được ghi ở mức `log` không điều kiện — kể cả production, nơi ai đọc được log thì đặt lại được mật khẩu bất kỳ tài khoản nào. Nay chỉ log khi **không có** transporter (tức là local), và ở mức `debug`.
- **Không có layout dùng chung.** Hai template, mỗi cái là một tài liệu HTML đầy đủ ~120 dòng, trùng nhau phần head, footer và khối `v:roundrect` cho Outlook. Nay `_layout.html` (106 dòng) giữ khung, template nội dung còn 22–24 dòng.

Thêm: preheader (thiếu nó thì Gmail lấy tên người nhận làm dòng mô tả trong inbox), phần `text:` thuần cho client không đọc HTML, khối ô số cho OTP, và 12 test — trước đó tầng mail có 0 test.

Logo trong thư là PNG trên Cloudinary, cao 56px. `env.schema.ts` **từ chối** giá trị `.svg` cho `MAIL_LOGO_URL`: Gmail, Outlook và Apple Mail đều strip SVG, nên bản emblem `.svg` trên `ocopify.pages.dev` sẽ render thành ô ảnh vỡ. Để trống biến thì thư nhúng `core/mail/assets/logo-ocopify.png` qua `cid:`, chạy cả khi client chặn ảnh từ xa.
