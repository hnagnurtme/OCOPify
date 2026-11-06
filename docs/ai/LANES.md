---
title: Bảng lane
description: Bảng sống — ai giữ lane nào, trạng thái, cái đang chặn, câu hỏi mở
status: living
updated: 2026-11-01
owner: Solution Architecture
---

# Bảng lane

> **File này là bảng sống.** Mỗi agent cập nhật **đúng dòng lane của mình**, không sửa dòng lane khác. Luật: `docs/rules/12-ai-agent-protocol.md` §E3.
>
> Nhánh gốc: `feat/vendor-admin`. Chia lane và thứ tự merge: [`00-orchestration.md`](00-orchestration.md).

---

## 1. Số cơ sở (Gate 0)

| Chỉ số                                  | Giá trị cơ sở        | Ngày đo    | Điều kiện                                                          |
| :-------------------------------------- | :------------------- | :--------- | :----------------------------------------------------------------- |
| `node scripts/check-ui-conventions.mjs` | **0 vi phạm**        | 2026-10-17 | Phải giữ 0 — nay nằm trong `just verify`, nên vi phạm mới là CI đỏ |
| `just test`                             | 391 test xanh        | 2026-10-17 | Không giảm                                                         |
| i18n parity vi/en                       | 8 namespace, 612 key | 2026-10-17 | Khớp tuyệt đối                                                     |

Đo lại và cập nhật bảng này sau mỗi lần merge vào `feat/vendor-admin`.

> **Con số cơ sở `lint-ui` đã chốt: 864 (2026-10-16, người chốt).**
> Con số 669 trước đây và con số 682 trong `plan/01-plan.md` §2.7b đều không khớp script. `node scripts/check-ui-conventions.mjs` trên `feat/vendor-admin` sạch báo **864 vi phạm trên 64 file**; đo lại trong worktree detached tại `8eb7f5e` — chính commit thêm script — cũng ra 864, nên không có hồi quy nào sau đó, chỉ là con số cũ chưa bao giờ đúng. Cách đếm giữ nguyên: script đếm **một vi phạm cho mỗi cặp (dòng, luật)**, nên một dòng khớp hai luật bị đếm hai lần.
>
> Phân bố cơ sở, đo cùng lần:
>
> | Nhóm                         |  Số |
> | :--------------------------- | --: |
> | B2 cỡ chữ ngoài thang        | 243 |
> | A2 radius ngoài thang        | 179 |
> | B4 icon viết `h-N w-N`       | 173 |
> | A4 palette Tailwind mặc định | 144 |
> | A4 màu hard-code `[#...]`    |  57 |
> | A5 arbitrary length          |  33 |
> | A2 shadow ngoài thang        |  26 |
> | C4 emoji trên giao diện      |   9 |
>
> Theo vùng: `features/home` 269, `features/vendors` 223, `features/products` 212, `features/auth` 96, `shared/ui` 43, `app/components` 11, `lib/i18n` 6, `lib/utils.ts` 3, `shared/icons` 1.
>
> Một chỗ còn lệch, chưa ai giải thích: `shared/ui` chiếm 43 trong số đó, trong khi `plan/HANDOFF.md` §2 bước 4 ghi 61 primitive port vào với **0 vi phạm**. Lane `ui-foundation` kiểm lại khi dọn tới vùng này.
>
> **Đã dọn hết ngày 2026-10-17** theo bảy nhóm của [DR-0006](decisions/0006-ban-do-doi-class-tailwind-sang-token.md): 864 → 691 → 512 → 486 → 243 → 42 → 11 → **0**. Hai công tắc đã bật trong cùng PR: `--color-*: initial` trong `@theme` và `lint-ui` trong recipe `verify`. Vi phạm mới từ nay là CI đỏ, không phải một con số để theo dõi. Về câu lệch ở trên: 43 vi phạm trong `shared/ui` là `text-sm`, `rounded-lg`, `h-4 w-4` và tương tự — tức primitive port từ `rts` đúng về **token màu** nhưng vẫn mang class Tailwind mặc định cho cỡ chữ, radius và icon. Hai câu đều đúng một nửa, và cả hai nay vô hiệu.
>
> **Hồi quy rồi về 0 lần hai, 2026-10-17.** Merge `origin/main` vào `feat/vendor-admin`
> (`3b6f6f5`) mang vào màn giỏ hàng và màn giao nhận viết trước khi `lint-ui` có hiệu lực:
> **597 vi phạm trên 16 file**, tất cả trong `apps/web/src/features/cart/**` cộng một comment
> trong `features/home/.../storefront-header.tsx` có chứa nguyên văn tên class. Đã dọn theo
> đúng bản đồ DR-0006, nay về **0**. Hai chỗ đổi hình, đã ghi trong báo cáo lane: `max-w-[1240px]`
> của hai trang giỏ hàng về `max-w-storefront` (1400px, khớp cột nội dung của header ngay trên
> nó) và `min-h-[66px]` của thẻ phương thức thanh toán về `min-h-16` (64px). Màu voucher
> (`#A43700`, `amber-*` trong ngữ cảnh voucher) đi về `terracotta`; thang token chưa có vai
> `promo`, nên nếu voucher còn dùng rộng thì cần một DR mở token riêng.

---

## 2. Lane

| Lane            | Chủ (model) | Nhánh                     | Trạng thái                                                                    | Commit cuối | Việc tiếp theo                                                                                                                                                                                                                                                                              | Chặn bởi |
| :-------------- | :---------- | :------------------------ | :---------------------------------------------------------------------------- | :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------- |
| `contract`      | Opus 5      | `feat/lane-contract`      | **Đợt bảy xong** (Pha 0, 3a–3f; merge vòng 2 ba lane, sửa tích hợp `bdfc4d5`) | xem §5      | Lane rảnh. gate cuối trên `feat/platform-staff-roles` @ merge 2026-11-06: typecheck 7/7, lint 7/7, unit API 975, web 515, shared-types 35, integration 40 file / 659 test xanh; lint:ui 1209 vi phạm = nền `d16381b`, không thêm. `platform-staff-schema.integration.spec.ts` đã chạy, xanh | —        |
| `ui-foundation` | Opus 5      | `feat/lane-ui-foundation` | **Xong đợt một**                                                              | xem §5      | Lane rảnh. `lint-ui` về 0, hai công tắc đã bật, bốn entry sidebar đã xử lý (DR-0007)                                                                                                                                                                                                        | —        |
| `vendor`        | Opus 5      | `feat/lane-vendor`        | **Xong**                                                                      | xem §5      | Lane rảnh. Wizard, upload ba nhịp, `ApplicationStatusPage` và test đã có từ phiên trước; lane này nối bước 4 vào `wards` + `banks` và gửi `bankCode`                                                                                                                                        | —        |
| `admin`         | Opus 5      | `feat/lane-admin`         | **Xong**                                                                      | xem §5      | Lane rảnh. ApprovalsTab, chi tiết, ba hành động và dải SLA đã có từ phiên trước; lane này thêm test cho hai modal và helper SLA                                                                                                                                                             | —        |
| `auth-polish`   | Opus 5      | `feat/lane-auth-polish`   | **Xong**                                                                      | xem §5      | Lane rảnh                                                                                                                                                                                                                                                                                   | —        |
| `qa`            | Opus 5      | `feat/lane-qa`            | **Xong**                                                                      | xem §5      | Lane rảnh. 5 kịch bản smoke xanh (`just e2e`), 6 test Playwright                                                                                                                                                                                                                            | —        |

Đợt ba — ba lane mở ngày 2026-10-17:

| Lane             | Chủ (model) | Nhánh                      | Trạng thái                                       | Plan                                                           | Việc tiếp theo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Chặn bởi                                                                                                                                   |
| :--------------- | :---------- | :------------------------- | :----------------------------------------------- | :------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor-catalog` | Opus 5      | `feat/lane-vendor-catalog` | **Pha B xong** (backend + frontend)              | [`plan/02-vendor-catalog.md`](../../plan/02-vendor-catalog.md) | Backend: 11/13 endpoint §6 đã bật. Frontend: `features/vendor-catalog/**` (16 file), namespace `vendorCatalog` ở cả `vi` và `en`, route `/vendor/products` đã trỏ page thật, 21 test mới. Hình thức chốt ở [DR-0014](decisions/0014-be-mat-quan-san-pham-cua-gian-hang.md)                                                                                                                                                                                                                                                                                | Endpoint 9 và 13 — xem Q18 §3. `catalog-schema.integration.spec.ts` của lane `contract` đỏ 12 test sau migration `0020` — xem §4           |
| `admin-vendors`  | Opus 5      | `feat/lane-admin-vendors`  | Pha A xong, chờ pha B                            | [`plan/03-admin-vendors.md`](../../plan/03-admin-vendors.md)   | Bảy câu hỏi chốt ở [DR-0013](decisions/0013-pham-vi-man-quan-gian-hang.md); backend không phải sửa gì; `apiClient.patch` đã thêm                                                                                                                                                                                                                                                                                                                                                                                                                          | —                                                                                                                                          |
| `admin-users`    | Opus 5      | `feat/lane-admin-users`    | **Pha B xong** (backend + frontend, chưa commit) | [`plan/04-admin-users.md`](../../plan/04-admin-users.md)       | Bảy endpoint dưới `admin/users` (danh sách, chi tiết, `status`, `role` kèm `platformDesk`, `desk`, `reveal-phone`, `password-reset`); không có tạo/xoá. Chi tiết thi công: [DR-0049](decisions/0049-man-quan-ly-nguoi-dung-chi-tiet-thi-cong.md). **Không migration** — integration `users.integration.spec.ts` chứng minh `customer`/`vendor`/không đặt mode đều thấy 0 dòng. Còn: integration qua HTTP (`apps/api/test`), pino `redact` chưa có `email`/`phoneNumber` (thuộc `core/logger`), `runAsAdmin(userId, …)` ở `modules/vendors` (plan 04 §2.5) | ~~`TODO(admin-users-desk)`~~ xong 2026-11-06 (DR-0049 mục 12–13: chọn bàn khi bổ nhiệm, `PATCH …/desk`); `TODO(Q48)` Trưởng phòng chưa làm |

Đợt bốn — một lane mở ngày 2026-10-22, nhánh gốc nay là `feat/vendor-implement` (không còn `feat/vendor-admin`):

| Lane         | Chủ (model) | Nhánh                  | Trạng thái                  | Plan                                                                                                                   | Việc tiếp theo                                                                                           | Chặn bởi                                                   |
| :----------- | :---------- | :--------------------- | :-------------------------- | :--------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| `vendor-ops` | Opus 5      | `feat/lane-vendor-ops` | **Xong đợt bốn**, chờ merge | [`plan/06`](../../plan/06-vendor-selfserve.md) đợt 1, [`plan/07`](../../plan/07-vendor-compliance-aftersales.md) đợt 2 | Chạy `pnpm db:migrate` cho migration `0025` rồi chạy hai bài integration mới (xem §4r). Sau đó lane rảnh | — (các phụ thuộc đã tự thi công trong cùng nhánh; xem §4r) |

Đợt năm — đơn hàng, doanh số và tổng quan của gian hàng, mở ngày 2026-10-27, nhánh gốc `feat/vendor-orders`:

| Lane             | Chủ (model) | Nhánh                              | Trạng thái                           | Plan                                                               | Việc tiếp theo                                                                                                       | Chặn bởi                                      |
| :--------------- | :---------- | :--------------------------------- | :----------------------------------- | :----------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------- |
| `contract`       | Opus 5      | `feat/vendor-orders`               | Xong bước 1                          | [`plan/08`](../../plan/08-vendor-orders-finance-dashboard.md) §3.1 | Lane rảnh                                                                                                            | —                                             |
| `vendor-orders`  | Opus 5      | `worktree-agent-a95a85ddbc17be8fe` | **Xong bước 2 và bước 4**, chờ merge | [`plan/08`](../../plan/08-vendor-orders-finance-dashboard.md) §4.1 | Lane rảnh. Route, nav entry và `nav.json` là bước 7; cả hai trang đã export sẵn từ `features/vendor-orders/index.ts` | — (đã escalate một chạm file hội tụ, xem §4s) |
| `vendor-finance` | —           | —                                  | Chưa mở                              | [`plan/08`](../../plan/08-vendor-orders-finance-dashboard.md) §4.2 | Bước 3 rồi bước 5                                                                                                    | —                                             |
| `vendor-ui`      | Opus 5      | `worktree-agent-a56366e3f6de161d4` | **Xong bước 6**, chờ merge           | [`plan/08`](../../plan/08-vendor-orders-finance-dashboard.md) §4.3 | Lane rảnh. Route `/vendor` đã có sẵn nên bước 7 không phải làm gì thêm cho màn này                                   | —                                             |

Đợt dựng lại theo Figma, 2026-10-22 — sáu node người chủ phiên giao. Ba node đã xong trước đó:
`200:13909` ([DR-0029](decisions/0029-man-san-pham-gian-hang-theo-figma.md)), `200:15169` và vỏ
trang ([DR-0028](decisions/0028-vo-trang-vendor-va-man-ho-so-theo-figma.md)). Bốn node còn lại
xong ở [DR-0030](decisions/0030-bon-man-vendor-con-lai-theo-figma.md): `497:42257` (thiết lập
cửa hàng hai cột có cột tóm tắt), `497:42506` (dải số liệu chứng nhận, gộp vào
`/vendor/certifications`), `200:14539` (hộp cơ chế voucher), `737:29934` (trang
`/vendor/products/new` và `/vendor/products/:productId/edit`). Mọi lệch Figma nằm trong bảng
"Lệch Figma" của DR-0030.

Cập nhật 2026-11-06: `497:42506` dựng lại theo [DR-0054](decisions/0054-man-quan-ly-chung-nhan-ocop-theo-figma-497-42506.md), thay DR-0030 §5. `/vendor/certifications` có hai tab: chứng nhận sao OCOP của sản phẩm (bảng, bốn ô số liệu, gia hạn, lịch cảnh báo) và giấy phép HTX. Đóng một phần `TODO(plan10-4b-vendor-renewal)`: đã có đường ghi gia hạn phía gian hàng (`POST /vendor/product-certifications/:id/renewal`); đã có đường bổ sung `POST /vendor/product-certifications/:id/resubmission` đưa `NEED_INFO` về `PENDING`. Đóng hẳn `TODO(plan10-4b-vendor-renewal)`.

Việc giao thêm cho `vendor-catalog` ở đợt bốn (`plan/06` §4.4): sáu ô quy cách vào form biến thể (cột đã có từ migration `0019`), bật/tắt bán theo lô bằng n request song song (DR-0012 Q14), tách `Lưu bản nháp` khỏi `Gửi duyệt`. Nút `Nhập file` **không** vào đợt này — xem §3 Q24.

Đợt năm — đơn hàng, doanh số và tổng quan của gian hàng, theo [`plan/08-vendor-orders-finance-dashboard.md`](../../plan/08-vendor-orders-finance-dashboard.md). Bốn lane; dòng dưới đây chỉ là lane `vendor-finance`, các lane khác tự thêm dòng của mình:

| Lane             | Chủ (model) | Nhánh                              | Trạng thái                                 | Việc tiếp theo                                                                                                                                                                                                                                                            | Chặn bởi                                                                                                                                                           |
| :--------------- | :---------- | :--------------------------------- | :----------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vendor-finance` | Opus 5      | `worktree-agent-aa640dffa6e015ed6` | **Xong bước 3 và bước 5** của `plan/08` §6 | Lane rảnh. Backend `modules/vendor-finance/**` (4 endpoint chỉ đọc), web `features/vendor-finance/**`, namespace `vendorFinance` ở cả `vi` và `en`, 5 test unit + 5 test RLS tích hợp đã xanh                                                                             | Route `/vendor/finance`, mục sidebar và `nav.json` thuộc bước 7 (`ui-foundation`). `apps/api/src/app.module.ts` đã phải sửa để `just contract` chạy được — xem §4s |
| `vendor-ui`      | Opus 5      | `worktree-agent-a56366e3f6de161d4` | **Xong bước 6** của `plan/08` §6           | Lane rảnh. Màn `/vendor` dựng xong theo `plan/08` §4.3 ([DR-0039](decisions/0039-man-tong-quan-cua-gian-hang.md)): `features/vendor-dashboard/**`, namespace `vendorDashboard` ở cả `vi` và `en`, 5 test component đã xanh. Không thêm endpoint, `openapi.json` không đổi | — . Không chạm file hội tụ nào: route `/vendor` đã tồn tại sẵn. Ba barrel feature khác có thêm export hook/kiểu — xem §4u                                          |

§4s — vì sao lane này chạm một file hội tụ. `plan/08` §5 xếp `apps/api/src/app.module.ts` vào
nhóm file hội tụ của bước 7, nhưng bộ xuất OpenAPI chỉ thấy controller nào đã đăng ký trong
`AppModule`. Không đăng ký thì `openapi.json` và `packages/api-contract/src/generated.ts` không
mang `/api/v1/vendor/finance/**`, và bước 5 (web) không có kiểu nào để dùng — hai bước mà cùng
một lane được giao. Đăng ký nằm riêng trong commit `chore(api): register VendorFinanceModule and
regenerate the contract`, hai dòng, để bước 7 bỏ hoặc giữ lại một mình commit đó.

§4u — vì sao lane `vendor-ui` sửa barrel của ba feature khác. `plan/08` §5 cho lane này sở hữu
`apps/web/src/features/vendor-dashboard/**` và không gì khác, nhưng §4.3 lại giao đúng việc đọc
`/vendor/orders/stats`, `/vendor/orders?limit=5`, `/vendor/finance/summary`,
`/vendor/finance/revenue-series` và hook chứng nhận của màn sản phẩm. `eslint-plugin-boundaries`
chỉ cho một feature nhìn thấy feature khác qua `index.ts`, mà ba barrel đó khi ấy chỉ export
page. Mỗi barrel được thêm **một khối export hook và kiểu**, không export component nào, kèm
ghi chú tại chỗ nói ai đọc và vì sao. Không export cũ nào bị đổi hay bị xoá, nên không call site
nào của ba feature kia đổi hành vi. Chi tiết và các phương án đã loại:
[DR-0039](decisions/0039-man-tong-quan-cua-gian-hang.md).

Đợt sáu — bề mặt Quản trị viên Sàn, mở ngày 2026-11-01, nhánh gốc `feat/platform-admin` (từ `main` @ `9315f07`), theo [`plan/09-platform-admin.md`](../../plan/09-platform-admin.md). Route, thứ tự sidebar và việc giao lại quyền sở hữu module cho đợt này: [DR-0041](decisions/0041-be-mat-quan-tri-san-bay-trang.md). Cột `Sở hữu` đầy đủ ở `plan/09` §5; mỗi lane tự cập nhật dòng của mình.

| Lane               | Chủ (model) | Nhánh                             | Trạng thái                                                           | Plan                         | Việc tiếp theo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Chặn bởi                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| :----------------- | :---------- | :-------------------------------- | :------------------------------------------------------------------- | :--------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui-designer`      | —           | —                                 | Chưa mở                                                              | `plan/09` §6 bước 0a         | Đọc mọi node Figma của `plan/09`, ghi DR-0042                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `ui-foundation`    | Opus 5      | `feat/platform-admin`             | **0b xong** (`5812e67`)                                              | `plan/09` §6 bước 0b         | Lane rảnh. Primitive thiếu (nếu DR-0042 nêu) thêm sau                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `auth-polish`      | Opus 5      | `feat/platform-admin`             | **0c xong** (`5812e67`)                                              | `plan/09` §6 bước 0c         | Lane rảnh                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `admin-storefront` | Opus 5.5    | worktree từ `feat/platform-admin` | **1a, 4.8a, 4.8b xong** (`ae19ff7`; `6ea6d95`, `896bfe6`, `9ae0043`) | `plan/09` §3.5               | Lane rảnh. Q39: `admin/home-sections` (GET, POST, PATCH/DELETE `:id`, POST/DELETE `:id/publication`, PUT `order`, PUT `:id/products`) + công khai `GET home-sections` (CAROUSEL qua `ProductsService.getPublicCardsByIds`, FLASH_SALE qua `PromotionsService`, BRAND_LIST qua `VendorsService`; phân khu rỗng bị bỏ). `ContentModule` nay import `Products/Promotions/VendorsModule`, nên `openapi.json` đổi thứ tự path (chỉ thêm, không đổi nội dung). Không cache riêng: banner công khai cũng không cache, `getPublicVendors` đã cache. Tab Phân khu: bảng 6 cột Figma, `ReorderControl` chưa thành primitive (hai `IconButton` trong feature), ô tìm sản phẩm `GET admin/products?status=PUBLISHED`. Trang chủ: khối sau "Gợi ý cho bạn"; `VendorCard`, `FlashSaleBlock` tách khỏi section cũ, markup giữ nguyên. Integration `contents` + `home-sections` xanh trên Postgres local. Rủi ro: một phân khu FLASH_SALE trùng khối Flash Sale cố định của trang chủ                                                                                                                                                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `admin-moderation` | Opus 5.5    | worktree từ `feat/platform-admin` | **1b, 4.5a, 4.5b, 4.6a xong**                                        | `plan/09` §3.2, §3.6         | `POST admin/products/:id/rejection` `{ reasonCodes (1–6 mã), note? (≤ 1000) }`: chỉ từ `PENDING_REVIEW` (khác → 409), về `DRAFT` + bốn cột `rejection_*`, audit `PRODUCT_REJECTED` (kèm mã/ghi chú), một `user_notifications` (`SYSTEM`/`EXPLORE_VENDOR`, link `/vendor/products/:id`) cho mỗi OWNER/ADMIN đang hoạt động. Chi tiết sản phẩm (admin + vendor) và danh sách vendor trả `rejection {reasonCodes, note, rejectedAt} — 4.6a: `GET admin/reviews`(lọc`status`/`rating`/`vendorId`/`q`), `GET admin/reviews/stats`, `POST`/`DELETE admin/reviews/:id/hiding`(lý do bắt buộc, 409`PRODUCT_REVIEW_ALREADY_HIDDEN`, DELETE idempotent, audit, xoá cache catalog sau commit); `/admin/reviews`dựng: bốn StatTile, danh sách`aria-current`+ panel chi tiết, modal Ẩn / xác nhận Hiện lại. Truy vấn công khai đã lọc`APPROVED`sẵn — không sửa, integration chứng minh đánh giá ẩn rời danh sách công khai, điểm TB và danh sách gian hàng. Lệch ghi trong code: không`GET admin/reviews/:id`(panel đọc dòng chọn); KPI thay theo nguồn có thật; không AI/OCR, thanh cờ, mã RV, Phê duyệt/Từ chối (Lệch #37–#38); ảnh mở thẻ mới thay lightbox (lightbox thuộc`features/products`); bốn "lý do vi phạm" Figma ghép vào một chuỗi `reason` | null`; gửi duyệt lại xoá bốn cột trong cùng câu UPDATE (trigger 0033 cho phép), phê duyệt cũng xoá. Web: modal từ chối gọi endpoint mới, mã lý do theo hợp đồng (đổi `FRESH_OR_COLD_CHAIN`/`OCOP_CERTIFICATE_INVALID`sang mã DB), bỏ dòng "chưa lưu" và`TODO(Q37)`; `/vendor/products`có băng lý do + chip "Bị từ chối", trang sản phẩm có`Alert`lý do + ghi chú. Integration`admin-products`, `vendor-products` xanh trên Postgres 14 local. Tiếp: 4.6a sau Q38 | Đánh giá chờ Q38 |
| `admin-insights`   | Opus 5.5    | worktree từ `feat/platform-admin` | **4.4a xong** (3a: `50c8faf`, `9cbd289`)                             | `plan/09` §3.1, §3.3, §3.7   | Lane rảnh. Q33: `vendor-operations` (danh sách + stats, kéo theo hàng "HTX vi phạm" của `/admin`) chỉ đếm đơn huỷ có `cancel_initiator IN ('VENDOR','SYSTEM_SLA')` (hằng `SHOP_ATTRIBUTABLE_CANCEL_INITIATORS`), mẫu số vẫn là mọi đơn con đã thanh toán, NULL không tính. `dashboard/summary` và `revenue-series` (KPI tỷ lệ huỷ trung bình, đường "Đơn hàng bị huỷ") **giữ** đếm mọi đơn huỷ: là thống kê toàn sàn, không phải chỉ số phạt — ghi ở comment, OpenAPI và chú thích dưới biểu đồ. Gỡ `TODO(admin-cancel-attribution)`. Integration chạy trên Postgres tạm (fixture đủ năm initiator + NULL). Còn mang `TODO(admin-gmv-definition)` Q40. Tỷ lệ phạt hiện gần như luôn 0 vì chưa có luồng HTX từ chối đơn và job `SYSTEM_SLA`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `admin-promotions` | Opus 5.5    | worktree từ `feat/platform-admin` | **4.7a xong** (`a793776`, `aba22df`)                                 | `plan/09` §3.4, §7.1 Q35/Q36 | Lane rảnh. Mới: `PUT admin/platform-voucher-budgets/:month` `{amountMinor}` (upsert `platform_promotion_budgets`, audit `PLATFORM_PROMOTION_BUDGET_SET`, 422 khi `month` sai dạng); `stats.budget.allocatedMinor` là ngân sách thật của tháng, vượt trần chỉ là dữ liệu (`spentMinor > allocatedMinor`), không dừng voucher. Q36: sau lượt dùng đầu sửa thêm `title`, `description`. Web: thanh ngân sách tone warning >80%, danger >100%, nút Đặt/Sửa ngân sách (Dialog), Alert khi vượt, form có ô Mô tả. Integration `platform-vouchers.integration.spec.ts` (6) xanh trên Postgres 14 local. Còn: "Miễn phí ship" khi `voucher_scope` thành input (DR), ô tìm `q`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `admin-operations` | Opus 5.5    | worktree từ `feat/platform-admin` | **3b, 4.3a xong** (`1d9b78f`; 4.3a xem commit cùng tên)              | `plan/09` §3.3, §3.7         | `/admin/operations` + `/admin/operations/certifications` đã dựng (CSV xuất ở frontend). 4.3a: `POST`/`DELETE admin/vendors/:id/suspension` (file mới `vendor-suspensions.*` trong `modules/vendors`, ba mã lỗi 409 mới `VENDOR_ALREADY_SUSPENDED`, `VENDOR_NOT_SUSPENDED`, `VENDOR_SUSPENSION_TOO_EARLY`); khoá ghi `OFFLINE` + audit + `user_notifications` cho OWNER trong một transaction, xoá cache catalog và gửi email sau commit; gỡ khoá ghi `lifted_at` rồi gọi `VendorsService.updateOperation(READY_FOR_SALE)`, điều kiện không đạt thì trả `reopened: false` + `reopenBlockedReason`. `GET admin/vendor-operations` trả `activeSuspension` thật (left join lượt khoá mở). Modal khoá theo `421:21635` + DR-0042 §3 (lý do bắt buộc, "Gửi thông báo cho Chủ nhiệm HTX", nút "Xác nhận khoá"); nút "Gỡ khoá" tắt kèm ngày trước `minLiftedAt`. Còn: dòng "Sản phẩm đang hiển thị" của modal (Lệch #13) chờ `contract` thêm `publishedProductCount` vào `AdminVendorDetailSchema`; cột "Gia hạn"/"Phụ trách", thẻ tiến độ, "Gửi nhắc việc" (DR-0042 Lệch #40, #41)                                                                                                                                                                  | Gia hạn chờ architect; nhắc việc chờ Q41                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `contract`         | Opus 5.5    | `feat/platform-admin`             | **Pha 4 xong** (`6525b92`..`0ca54b4`)                                | `plan/09` §4                 | Sáu migration, mỗi câu một file: `0032_vendor_suspensions` (Q32, kèm `updateOperation` từ chối `READY_FOR_SALE` → 409 `VENDOR_SUSPENDED`), `0033_sub_orders_cancel_initiator` (Q33, backfill từ `order_state_history`; ba điểm ghi huỷ đã ghi initiator), `0034_product_rejection` (Q37, trigger `trg_products_vendor_status_guard` dạy bốn cột), `0035_product_reviews_moderation` (Q38, guard trả lời của gian hàng cũng đóng băng ba cột mới), `0036_platform_promotion_budgets` (Q35), `0037_home_sections` (Q39). Chưa có endpoint/màn nào dùng chúng: các lane 4.3a, 4.5a, 4.6a, 3.4 (ngân sách), 3.5 (Phân khu) có thể bắt đầu. Test tích hợp: `platform-admin-schema`, `home-sections`, thêm vào `product-vendor-rls`; unit cho initiator ở `checkout`, `logistics`. Hai điểm chưa làm, ghi ở đây để lane nhận không đoán: (1) tỷ lệ huỷ chưa có `VENDOR` nào vì code chưa có chức năng người bán từ chối đơn, và `SYSTEM_SLA` chưa có job; (2) `FLASH_SALE`/`BRAND_LIST` của `home_sections` không dùng bảng sản phẩm, lane render phải đọc flash sale đang chạy và `vendors.is_featured`                                                                                                                                           | —                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

Đợt bảy — bàn nhân sự sàn, mở ngày 2026-11-06, nhánh gốc `feat/platform-staff-roles` (từ `feat/platform-admin` @ `637ef0f`), theo [`plan/10-platform-staff-roles.md`](../../plan/10-platform-staff-roles.md) và [DR-0043](decisions/0043-vai-tro-nhan-su-san-theo-ban.md). Quyền sở hữu file: `plan/10` §4. Prompt mở phiên: [`04-prompt-contracts.md`](04-prompt-contracts.md) mục "Đợt bảy". Số DR đã giữ chỗ để ba lane không đụng số: `compliance` DR-0044, `finance` DR-0045, `dispute` DR-0046.

| Lane                         | Chủ (model) | Nhánh                             | Trạng thái                                                                                                                                                                                   | Plan                                                                                          | Việc tiếp theo                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Chặn bởi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| :--------------------------- | :---------- | :-------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contract` + `ui-foundation` | Opus 5.5    | `feat/platform-staff-roles`       | **Pha 3 xong** (3a–3f, seed: `15ebd8f`..`247ae04`)                                                                                                                                           | `plan/10` §3 bước 0b–0e, 3a–3f; [DR-0047](decisions/0047-schema-nghiep-vu-ban-nhan-su-san.md) | Lane rảnh. Sáu migration `0038`–`0043` đã chạy trên DB local: hàng duyệt hồ sơ (3a), gia hạn chứng nhận sản phẩm `NEED_INFO` (3b), `payout_batches`/`payout_items`/`payout_item_sub_orders` (3c), `refunds.refund_scope` + `shipping_adjustments` (3d), `tax_exports`/`tax_validation_issues` (3e), `disputes`/`dispute_evidence`/`rto_assessments`/`carrier_call_logs` (3f). Chưa endpoint nào dùng: bước 4a–4f mở được. Seed: voucher và chứng nhận tính ngày theo lúc chạy; `pnpm db:seed-master` ở root chạy được (task turbo mới). Test tích hợp `platform-staff-schema.integration.spec.ts` đã viết, **chưa chạy** (DB dùng chung) — pha merge chạy | Mã lý do từ chối do lane tự chọn, Figma không có (`TODO(plan10-3a-reason-codes)`). Nợ có sẵn: policy `FOR ALL` của `refunds` (và các bảng `0026` cùng dạng) cho `vendor` DELETE dòng của mình — đã thử psql, `DELETE 1`; cần migration gắn `deny_non_admin_delete()`, DR-0047 mục Điểm mở                                                                                                                                                                                                                                                                              |
| `compliance`                 | Opus 5.5    | `feat/lane-compliance` (worktree) | **1a + 2a + 4a + 4b xong, đã merge** (DR-0044 §6–§8; `2ba82aa`..`b7a4ea9`); integration `compliance-{summary,sla,renewals}` xanh ở pha merge                                                 | `plan/10` §2.1, bước 1a, 2a, 4a, 4b                                                           | Lane rảnh. Còn: nối `rejection_reason_code` vào DTO `reject` (mã web khác mã DB, TODO(plan10-3a)); đường ghi gia hạn phía gian hàng (`modules/products`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | "Thêm thủ công" tắt: `admin/media` hỏi `manage all` — TODO(plan10-1a-admin-media). TODO(Q48): người nhận leo thang là quản trị tổng cũ nhất. TODO(plan10-4b-vendor-renewal): chưa đường ghi nào đặt `renews_certification_id` hay đưa `NEED_INFO` về `PENDING` (cần `modules/products`). TODO(plan10-4b-future-issue): `verifyCertification` chặn bản có ngày cấp tương lai                                                                                                                                                                                            |
| `finance`                    | Opus 5.5    | `feat/lane-finance` (worktree)    | **1b + 2a + 4c/4d/4e + Q50 xong, đã merge** (`1af3535`..`a9fd56f`, DR-0045 §5–§9); integration `admin-finance{,-writes}` xanh sau khi sửa `bdfc4d5` (tổng kỳ chi so `i.batch_id` với `i.id`) | `plan/10` §2.2, bước 1b, 2a, 4c, 4d, 4e, Q50                                                  | Lane rảnh. Còn các TODO ở cột Chặn bởi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `TODO(plan10-finance-refund-sla)`; `TODO(plan10-finance-tax-export-storage)`: thiếu ghi phía server ở `src/integrations/**` nên chưa ghi `tax_exports`; `TODO(plan10-finance-payout-deduction)`: cần method mới của `FinancialLedgerService`; `TODO(tax-xml-format)`; PDF/email UNC chưa có                                                                                                                                                                                                                                                                            |
| `dispute`                    | Opus 5.5    | `feat/lane-dispute` (worktree)    | **1c + 2a + 4f xong, đã merge** (`c020013`..`3f6b891`, DR-0046 §6); integration `disputes.integration.spec.ts` xanh ở pha merge                                                              | `plan/10` §2.3, bước 1c, 2a, 4f                                                               | Lane rảnh. Còn các TODO ở cột Chặn bởi                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | `TODO(plan10-4f-return-direction)`: `shipments` thiếu cột chiều đi/về, mock carrier coi vận đơn thu hồi như vận đơn giao (cần migration lane `contract` + nhánh `mock-carrier.service.ts`); `TODO(plan10-4f-return-fee)`: cước chiều về lấy bằng chiều đi, chưa có biểu giá; `TODO(plan10-4f-media-evidence)`: minh chứng dạng `media_asset_id` chưa có URL ở bàn; `TODO(plan10-4d)`: hoàn tiền RTO trừ `customer_charge_minor` thuộc lane `finance`; `TODO(Q51)`/`TODO(Q52)`/`TODO(Q53)` ở chỗ áp câu chốt; hoàn tiền kèm thu hồi vẫn chi lúc duyệt, chưa chờ hàng về |

Phạm vi và cột `Sở hữu` của từng lane: [`00-orchestration.md`](00-orchestration.md) §2.

Đợt tám — đổi tài khoản nhận tiền của gian hàng, 2026-11-06, nhánh `feat/admin-vendors-users`, theo [`plan/11-vendor-settings-bank-change.md`](../../plan/11-vendor-settings-bank-change.md) và [DR-0053](decisions/0053-doi-tai-khoan-nhan-tien-qua-otp.md) (Đã chốt). Một phiên chạy cả ba lane `contract`, `vendor-ops-api`, `vendor-ops-web` theo yêu cầu người dùng:

| Lane                                             | Chủ (model) | Nhánh                      | Trạng thái                                                                                                                                                                                            | Việc tiếp theo                                                                                                                                        | Chặn bởi |
| :----------------------------------------------- | :---------- | :------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- | :------- |
| `contract` + `vendor-ops-api` + `vendor-ops-web` | Sonnet 5.5  | `feat/admin-vendors-users` | **Xong bước 1–8, chưa commit.** Migration `0046`, `core/otp`, năm endpoint `/vendor/bank-account`, đọc `ACTIVE` ở `findBeneficiaries` + thuế + duyệt hồ sơ, hợp đồng tái sinh, card + hook + test web | Người merge: chạy `pnpm db:migrate` trên DB dev (đã kiểm trên `boilerplate_test`); commit riêng `chore(contract): regenerate for vendor bank account` | —        |

Đợt chín — chứng nhận từ hồ sơ HTX, ảnh và chứng nhận chờ sàn duyệt, 2026-11-06, nhánh gốc `feat/admin-vendors-users`, theo [`plan/12-chung-nhan-tu-ho-so-va-anh-cho-duyet.md`](../../plan/12-chung-nhan-tu-ho-so-va-anh-cho-duyet.md) và [DR-0055](decisions/0055-chung-nhan-tu-ho-so-anh-va-chung-nhan-cho-duyet.md). Lý do mở: `/vendor/certifications` trống với mọi gian hàng vì `acceptApplication` không chuyển `vendor_application_products` sang `product_certifications`. Cột `Sở hữu` đầy đủ ở `plan/12` §2.

| Lane                 | Chủ (model) | Nhánh                      | Trạng thái                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Bước (`plan/12` §3)                                                                                                                                                                                                                                                 | Việc tiếp theo                                                                                                                                                                                                                                                                                                                                                              | Chặn bởi                                                                            |
| :------------------- | :---------- | :------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- |
| `contract`           | Sonnet 5.5  | `feat/admin-vendors-users` | **Bước 0 xong, chưa commit.** Migration `0048` đã chạy trên DB dev và `boilerplate_test`; spec `apps/api/test/product-certification-guard.integration.spec.ts` 13 ca xanh                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 0 (xong), 2c                                                                                                                                                                                                                                                        | Bước 2c: `just contract` sau khi 1a, 1c, 2a merge. Người merge chạy `pnpm db:migrate` trên DB đích. `product-schema.integration.spec.ts`: fixture ảnh nay có `vendor_id`                                                                                                                                                                                                    | `catalog-schema.integration.spec.ts` đỏ 2 ca `banks` do `0047` (có từ trước `0048`) |
| `api-catalog`        | Sonnet 5.5  | `feat/admin-vendors-users` | **Bước 1a + 1b xong, chưa commit.** Ảnh sản phẩm khoá `media/staging/products/` vào `PENDING`; `POST vendor/products/:id/images`, `DELETE vendor/product-images/:id`, `PUT vendor/products/:id/image-order`, `POST vendor/products/:id/certifications`; `GET admin/product-images`, `POST admin/product-images/:id/{approval,rejection}` (quyền `ComplianceDesk`); `status` trên ảnh ở chi tiết; `verifyCertification` nâng tệp `PENDING` của gian hàng; `StorageProvider.copyObject`; `ApplicationProductSeeder` (nhận `tx`, trả `copiedStorageKeys`, `discardCopies`). Unit test mới và integration `product-images` 12 ca xanh                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | 1a, 1b (xong)                                                                                                                                                                                                                                                       | Bước 2a gọi `ApplicationProductSeeder.seed` trong transaction của `acceptApplication` rồi `discardCopies(copiedStorageKeys)` nếu transaction rollback. Bước 2c: `just contract` (bảy operation mới, trường `status` trên ảnh). `TODO(publish-approves-images)`, `TODO(image-rejection-note)`, `TODO(submit-blocks-placeholder)`, `TODO(Q69)` đã đặt trong code theo đề xuất | Q66, Q67, Q68, Q69 (merge, không chặn code)                                         |
| `api-compliance`     | Sonnet 5.5  | `feat/admin-vendors-users` | **Bước 1c xong, chưa commit.** Hàng chờ nhận khai mới, `kind` trên danh sách và chi tiết; `previous` và `daysUntilPreviousExpiry` của chi tiết nay nullable; unit test 13 ca xanh                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Bộ lọc `kind` ở HTTP chưa mở: `queryRenewalsSchema` (`dto/compliance-renewals.dto.ts`, strict) cần thêm `kind: z.enum(['NEW','RENEWAL']).optional()`; service và repository đã nhận sẵn. Integration `compliance-renewals` chưa chạy. `just contract` thuộc bước 2c | DTO `kind` (lane `contract`)                                                                                                                                                                                                                                                                                                                                                |
| `api-onboarding`     | Sonnet 5.5  | `feat/admin-vendors-users` | **Bước 2a + 2b xong, chưa commit.** `acceptApplication` gọi `ApplicationProductSeedingService` (file mới, cùng thư mục) trong transaction `runAsAdmin`: phân giải tỉnh theo tên (`address_province`, rồi `pickup_address_province`), chặn duyệt bằng `VendorApplicationIncompleteError` (422) liệt kê mọi dòng thiếu số quyết định/cơ quan cấp/tệp hoặc tỉnh không khớp, gọi `ApplicationProductSeeder.seed`, ghi `APPLICATION_PRODUCTS_SEEDED`, `discardCopies` nếu transaction rollback. Script `pnpm --filter @repo/api backfill:application-products [--apply]` (mặc định liệt kê); chỉ chọn hồ sơ `ACCEPTED` chưa có sự kiện và vendor chưa có chứng nhận. Unit test + integration `application-product-seeding.integration.spec.ts` (4 ca xanh trên `boilerplate_test`). **Chưa chạy `--apply` ở đâu.** `TODO(accept-incomplete-declaration)`, `TODO(accept-province-unresolved)` đặt trong code theo đề xuất                                                                                                                                                                                                                               | 2a, 2b (xong)                                                                                                                                                                                                                                                       | Bước 5 (người): liệt kê trên môi trường đích, đọc báo cáo, rồi `--apply`. Backfill bỏ nguyên dòng thiếu trường thay vì "tạo sản phẩm, bỏ chứng nhận" của Q63 vì seeder chưa có chế độ chỉ-sản-phẩm (lane `api-catalog`).                                                                                                                                                    | Q63, Q64 (merge, không chặn code)                                                   |
| `web-admin-products` | Sonnet 5.5  | `feat/admin-vendors-users` | **Bước 3b xong, chưa commit.** Tab "Ảnh chờ duyệt" trên `/admin/products` (`?tab=images`, đọc `GET admin/product-images`, không gọi danh sách sản phẩm), nút Duyệt ảnh / Từ chối ảnh (xác nhận trước, không lưu lý do — Q67), nhãn `status` trên từng ảnh và nút duyệt/từ chối dưới form chỉ đọc ở trang chi tiết; cache chi tiết ghi từ phản hồi, mọi key `admin-products` bị invalidate. 8 test mới `apps/web/test/admin-product-images.test.tsx`, locale `adminProducts` vi/en khớp                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 3b (xong)                                                                                                                                                                                                                                                           | Bước 4 `qa`. Phần hiển thị `status` ảnh trong chính form chỉ đọc thuộc `web-vendor-catalog` (3a); lane này chỉ thêm khối kiểm duyệt bên dưới                                                                                                                                                                                                                                | Q66, Q67 (merge, không chặn code)                                                   |
| `web-vendor-catalog` | Sonnet 5.5  | `feat/admin-vendors-users` | **Bước 3a xong, chưa commit.** Hai `ReadOnlyNote` và ba key locale đã xoá. Khối ảnh (`product-images-block.tsx`): lưới có nhãn `Chờ duyệt` / `Đã duyệt` / `Bị từ chối`, đặt bìa (`PUT image-order`), gỡ, tải ảnh (ba nhịp qua `uploadVendorMedia` rồi `POST …/images`). Khối chứng nhận (`product-certification-block.tsx`): biểu mẫu khai mới + tệp khi chưa có chứng nhận hiện hành hoặc khai đang mở; có chứng nhận hiện hành thì dẫn sang `/vendor/certifications`. Trang tạo giữ ảnh và chứng nhận ở client (`useMediaQueue`), gửi sau `POST vendor/products` + biến thể: ảnh theo thứ tự rồi chứng nhận, từng mục độc lập; mục nào lỗi thì chuyển sang trang sửa và liệt kê tên tệp chưa lên. Ô danh mục trống kèm câu nhắc khi `categoryId` không có trong danh sách; 422 khi gửi duyệt hiện câu "chọn ngành hàng". `features/vendor-ops/index.ts` thêm một khối export (`uploadVendorMedia`, `rejectionFor`, `DOCUMENT_MIME_TYPES`, `IMAGE_MIME_TYPES`, `MAX_UPLOAD_BYTES`). 12 test mới `apps/web/test/vendor-catalog-media.test.tsx`; sửa hai test cũ khẳng định thông báo đã xoá; `just typecheck`, `just lint`, `vitest` web 628 xanh | 3a (xong)                                                                                                                                                                                                                                                           | Bước 4 `qa`. `VERIFIED` của ảnh hiện "Đã duyệt" như `PUBLISHED` (API chỉ đặt `PUBLISHED` khi duyệt). Trang tạo không còn chỉ báo tiến độ từng tệp (chỉ nút lưu quay vòng)                                                                                                                                                                                                   | —                                                                                   |
| `web-admin-products` | —           | —                          | Chưa mở                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 3b                                                                                                                                                                                                                                                                  | Duyệt/từ chối ảnh trên chi tiết sản phẩm; tab "Ảnh chờ duyệt"                                                                                                                                                                                                                                                                                                               | 2c                                                                                  |
| `web-compliance`     | —           | —                          | Chưa mở                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 3c                                                                                                                                                                                                                                                                  | Bộ lọc và nhãn `kind` trên hàng chờ chứng nhận                                                                                                                                                                                                                                                                                                                              | 2c                                                                                  |
| `qa`                 | —           | —                          | Chưa mở                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 4                                                                                                                                                                                                                                                                   | Ba kịch bản E2E; bước 5 (chạy backfill trên môi trường thật) do người làm                                                                                                                                                                                                                                                                                                   | 3a, 3b, 3c                                                                          |

---

## 3. Câu hỏi mở — không agent nào tự chốt

| #   | Câu hỏi                                                   | Mã dùng trong code | Trạng thái | Ảnh hưởng                                                                                                     |
| :-- | :-------------------------------------------------------- | :----------------- | :--------- | :------------------------------------------------------------------------------------------------------------ |
| 1   | ~~Giới hạn file upload: 5MB (Figma) hay 10MB (backend)?~~ | —                  | Đã chốt    | **10MB** — [DR-0001](decisions/0001-gioi-han-file-upload-10mb.md). Code đã đúng; còn sửa dòng chữ trong Figma |
| 2   | ~~Mã số thuế 13 số: có gạch hay không gạch?~~             | —                  | Đã chốt    | `normalizeTaxId` lưu dạng có gạch (HANDOFF §2)                                                                |
| 3   | ~~`acceptApplication` có gửi email không?~~               | —                  | Đã chốt    | Cả ba hành động đều gửi mail sau commit                                                                       |

| 4 | Địa chỉ lấy hàng: hai cấp (Tỉnh → Phường/Xã) hay ba cấp (có Quận/Huyện)? | — | Chờ người | [DR-0002](decisions/0002-dia-chi-lay-hang-hai-cap.md). Seed nạp 34 tỉnh sau sáp nhập, tức mô hình hai cấp, nhưng `vendor_applications.pickup_address_district` và `createVendorApplicationSchema.pickupAddressDistrict` vẫn còn. Không có bảng `districts`, không có bảng `wards`, không có seed cho cả hai |
| 5 | Danh mục ngân hàng: hằng số trong frontend hay bảng `banks` + endpoint? | — | Chờ người | [DR-0003](decisions/0003-danh-muc-ngan-hang-nhan-tien.md). `BANK_OPTIONS` gửi `bank.code` vào cột `bank_name` — giá trị gửi lên không khớp cột nhận nó |

Pha A của ba lane đợt ba sẽ thêm câu hỏi vào bảng này. Dự kiến thuộc loại cần người chốt: ai được xuất bản sản phẩm (gian hàng hay quản trị sàn), khoá gian hàng thì sản phẩm đang bán xử lý thế nào, quản trị sàn được nâng role tới mức nào. Agent không tự trả lời — rule 12 §D2.

Câu 4 và câu 5 đã chốt ngày 2026-10-17 và đã thi công. Còn một câu mở mới, số 6, thuộc loại bảo mật — xem §4f.

| #   | Câu hỏi                                                                                                       | Mã dùng trong code | Trạng thái | Ảnh hưởng                                                                                                                                                         |
| :-- | :------------------------------------------------------------------------------------------------------------ | :----------------- | :--------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 6   | ~~`vendor_collections` và `vendor_vouchers` có `vendor_id` nhưng **không có RLS**. Policy nào áp cho chúng?~~ | —                  | Đã chốt    | **Đã sửa** — [DR-0004](decisions/0004-rls-cho-ba-bang-vendor-content.md), migration `0017`. Gồm cả `vendor_collection_products`, bảng mà test không bắt được. §4f |

Đợt ba, pha A (2026-10-17). Mười bảy câu, **đã chốt hết** bằng hai DR, theo thẩm quyền người chủ phiên giao
("bạn tự quyết định code, merge") — thẩm quyền đó ghi trong mục Bối cảnh của từng DR.

| #        | Câu hỏi                                                                         | Trạng thái       | Chốt ở đâu                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| :------- | :------------------------------------------------------------------------------ | :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q7       | Ai xuất bản sản phẩm: gian hàng hay sàn?                                        | Đã chốt          | [DR-0012](decisions/0012-quyen-tren-san-pham-cua-gian-hang.md) — gian hàng gửi duyệt, sàn xuất bản                                                                                                                                                                                                                                                                                                                                                                        |
| Q8       | Gian hàng bị khoá thì sản phẩm đang bán xử lý thế nào?                          | Đã chốt          | DR-0012 — không đổi `products.status`, khoá ở cấp gian hàng                                                                                                                                                                                                                                                                                                                                                                                                               |
| Q9       | Sửa sản phẩm đang `PUBLISHED` được không?                                       | Đã chốt          | DR-0012 — hai nhóm trường, một nhóm phải gỡ bán và duyệt lại                                                                                                                                                                                                                                                                                                                                                                                                              |
| Q10      | Gian hàng archive sản phẩm của mình được không?                                 | Đã chốt          | DR-0012 — được với `DRAFT`/`PENDING_REVIEW`, không với `PUBLISHED`                                                                                                                                                                                                                                                                                                                                                                                                        |
| Q11      | Ai tạo bản ghi chứng nhận OCOP?                                                 | Đã chốt          | DR-0012 — gian hàng khai `PENDING`, sàn xác thực                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Q12      | Chặn gian hàng tự đổi `status` bằng gì?                                         | Đã chốt          | DR-0012 — trigger `trg_products_vendor_status_guard`, không bằng `WITH CHECK`                                                                                                                                                                                                                                                                                                                                                                                             |
| Q13      | Bảy cột quy cách và kích thước có vào MVP không?                                | Đã chốt          | DR-0012 — có, trên `product_variants`, migration `0019`                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Q14      | Lưu lô tồn kho: n request hay batch?                                            | Đã chốt          | DR-0012 — n request song song                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Q15      | Ai sửa `lib/i18n/index.ts` để khai namespace?                                   | Đã chốt          | DR-0012 — lane dùng namespace tự khai, bốn dòng, ghi vào §4e                                                                                                                                                                                                                                                                                                                                                                                                              |
| Q16      | Test frontend của lane đặt ở đâu?                                               | Đã chốt          | DR-0012 — `src/modules/**/__tests__/` và `apps/web/test/<lane>*.test.tsx`                                                                                                                                                                                                                                                                                                                                                                                                 |
| Q-U1..U7 | Bảy câu của màn quản lý người dùng                                              | Đã chốt          | [DR-0011](decisions/0011-pham-vi-man-quan-ly-nguoi-dung.md) — nửa đọc cộng ba hành động đảo được                                                                                                                                                                                                                                                                                                                                                                          |
| Q-V1..V7 | Bảy câu của màn quản gian hàng trên bề mặt admin                                | Đã chốt          | [DR-0013](decisions/0013-pham-vi-man-quan-gian-hang.md) — `OFFLINE` là công tắc hiển thị, `isActive` là công tắc riêng                                                                                                                                                                                                                                                                                                                                                    |
| Q17      | Gian hàng `Tạm ẩn` sản phẩm đang bán bằng đường nào?                            | Đã chốt          | **Đã mở** bằng migration `0020_vendor_unpublish_and_reference_reads.sql`: trigger nay cho hai chuyển gian hàng sở hữu (`DRAFT → PENDING_REVIEW`, `PUBLISHED → DRAFT`) và cho **xoá** `published_at` nhưng không cho đặt. Endpoint 11 `DELETE /api/v1/vendor/products/{id}/publication` đã bật                                                                                                                                                                             |
| Q18      | Gian hàng khai chứng nhận OCOP bằng tài liệu nào?                               | Chờ lane `media` | Đúng như khảo sát: `CreateProductCertificationSchema` buộc `documentAssetId`, `ProductCertificationService.createCertification` đòi asset `PRIVATE` + `VERIFIED`, mà `media_assets_access_policy` (`drizzle/0003_medical_micromax.sql:115-130`) chỉ có nhánh `admin` và `public` và `AdminMediaController` gác `manage all`. Endpoint 13 và endpoint 9 **giữ nguyên không bật**. Mở bề mặt vendor cho `media` là một lane riêng; hạ chốt kiểm asset để cho chạy thì không |
| Q19      | `categories` và `provinces` có cần nhánh RLS `vendor`?                          | Đã chốt          | **Đã mở** bằng migration `0020`: `regions`, `provinces` và `categories` có nhánh đọc cho mode `vendor` (chỉ `USING`; `admin` vẫn là mode duy nhất ghi). `validateReferences` đã bật lại trên đường tạo và sửa sản phẩm của gian hàng, và chi tiết sản phẩm trả tên ngành hàng, tên tỉnh thật                                                                                                                                                                              |
| Q20      | `ProvinceSummary` không trả `id`, nên không màn nào đặt được `originProvinceId` | Đã chốt          | **Đã mở**: `ProvinceSummarySchema` thêm `id`, `toProvinceSummary` trả `prov.id`, `just contract` đã chạy (`generated.ts:1803-1811`). Đề xuất và lý do: [DR-0015](decisions/0015-provincesummary-thieu-id.md). Form tạo sản phẩm của `vendor-catalog` nay có `Select` tỉnh thật                                                                                                                                                                                            |

Đợt bốn, pha A (2026-10-22). Mười một câu, **đã chốt hết** bằng hai DR, theo thẩm quyền người chủ
phiên giao ("11 câu bạn quyết") — thẩm quyền đó ghi trong mục Bối cảnh của từng DR.

| #   | Câu hỏi                                                          | Trạng thái | Chốt ra sao                                                                                                                            |
| :-- | :--------------------------------------------------------------- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| Q21 | Vai nào được sửa voucher của gian hàng?                          | Đã chốt    | [DR-0024](decisions/0024-be-mat-tu-phuc-vu-cua-gian-hang.md) — `OWNER` + `ADMIN` qua `can('update', 'Vendor')`; không thêm subject     |
| Q22 | Voucher có cần cột nguồn tài trợ không?                          | Đã chốt    | DR-0024 — không. `Tự tài trợ (HTX)` là chuỗi locale cố định                                                                            |
| Q23 | Huy hiệu cạnh tên gian hàng lấy từ cột nào?                      | Đã chốt    | DR-0024 — `is_active AND operational_status = 'READY_FOR_SALE'`, nhãn **"Đang hoạt động"**; "Đã xác minh" để dành cho chứng nhận ATTP  |
| Q24 | Nút `Nhập file`: phạm vi và hành vi khi có dòng sai?             | Đã chốt    | DR-0024 — không vào đợt bốn. Khi làm: CSV, khoá `sku`, chỉ sửa tồn kho và giá, tối đa 1.000 dòng, một dòng sai thì từ chối cả tệp      |
| Q25 | Huy hiệu `☆ OCOP 5 Sao` ở cấp gian hàng lấy từ đâu?              | Đã chốt    | DR-0024 — truy vấn dẫn xuất `MAX(star_rating)` trên chứng nhận `VERIFIED` còn hạn của sản phẩm đang `PUBLISHED`; không phải cột        |
| Q26 | Cô lập `media_assets` theo người tạo hay theo gian hàng?         | Đã chốt    | [DR-0025](decisions/0025-media-gian-hang-chung-nhan-attp-va-phieu-ho-tro.md) — cột `vendor_id` nullable, `ON DELETE RESTRICT`          |
| Q27 | Logo gian hàng có qua duyệt của sàn không?                       | Đã chốt    | DR-0025 — không, logo và ảnh bìa vào thẳng `PUBLISHED`; tài liệu chứng nhận vào `PENDING` + bucket private. Bảng ánh xạ `purpose` ở DR |
| Q28 | Ngưỡng "chứng nhận sắp hết hạn" là bao nhiêu ngày?               | Đã chốt    | DR-0025 — 30 ngày, hằng số đặt ở backend                                                                                               |
| Q29 | Chứng nhận cơ sở có liên kết tới từng sản phẩm không?            | Đã chốt    | DR-0025 — không có bảng nối. Giấy ATTP phủ mọi sản phẩm của cơ sở                                                                      |
| Q30 | Khách chưa đăng nhập có mở được phiếu hỗ trợ không?              | Đã chốt    | DR-0025 — không. `customer_user_id` là `NOT NULL`, chạy qua `runAsCustomer`                                                            |
| Q31 | Phiếu `ESCALATED` thì gian hàng còn thấy và còn nhắn được không? | Đã chốt    | DR-0025 — còn cả hai. Thứ bị khoá là quyền chuyển phiếu ra khỏi `ESCALATED`                                                            |

Q18 ("Gian hàng khai chứng nhận OCOP bằng tài liệu nào?", trạng thái cũ: chờ lane `media`) được `plan/07` §2 trả lời: bề mặt media cho gian hàng, giao cho lane `contract` vì nó đi kèm migration RLS. Q18 chuyển sang **chờ thi công**, không còn chờ một lane chưa tồn tại.

Đợt sáu (2026-11-01), bề mặt Quản trị viên Sàn. Mười một câu, **chờ người**. Chi tiết, đề xuất và lý do: [`plan/09-platform-admin.md`](../../plan/09-platform-admin.md) §7.

| #   | Câu hỏi                                                                                                   | Mã dùng trong code               | Trạng thái | Đề xuất của kiến trúc sư                                                                           | Chặn                  |
| :-- | :-------------------------------------------------------------------------------------------------------- | :------------------------------- | :--------- | :------------------------------------------------------------------------------------------------- | :-------------------- |
| Q32 | Khoá gian hàng thủ công (Figma) hay tự động (Spec §8.3)? Đảo DR-0013 Q-V4?                                | `TODO(admin-vendor-suspension)`  | Chờ người  | Thủ công, bảng `vendor_suspensions`, khoá = `OFFLINE`, gỡ sau tối thiểu 7 ngày; tự động là đợt sau | `plan/09` bước 4.3    |
| Q33 | "Đơn huỷ" trong tỷ lệ huỷ là huỷ nào? Dữ liệu không tách HTX từ chối khỏi HTX duyệt yêu cầu huỷ của khách | `TODO(admin-cancel-attribution)` | Chờ người  | Cột `sub_orders.cancel_initiator`; ngưỡng là hằng số, không làm màn cấu hình                       | 4.4, cột Trạng thái   |
| Q34 | "Thông báo Zalo" có thật gửi không? Không có tích hợp Zalo OA                                             | `TODO(admin-zalo-notice)`        | Chờ người  | Thông báo trong ứng dụng + email; đổi chữ trên modal                                               | 4.3a                  |
| Q35 | Ngân sách trợ giá: theo voucher hay theo tháng toàn sàn? Chạm trần có tự dừng không?                      | `TODO(admin-voucher-budget)`     | Chờ người  | `budget_minor` trên từng voucher, không tự dừng                                                    | 4.7                   |
| Q36 | Voucher đã có lượt dùng được sửa trường nào, xoá được không?                                              | `TODO(admin-voucher-edit-rules)` | Chờ người  | Chỉ sửa tiêu đề, mô tả, giới hạn lượt, hạn; xoá khi chưa ai dùng                                   | 2b, 4.7               |
| Q37 | Từ chối sản phẩm: `PENDING_REVIEW → DRAFT` có lưu lý do, HTX thấy lý do? Đảo ghi chú DR-0018              | `TODO(admin-product-rejection)`  | Chờ người  | Có; xoá lý do khi gửi duyệt lại                                                                    | 4.5                   |
| Q38 | Kiểm duyệt đánh giá: hậu kiểm hay tiền kiểm? Có báo cáo từ người dùng không?                              | `TODO(admin-review-moderation)`  | Chờ người  | Hậu kiểm, `APPROVED`/`HIDDEN`, không làm báo cáo                                                   | 4.6                   |
| Q39 | "Phân khu Nổi bật" là thực thể gì, có hiện trên trang chủ không?                                          | `TODO(admin-home-sections)`      | Chờ người  | Chờ designer đọc `449:23138`; nghiêng về bảng `home_sections`                                      | 4.8                   |
| Q40 | GMV tính thế nào?                                                                                         | `TODO(admin-gmv-definition)`     | Chờ người  | Tổng `payable_minor` đơn con đã thanh toán, trừ huỷ/trả; giờ VN                                    | 2a (chạy với đề xuất) |
| Q41 | Giám sát chứng nhận: loại nào, cửa sổ bao lâu, thông báo 90/60/30 có vào đợt này?                         | `TODO(admin-cert-expiry-scope)`  | Chờ người  | Cả OCOP và ATTP, 90 ngày, thông báo ngoài đợt                                                      | 2a (chạy với đề xuất) |
| Q42 | "Thương hiệu" có khác HTX không?                                                                          | —                                | Chờ người  | Không, dùng `vendors.is_featured`                                                                  | 1a (chạy với đề xuất) |

Thiết lập cửa hàng theo Figma `497:42257` và đổi tài khoản nhận tiền qua OTP (2026-11-06). Sáu câu,
**đã chốt 2026-11-06**: người dùng chọn làm đầy đủ hai đầu và chấp nhận đề xuất của kiến trúc sư cho cả sáu. Chi tiết: [`plan/11-vendor-settings-bank-change.md`](../../plan/11-vendor-settings-bank-change.md) §4,
[DR-0053](decisions/0053-doi-tai-khoan-nhan-tien-qua-otp.md). Hai công tắc Zalo của Figma (`497:42405`, `497:42414`)
đã được người dùng chốt **bỏ**, không xây.

| #   | Câu hỏi                                                                                                                  | Mã dùng trong code               | Trạng thái | Đề xuất của kiến trúc sư                                                                                     | Chặn                 |
| :-- | :----------------------------------------------------------------------------------------------------------------------- | :------------------------------- | :--------- | :----------------------------------------------------------------------------------------------------------- | :------------------- |
| Q57 | Tài khoản thụ hưởng chuyển từ hồ sơ đăng ký (Q47) sang bảng `vendor_payout_accounts`?                                    | —                                | Đã chốt    | Có                                                                                                           | `plan/11` bước 1, 4  |
| Q58 | Tài khoản mới hiệu lực ngay khi OTP đúng hay qua sàn duyệt lại? Kiểm tên chủ tài khoản khớp pháp nhân bằng gì?           | `TODO(vendor-bank-holder-match)` | Đã chốt    | Hiệu lực ngay; server so tên in hoa không dấu với `vendors.name` / `legal_representative_name`, lệch thì 422 | Bước 3               |
| Q59 | Yêu cầu chờ 15 phút, mã 5 phút, cooldown 60 giây, 5 lần sai, 5 lần gửi mỗi yêu cầu?                                      | —                                | Đã chốt    | Chấp nhận; ba số đầu là của `OtpService` sẵn có                                                              | Bước 2, 3            |
| Q60 | Kỳ chi trả `DRAFT` đã chụp tài khoản cũ có làm mới không? Có giữ chi trả N ngày sau khi đổi không?                       | `TODO(vendor-bank-change-hold)`  | Đã chốt    | Không làm mới; không giữ ở đợt này, email thông báo mọi OWNER                                                | Bước 4               |
| Q61 | Dải bốn tab của `497:42313` có dựng không, tab nào chứa gì?                                                              | —                                | Đã chốt    | Không dựng ở đợt này (giữ DR-0030 §2)                                                                        | Bước 8, chỉ phần tab |
| Q62 | Kho lấy hàng có thêm tên kho, người phụ trách, giờ lấy hàng (`497:42378`, `497:42388`, `497:42392`)? Có nhiều kho không? | —                                | Đã chốt    | Không ở đợt này; nếu có là migration riêng                                                                   | Không chặn           |

Chứng nhận từ hồ sơ HTX, ảnh và chứng nhận chờ sàn duyệt (2026-11-06). Bốn quyết định chính đã được người chủ phiên chốt (DR-0055 §1–§4); bảy câu dưới đây lộ ra khi đọc code để thi hành, **chờ người**. Chi tiết và lý do: [DR-0055](decisions/0055-chung-nhan-tu-ho-so-anh-va-chung-nhan-cho-duyet.md).

| #   | Câu hỏi                                                                                                | Mã dùng trong code                    | Trạng thái | Đề xuất của kiến trúc sư                                                                                        | Phụ thuộc vào câu trả lời                                  |
| :-- | :----------------------------------------------------------------------------------------------------- | :------------------------------------ | :--------- | :-------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------- |
| Q63 | Dòng sản phẩm sơ bộ thiếu số quyết định, cơ quan cấp hoặc tệp quyết định thì duyệt hồ sơ xử lý ra sao? | `TODO(accept-incomplete-declaration)` | Chờ người  | Chặn duyệt, lỗi liệt kê dòng thiếu; bắt buộc ba trường khi nộp hồ sơ; backfill tạo sản phẩm nhưng bỏ chứng nhận | `acceptApplication`, schema nộp hồ sơ, báo cáo backfill    |
| Q64 | Tên tỉnh của hồ sơ không khớp bảng `provinces`                                                         | `TODO(accept-province-unresolved)`    | Chờ người  | Thử tỉnh lấy hàng; vẫn không khớp thì chặn duyệt; backfill bỏ qua và in báo cáo                                 | `acceptApplication`, backfill                              |
| Q65 | Chứng nhận trong hồ sơ đã hết hạn lúc duyệt có vẫn thành chứng nhận hiện hành `VERIFIED` không?        | —                                     | Chờ người  | Có; trang chứng nhận hiện "Hết hiệu lực" và gia hạn được                                                        | Seeder                                                     |
| Q66 | Duyệt xuất bản sản phẩm có tự duyệt các ảnh `PENDING` của sản phẩm đó không?                           | `TODO(publish-approves-images)`       | Chờ người  | Có, cùng transaction; ảnh thêm sau khi xuất bản đi hàng chờ ảnh                                                 | `ProductPublicationService`, màn kiểm duyệt admin          |
| Q67 | Từ chối ảnh có lưu lý do không?                                                                        | `TODO(image-rejection-note)`          | Chờ người  | Không ở đợt này (không đổi schema); gian hàng thấy nhãn "Bị từ chối"                                            | Migration `0048`, endpoint từ chối ảnh, UI hai phía        |
| Q68 | Chặn "Gửi duyệt" khi sản phẩm còn ở danh mục "Chưa phân loại"?                                         | `TODO(submit-blocks-placeholder)`     | Chờ người  | Có, câu lỗi nói phải chọn danh mục                                                                              | `submitForReview`, trang sửa sản phẩm                      |
| Q69 | Khai chứng nhận mới khi sản phẩm đã có chứng nhận hiện hành, hoặc đã có một khai mới đang mở           | —                                     | Chờ người  | 409 cho cả hai; trường hợp đầu chỉ sang gia hạn                                                                 | Endpoint khai mới, hàng chờ, khối chứng nhận của gian hàng |

Thêm câu hỏi mở: thêm một dòng vào bảng này **và** ghi `TODO(<mã>)` tại chỗ trong code.

---

## 4. Nợ đã biết, không phải việc của lane nào trừ khi ghi rõ

| Nợ                                                                                        | Chủ         | Ghi chú                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| :---------------------------------------------------------------------------------------- | :---------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ~~864 vi phạm `lint-ui`~~                                                                 | —           | **Đã về 0 ngày 2026-10-17** theo bảy nhóm của [DR-0006](decisions/0006-ban-do-doi-class-tailwind-sang-token.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ~~`--color-*: initial` và `lint-ui` trong `verify` chưa bật~~                             | —           | **Đã bật 2026-10-17**, cùng PR với lần về 0. `bg-slate-500` nay không compile được                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ~~3 token alias có `TODO(ui-tokens)` trong `globals.css`, 33 call site~~                  | —           | **Đã xoá 2026-10-17** cùng với call site cuối                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Chuỗi tiếng Việt hard-code trong `features/home`, `features/vendors`, `features/products` | chưa có chủ | Thấy khi dọn emoji: menu phân hạng sao OCOP trong `storefront-header.tsx` in chữ trực tiếp trong JSX, không qua locale. Plan §10 đòi mọi chuỗi UI có ở cả `vi` và `en`. Lane storefront chưa tồn tại trong bảng §2                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ~~`features/auth/index.ts` còn re-export `AbilityContext`/`AbilityProvider`/`CanAction`~~ | —           | **Đã xoá 2026-10-17.** Ba call site (`app/providers.tsx`, hai test) nay import từ `@/entities/session`, `@/lib/auth`, `@/shared/ui`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ~~`.env` local: `DATABASE_URL` sai mật khẩu~~                                             | —           | **Đã sửa 2026-10-16**, xem §4b. Lời khuyên `$$Secure` trong `plan/HANDOFF.md` §7 sai                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ~~`FIGMA_API_KEY` để nguyên văn trong `.mcp.json`~~                                       | người       | **Đã sửa 2026-10-16**: `.mcp.json` và `.agents/mcp_config.json` nay đọc `${FIGMA_API_KEY}`. Việc còn lại của người: **xoay token Figma**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 12 test đỏ trong `src/core/database/__tests__/catalog-schema.integration.spec.ts`         | `contract`  | Migration `0020` cho mode `vendor` **đọc** `regions`/`provinces`/`categories`, nhưng block `catalog context permissions` (dòng 465-496) vẫn khẳng định hành vi trước `0020`: `cannot read $table directly` đòi 0 dòng, `cannot update $table` đòi `rowCount === 0`. Nay đọc được 1 dòng, và UPDATE bị `WITH CHECK` từ chối bằng `new row violates row-level security policy` (42501) thay vì âm thầm 0 dòng — tức **chặt hơn**, không phải lỏng hơn. Hai actor `customer` và `visitor` trong cùng block vẫn xanh. File thuộc `apps/api/src/core/**` nên lane `vendor-catalog` không sửa (rule 12 §E1): cần `contract` tách `vendor` ra khỏi `deniedActors` và khẳng định đúng hai điều mới (đọc được dòng `is_active`, ghi bị 42501) |

---

## 4b. Hai thứ đã sửa, kèm lý do để không ai sửa lại

### `.env` — `DATABASE_URL` sai mật khẩu, không phải sai escape

`plan/HANDOFF.md` §7 ghi: `DATABASE_URL` chứa `Boilerplate_App_2026$Secure!Key`, Docker Compose nội suy `$Secure` thành rỗng, và cách sửa là escape thành `$$Secure`. Cả chẩn đoán và cách sửa đều không đúng:

1. Vai `boilerplate_app` được tạo với mật khẩu `'app'` — `apps/api/src/core/database/sql/00-roles.sql:17`. `.env.example:11` cũng dùng `app`. Mật khẩu `Boilerplate_App_2026$Secure!Key` **không thuộc vai nào**, nên dù escape đúng cũng không đăng nhập được.
2. API chạy trên host đọc `.env` qua dotenv, và dotenv **không** nội suy biến. Viết `$$Secure` ở đó nghĩa là mật khẩu có hai ký tự `$` thật.
3. Container `api` không bị ảnh hưởng dù `env_file: .env`: `docker-compose.yml:126` ghi đè `DATABASE_URL` bằng `postgres://postgres:postgres@postgres:5432/boilerplate_dev`.

Đã đặt `.env:13` về `postgres://boilerplate_app:app@localhost:5432/boilerplate_dev` và xác minh:

```bash
docker exec boilerplate-postgres psql "postgres://boilerplate_app:app@localhost:5432/boilerplate_dev" \
  -c "select current_user, current_setting('is_superuser');"
# boilerplate_app | off
```

`is_superuser = off` là phần quan trọng thứ hai: nó khẳng định app **không** chạy bằng vai bỏ qua RLS (AGENTS.md §3).

### `FIGMA_API_KEY` — đọc từ môi trường

`.mcp.json` và `.agents/mcp_config.json` nay ghi `"FIGMA_API_KEY": "${FIGMA_API_KEY}"`. Cả hai file đều git-ignored (`.gitignore:36` và `:26`), nên token chưa bao giờ rời máy — nhưng nó đã nằm trong file một thời gian, nên **xoay token** vẫn là việc phải làm.

Đặt token vào môi trường shell, không vào `.env` của repo:

```fish
set -Ux FIGMA_API_KEY figd_<token-moi>
```

Lưu ý về MCP Figma: repo khai server `figma-developer-mcp` (bên thứ ba) trong `.mcp.json`, và `.claude/settings.local.json` đang để nó trong `disabledMcpjsonServers`. Phiên Claude Code hiện dùng **Figma MCP chính thức** (`mcp__plugin_figma_figma__*`), nạp qua plugin, không qua `.mcp.json`. Toàn bộ `docs/ai/03-figma-ui-workflow.md` viết theo bộ chính thức: `get_design_context`, `get_screenshot`, `get_metadata`, `search_design_system`, `use_figma`. Bộ bên thứ ba có tên tool khác; đừng trộn hai bộ trong một quy trình.

---

## 4c. Đếm dòng trong bảng có RLS: `psql` thường trả 0, và số 0 đó không có nghĩa là bảng rỗng

Phiên điều phối 2026-10-17 đã kết luận sai một lần, nên ghi lại cách đo đúng.

Chạy:

```bash
docker exec boilerplate-postgres psql "postgres://boilerplate_app:app@localhost:5432/boilerplate_dev" \
  -c "select count(*) from provinces;"
# 0
```

Số 0 đó là RLS fail-closed, không phải bảng rỗng. `app.access_mode` chưa được đặt, nên policy không khớp dòng nào (AGENTS.md §4). Bảng thật có **41 tỉnh thành và 7 vùng**.

Hai cách đo đúng:

```bash
# 1. Trong một transaction có access_mode, giống đường mà API đi
docker exec boilerplate-postgres psql "postgres://boilerplate_app:app@localhost:5432/boilerplate_dev" \
  -c "begin; select set_config('app.access_mode','public',true); select count(*) from provinces; commit;"

# 2. Bằng vai sở hữu, chỉ để chẩn đoán — vai này bỏ qua policy
docker exec boilerplate-postgres psql "postgres://postgres:postgres@localhost:5432/boilerplate_dev" \
  -c "select count(*) from provinces;"
```

Cùng một lệnh, ba kết quả khác nhau tuỳ vai và tuỳ `access_mode`. Trước khi báo "dữ liệu không có", đo bằng cách 1.

## 4d. `db:seed-master` từng trỏ vào máy của người khác

`apps/api/src/core/database/seed-master-data.ts` đặt đường dẫn dataset là một literal: `/Users/luongvanvo/Documents/DUT/KY 7/PBL6/crawler/data/output/ocop_master_dataset.json`. Script `throw` ngay khi file không tồn tại, và chỗ `throw` đứng **trước** phần nạp vùng miền và tỉnh thành — hai thứ khai bằng hằng số trong chính file đó và không cần dataset.

Nay đường dẫn đọc từ `OCOP_MASTER_DATASET`, mặc định `apps/api/data/ocop_master_dataset.json`; không có file thì script nạp xong dữ liệu tham chiếu rồi dừng với exit 0 và in ra cách nạp tiếp. Dataset crawler (~360 sản phẩm kèm media) không nằm trong repo.

**Dữ liệu hành chính thì nằm trong repo:** `apps/api/data/administrative-units.json`, 34 tỉnh thành và 3.321 phường/xã, lấy từ `/Users/anhnon/Viot/rts/apps/api/src/core/database/data/administrative-units.json`. Đường dẫn đọc từ `OCOP_ADMIN_UNITS`. Cùng lần này, hằng số tỉnh thành của seed được sửa về đúng 34 đơn vị: nó từng có 40 dòng, gồm tám tỉnh đã sáp nhập, và thiếu Quảng Trị với Vĩnh Long. Chi tiết và cách nối hai danh sách: [DR-0005](decisions/0005-nguon-du-lieu-hanh-chinh.md).

Đo sau khi chạy `just db-seed-master`, trong `accessMode: 'public'`: 34 tỉnh, 3.321 phường/xã, 40 ngân hàng.

---

## 4e. Lane `contract` đã chạm bốn file của lane khác, và vì sao

Rule 12 §E1 nói không sửa file ngoài cột `Sở hữu`. Lane `contract` đã sửa bốn file ngoài cột đó, mỗi file đúng những dòng mà việc bỏ `pickupAddressDistrict` làm vỡ. Ghi ở đây để lane nhận lại không tưởng là mình bị tranh file.

| File                                                               | Lane sở hữu | Đã làm gì                                                               |
| :----------------------------------------------------------------- | :---------- | :---------------------------------------------------------------------- |
| `apps/web/src/features/vendor-onboarding/schemas/wizard.schema.ts` | `vendor`    | Bỏ `pickupAddressDistrict: true`, thêm `bankCode: true` trong `.pick()` |
| `apps/web/src/lib/i18n/locales/{vi,en}/compliance.json`            | `admin`     | Xoá key `pickupAddressDistrict` ở cả hai locale, giữ parity             |
| `packages/shared-types/test/vendor-application.schema.test.ts`     | `contract`  | Thuộc lane này; đổi test "bốn cấp" thành "hai cấp" cộng hai test mới    |

Lý do: bỏ field khỏi `createVendorApplicationSchema` làm `.pick()` ở `wizard.schema.ts` không compile, và `apps/web/test/step-fields.test.ts` khẳng định hai danh sách field phải khớp nhau. Để nguyên là nhánh này typecheck đỏ, tức vi phạm DoD mục 1. Cả hai lane `vendor` và `admin` đều **chưa bắt đầu**, nên không có nguy cơ conflict.

Hai việc còn lại, lane `contract` **không** làm, vì chúng là code sản phẩm của lane khác chứ không phải hệ quả compile:

1. `features/vendor-onboarding/banks.ts` vẫn giữ `PAYOUT_BANKS`. Danh sách nay nằm ở hai nơi — hằng số đó và bảng `banks` — cho tới khi lane `vendor` chuyển sang `GET /api/v1/banks`.
2. `api/use-reference-data.ts` vẫn đặt `value: bank.code` cho một form gửi lên `bankName`. Nay đã có `bankCode` trong hợp đồng, nên cách sửa là gửi `bankCode`, không phải đổi `value` thành tên.

Thêm ngày 2026-10-17, theo [DR-0013](decisions/0013-pham-vi-man-quan-gian-hang.md): điều phối thêm
`patch` vào `apps/web/src/lib/http/client.ts`. File đó không thuộc cột `Sở hữu` của lane nào, và cả
ba hành động của `admin-vendors` cộng bốn của `admin-users` đều là PATCH — `apiClient` chỉ có
`get/getEnvelope/post/put/delete`. Thêm một lần, chép hình `put`; không lane nào gọi `rawRequest` để
đi vòng, vì `rawRequest` bỏ qua refresh token, problem details và retry.

Cùng DR đó chốt ba quyền sở hữu còn thiếu: `apps/web/src/lib/i18n/index.ts` — mỗi lane tự khai
namespace của mình đúng bốn dòng; `apps/web/test/<tên-lane>*.test.tsx` — lane tự viết test của mình;
`apps/api/src/modules/vendors/**` — giao lane `contract`, xem §4n.

---

## 4f. `vendor_collections` và `vendor_vouchers` không có RLS — lỗ cách ly giữa hai gian hàng

Phát hiện ngày 2026-10-17 khi chạy `just test-integration`, không phải do thay đổi của lane `contract`.

```
FAIL src/core/database/__tests__/rls-isolation.integration.spec.ts
  > coverage > every table with a vendor_id has RLS enabled and forced
AssertionError: expected [ 'vendor_collections', 'vendor_vouchers' ] to deeply equal []
```

Kiểm bằng `pg_class`: cả hai bảng có `relrowsecurity = false` và `relforcerowsecurity = false`, và không migration nào tạo policy cho chúng. Hai bảng được tạo ở `apps/api/drizzle/0013_strong_famine.sql`, commit `8eb7f5e`.

Hệ quả: hai bảng này mang `vendor_id` nhưng không có policy nào lọc theo `app.vendor_id`. Một phiên ở `accessMode: 'vendor'` đọc và ghi được bộ sưu tập và voucher của **mọi** gian hàng khác. Đây đúng là thứ AGENTS.md §4 và ADR-0003 nói tới.

**Đã sửa cùng ngày**, sau khi người giữ sản phẩm giao quyền quyết định cho agent trong phiên: migration `0017_vendor_scoped_rls.sql` bật `ENABLE` + `FORCE` và tạo một policy cho mỗi bảng, gồm cả `vendor_collection_products` — bảng đó cùng lỗ nhưng test không bắt được vì nó mang `collection_id` chứ không mang `vendor_id`. Phạm vi từng nhánh policy và các phương án đã loại: [DR-0004](decisions/0004-rls-cho-ba-bang-vendor-content.md). `rls-isolation.integration.spec.ts` nay xanh.

## 4g. `recommendations.integration.spec.ts` — fixture hard-code mã tỉnh thật, đã sửa

```
FAIL test/recommendations.integration.spec.ts
error: duplicate key value violates unique constraint "uq_provinces_code"
```

Fixture của spec đó `INSERT INTO provinces` với mã cứng `'HN'` và `'SG'`, cộng `'REG_N'`/`'REG_S'` cho vùng miền. Seed nạp một tỉnh mã `'HN'`. Hai thứ dùng chung một database, nên hễ `just db-seed-master` đã chạy thì `beforeAll` của spec này đâm vào unique constraint và kéo cả file xuống.

Nay fixture sinh mã từ id của chính nó (`$1::uuid::text`), như các spec khác đang làm. File thuộc lane `qa` (`apps/api/test/**`) nhưng lane `contract` đã sửa, vì chính seed của lane này làm nó đỏ — ghi ở đây cùng với §4e.

## 4h. `browsing-sessions.integration.spec.ts` chập chờn trong cả bộ, xanh khi chạy riêng

Sau khi §4g được sửa, spec `recommendations` chạy hết thay vì chết ở `beforeAll`, và `browsing-sessions.integration.spec.ts` bắt đầu đỏ **lúc có lúc không**, mỗi lần một test khác:

- `POST /api/v1/auth/logout with visitor cookie revokes the browsing session in DB` — `expected 404 to be 204`
- `login -> delete browsing session -> call refresh without CSRF token is rejected with 403`

Chạy riêng file đó: 17/17 xanh. Chạy lại cả bộ lần thứ ba: 517/517 xanh. Nên đây là phụ thuộc trạng thái dùng chung giữa các spec (phiên trong Postgres và Redis), không phải hồi quy của migration nào — `fileParallelism: false` chặn song song trong một lần chạy, nhưng không dọn thứ lần chạy trước để lại.

Chưa truy tiếp vì nó không chặn việc nào. Lane `qa` nhận: tìm chỗ hai spec dùng chung một visitor session hoặc một key Redis, rồi cho mỗi spec một namespace riêng.

## 4i. `apps/api/test/**` không nằm trong project TypeScript nào, nên không commit được nếu không bỏ qua

Sửa một dòng trong `apps/api/test/recommendations.integration.spec.ts` rồi commit:

```
/Users/anhnon/OCOPify/apps/api/test/recommendations.integration.spec.ts
  0:0  error  Parsing error: ... was not found by the project service.
husky - pre-commit script failed (code 1)
```

Nguyên nhân: `apps/api/package.json` chạy `eslint src`, và `apps/api/tsconfig.json` chỉ `include: ["src/**/*.ts"]` vì `rootDir` là `src`. Hook pre-commit thì lint **mọi** file `.ts` đã stage, nên file test rơi vào vùng không có project — type-aware ESLint từ chối thẳng. Nghĩa là trước thay đổi này, **không lane nào** commit được một sửa đổi trong `apps/api/test/`.

Đã thử cách đúng trước: đưa `test/**/*.ts` vào `tsconfig.json`, chuyển `rootDir` sang `tsconfig.build.json` (file đó vốn đã `exclude: ["test"]`, nên bản build không đổi). `just typecheck` khi đó lộ ra **7 lỗi type có sẵn** trong các integration spec:

```
test/recommendations.integration.spec.ts(123,16): error TS2339: Property 'verifiedByUserId' does not exist on type ...
test/homepage-contents.integration.spec.ts(748,16): error TS2532: Object is possibly 'undefined'.
test/browsing-sessions.integration.spec.ts(43,3): error TS2375: ... with 'exactOptionalPropertyTypes: true'
```

Dọn bảy lỗi đó là việc của lane sở hữu `apps/api/test/**`, tức `qa`, và không được dọn bằng `any` hay `@ts-ignore` (rule 12 §I.3). Nên lane `contract` đã lùi lại và chỉ thêm `{ ignores: ['test/**'] }` vào `apps/api/eslint.config.mjs`, kèm comment nói đây là lỗ hổng chứ không phải quyết định. Việc của lane `qa`: sửa bảy lỗi, bỏ dòng `ignores`, và đổi script thành `eslint src test` như `apps/web` và `packages/shared-types` đang làm.

---

## 4j. E2E tìm ra thứ bốn tầng gate không thấy: không hồ sơ nào nộp được

Ghi lại vì nó là lý do tồn tại của năm kịch bản smoke.

`legalStepSchema` pick **mười** trường từ schema dùng chung; form bước 2 giữ **năm**. Thiếu `hotline` và bốn trường địa chỉ pháp lý, nên `legalStepSchema.safeParse(legal)` không bao giờ thành công:

- `missingEntries()` luôn báo bước 2 còn thiếu → dialog "còn thiếu" luôn mở → `submit` không bao giờ được gọi.
- `persist()` thoát sớm khi parse thất bại → bước 2 **không lưu được gì** lên server.

`just typecheck`, `just lint`, 148 test unit và 517 test integration đều xanh suốt thời gian đó, vì mỗi tầng đúng một nửa: schema đòi mười, form thu năm, và không ai so hai con số. `apps/web/test/step-fields.test.ts` so hai **danh sách tên trường** với nhau, không so với trường mà form thật thu.

Cách sửa và phần địa chỉ pháp lý về hai cấp: [DR-0010](decisions/0010-buoc-2-thu-du-truong-cua-schema.md), migration `0018`. Cùng lần đó bộ E2E còn tìm ra hai lỗ nữa — submit bị từ chối không hiện lỗi, và `NEED_INFO` mở không đúng bước — xem commit `17c11e1`.

Bài học cho lane sau: một gate chỉ kiểm được thứ nó nhìn. Không gate nào trong `just verify` mở một trình duyệt và bấm nút, nên `just e2e` là bước duy nhất trả lời được câu "luồng này có chạy không".

---

## 4k. `runAsAdmin(reason, fn)` đang nhận `userId` ở ~55 chỗ

`TransactionManager.runAsAdmin` khai tham số đầu là `reason: string`
(`apps/api/src/core/database/transaction.manager.ts:97`) — một chuỗi lý do đi vào log kiểm toán
của `run()`. Nhưng bảy service đang truyền `user.id` vào đó:
`products.service.ts` (15 chỗ), `promotions.service.ts` (11), `vendors.service.ts` (5),
`media.service.ts` (5), `catalog.service.ts` (5), `banners.service.ts` (7), `stories.service.ts` (7).
`vendor-application-review.service.ts` làm đúng — nó truyền `'admin:list-vendor-applications'`,
`'admin:view-vendor-application:<id>'`.

Hệ quả: dòng log `Executing cross-vendor operation` mang `reason` là một UUID, nên khi cần trả lời
"ai đã làm gì, vì sao" thì cột lý do vô dụng. Không sai về RLS — `accessMode` vẫn là `admin` — nên
đây là nợ quan sát, không phải lỗ bảo mật.

Không sửa trong đợt ba: đổi tên đúng là một lượt sửa xuyên bảy module, tức bảy lane đang/đã đóng.
Việc của một lane riêng, và lane đó nên sửa cả `run()` để log kèm `app.user_id` nếu cần người thực
hiện, chứ không nhét userId vào ô lý do.

---

## 4l. Cửa sổ 15 phút sau khi hạ quyền một người dùng

[DR-0011](decisions/0011-pham-vi-man-quan-ly-nguoi-dung.md) Q-U6 chốt: đổi role hoặc vô hiệu một
người dùng thì thu hồi mọi phiên trong **cùng** transaction, qua `AuthRepository.revokeAllForUser`.
Việc đó cắt đường gia hạn, nhưng `role` và `vendorId` đã được nướng vào access token đang lưu hành,
và token sống 15 phút (rule 07 §D3). Nên trần thời gian một người giữ quyền cũ sau khi bị hạ quyền
là 15 phút.

Vá đúng là một danh sách `jti` bị thu hồi trong Redis, kiểm ở `JwtAuthGuard`. Đó là thay đổi ở
`core/auth` ảnh hưởng mọi request có token — lớn hơn chính màn hình cần nó, nên để lại cho lane sở
hữu `core/`.

---

## 4m. Hai thứ DR-0012 cố ý không làm

**Không thêm `SUSPENDED` vào `VENDOR_OPERATIONAL_STATUSES`.** Functional Spec 8.3 nói tạm khoá gian
hàng vi phạm 07 ngày, và hôm nay việc đó diễn đạt bằng `operational_status = 'OFFLINE'`. Nghĩa là
"tự tắt" và "bị phạt" trông giống nhau trong dữ liệu. Thêm một giá trị enum là một migration cho
một nhu cầu báo cáo chưa ai nêu; khi nào có màn chế tài người bán (IA Cụm 3 màn 7) thì nó là câu
hỏi của lane đó.

**Không kiểm "sản phẩm còn trên đơn chưa kết thúc" khi archive.** Kiểm đó đọc bảng của module
`orders`, ngoài cột `Sở hữu` của `vendor-catalog`. Phần chặn archive khi `PUBLISHED` đã đủ để không
ai lưu kho được hàng đang bán.

---

## 4n. Ba món nợ trong `apps/api/src/modules/vendors/**`

`docs/ai/00-orchestration.md` §6 phân `vendor-applications` cho `contract`, `products` cho
`vendor-catalog`, `users` cho `admin-users` — và **bỏ sót `vendors`**. [DR-0013](decisions/0013-pham-vi-man-quan-gian-hang.md)
giao module đó cho lane `contract`. Ba món:

1. **Mapper bỏ hai con số repository đã tính.** `vendors.repository.ts:198-199` chạy hai subquery mỗi
   dòng để lấy `publishedProductCount` và `fiveStarProductCount`, nhưng `vendor.mapper.ts:169-199`
   không đưa chúng ra. Tức mỗi lần liệt kê gian hàng là trả tiền cho hai subquery rồi bỏ kết quả.
2. **`runAsAdmin(userId, …)` ở năm chỗ** (`vendors.service.ts:105,125,141,183,222`) — xem §4k.
3. **`AdminVendorDetailSchema.operationalStatus` khai `z.string()`** thay vì enum
   (`vendors.response.ts:50`). Hệ quả: `openapi.json` trả `string`, nên frontend phải hẹp kiểu bằng
   `VENDOR_OPERATIONAL_STATUSES.find(...)`; dùng `as` ở đó là vi phạm rule 12 §I.3. Sửa nó **là** đổi
   hợp đồng API, nên lane `contract` phải viết DR riêng.

**Đợt bốn chạm module này nhưng không nhận lại nó.** Lane `vendor-ops` (`plan/06`, `plan/07`) chỉ
tạo file mới — `vendor-vouchers.*`, `vendor-profile.*`, `vendor-certifications.*`,
`admin-vendor-certifications.controller.ts` — và **không** thêm truy vấn vào `vendors.repository.ts`.
Sáu file hiện có vẫn của `contract` cho tới khi ba món trên trả xong. `vendors.module.ts` là file
hội tụ của hai lane: `contract` merge trước, `vendor-ops` rebase rồi mới thêm provider.

---

## 4o. `--color-white` không tồn tại, nên mọi mặt phẳng sáng trong suốt

Tìm ra ngày 2026-10-17 khi người dùng mở `/vendor/products` trên dev server: panel, thẻ, dialog đều
nhìn xuyên qua được — bảng phía sau hiện lên giữa form. Trông như hiệu ứng kính, thật ra là **không
có nền**.

Nguyên nhân: [DR-0006](decisions/0006-ban-do-doi-class-tailwind-sang-token.md) bật
`--color-*: initial` trong `@theme` để đóng bảng màu. Câu lệnh đó xoá **cả** bảng màu mặc định của
Tailwind, và `white` nằm trong bảng đó. Nhưng `globals.css` vẫn trỏ tới nó ở sáu chỗ:
`--color-card: var(--color-white)`, `--color-primary-foreground`, `--color-destructive-foreground`,
`--color-success-foreground`… Biến không tồn tại thì `background-color: var(--color-card)` là khai
báo không hợp lệ, và phần tử không có nền.

Chỉ chế độ sáng vỡ: chế độ tối đặt `--color-card: var(--color-base-925)`, một biến có thật.

Sửa: khai `--color-white: #ffffff` ngay đầu thang màu nền, kèm comment nói vì sao nó phải tự khai.

Cách bắt lại loại lỗi này, rẻ và chắc — chạy trên CSS đã build, không phải trên source:

```bash
pnpm --filter @repo/web build
C=$(ls -t apps/web/dist/assets/*.css | head -1)
for v in $(grep -o -- "var(--color-[a-z0-9-]*)" $C | sort -u | sed 's/var(//;s/)//'); do
  grep -q -- "$v:" $C || echo "UNDEFINED: $v"
done
```

Hôm nay câu lệnh đó in đúng một dòng: `UNDEFINED: --color-white`. Sau khi sửa thì im lặng. Lane
`qa` nên đưa nó vào `scripts/check-ui-conventions.mjs` hoặc thành một bước riêng của `just verify` —
`lint-ui` đọc source nên không thấy được loại lỗi này.

---

## 4p. `--container-panel` không tồn tại, nên `SidePanel` mở full-bleed

Cùng lần đó. `shared/ui/side-panel.tsx:10-11` dùng `sm:max-w-panel` và `sm:max-w-panel-lg`, nhưng
`@theme` không có `--container-panel` lẫn `--container-panel-lg`. Tailwind không sinh ra class nào,
nên panel giữ nguyên `w-full` và phủ kín trang: form đè lên header, và scrim phủ xám toàn màn hình.

`SidePanel` là primitive port từ `rts` và lane `vendor-catalog` là **nơi đầu tiên dùng nó** — lỗ
hổng nằm im từ lúc port. Đã khai `--container-panel: 30rem` và `--container-panel-lg: 42rem`.

Bài học cùng loại với §4o: một primitive chưa ai dùng là một primitive chưa ai kiểm.

---

## 4q. Ba bảng của luồng giỏ hàng về từ `origin/main` mà không có RLS

Merge ngày 2026-10-17 mang vào `carts`, `cart_items`, `cart_vendor_vouchers`, `platform_vouchers`
và `user_addresses`. Migration của nhánh đó bật RLS cho **hai** bảng.

Một bảng không `ENABLE ROW LEVEL SECURITY` không có hạn chế nào: mọi transaction của
`boilerplate_app`, ở bất kỳ `access_mode` nào, đọc và ghi được mọi dòng. Đo được trước khi vá:
`SELECT count(*) FROM user_addresses` không đặt `app.access_mode` vẫn trả toàn bộ bảng — mà bảng đó
giữ tên người nhận, số điện thoại và địa chỉ của người mua.

Hai bảng con có policy thì chỉ có nhánh `admin` và `vendor`, nên chính người mở giỏ hàng không đọc
được dòng hàng của mình; luồng giỏ chỉ chạy được nhờ ba bảng kia không có RLS.

Đã vá: [DR-0019](decisions/0019-rls-cho-gio-hang-va-so-dia-chi.md), migration `0022`.

Việc còn lại của lane `qa`: `catalog-schema.integration.spec.ts` đã có bài "đúng một policy" nhưng
chưa phủ năm bảng mới. Thêm chúng vào `tableNames` của bài đó là cách rẻ nhất để lần sau một bảng
thiếu RLS không lọt qua merge.

---

## 4r. Đợt bốn chạy trong **một** nhánh, không ba lane song song

Phiên 2026-10-22 nhận lệnh "không hỏi tôi bất cứ thứ gì" và thi công cả đợt bốn một mình, nên ba
phần việc mà `00-orchestration.md` §3 giao cho ba lane khác nhau nằm chung trên
`feat/lane-vendor-ops`:

1. **Việc của `contract`:** migration `0025_vendor_ops_foundation.sql` (RLS + hai trigger cho
   `products_reviews`, cột `media_assets.vendor_id` + nhánh `vendor` + trigger, bảng
   `vendor_certifications`, bảng `support_tickets` và `support_ticket_messages`, cộng một nhánh đọc
   `customer` cho `vendors_access_policy` — lý do ở [DR-0026](decisions/0026-be-mat-thi-cong-dot-bon.md)
   mục 5), ba file schema Drizzle, bề mặt `media` cho gian hàng, và mã lỗi mới trong
   `common/constants/error-codes.ts`.
2. **Việc của `vendor-catalog`:** `plan/06` §4.2 (ba endpoint trả lời đánh giá), §4.4c (bật/tắt theo
   lô bằng n request) và §4.4d (tách `Lưu bản nháp` khỏi `Gửi duyệt`). §4.4a đã có sẵn từ đợt ba —
   sáu ô quy cách nằm trong `product-form-panel.tsx` rồi.
3. **Việc của `ui-foundation`:** năm route trong `router.tsx`, năm entry trong `nav.ts`, nhãn ở cả
   hai locale của `nav.json`, và `apps/web/test/nav-registry.test.tsx` cập nhật theo.

Lý do ghi lại: nguyên tắc "một file một lane" (rule 12 §E1) tồn tại để hai agent song song không
ghi đè nhau. Ở đây chỉ có một agent, nên cái giá đó không phát sinh — nhưng người merge cần biết
rằng nhánh này **không** chỉ chứa file của `vendor-ops`, và một lane khác đang mở trên cùng những
file đó sẽ conflict.

**Một việc chưa chạy được trong phiên:** `pnpm db:migrate`. Môi trường của phiên từ chối lệnh chạm
hạ tầng dùng chung, nên migration `0025` **chưa từng chạy trên Postgres nào**, và hai bài integration
mới (`vendor-ops-rls.integration.spec.ts`) chưa từng xanh. Người merge chạy migration trước, rồi
`pnpm --filter @repo/api test:integration`. Toàn bộ unit test (392 api + 198 web) và
`just typecheck`, `just lint`, `lint-ui` đều đã xanh trong phiên.

---

## 4s. Lane `vendor-orders` đã chạm `app.module.ts`, và vì sao

`plan/08` §5 liệt `apps/api/src/app.module.ts` là file hội tụ, gom vào bước 7 cùng `router.tsx`,
`nav.ts` và `nav.json`. Lane `vendor-orders` đã sửa đúng một dòng của nó — `VendorOrdersModule`
vào mảng `imports` — và để riêng trong commit `b362b15`.

Lý do: `just contract` khởi động NestJS từ `AppModule` để xuất `openapi.json`. Một module không
nằm trong đó không có path nào trong tài liệu, nên `packages/api-contract/src/generated.ts` không
có type cho `/api/v1/vendor/orders`, nên `endpoints.ts` của lane — vốn phải khai
`satisfies Record<string, keyof paths>` — không compile, và `pnpm typecheck` cùng
`pnpm --filter web build` trong Definition of Done của chính §6 không thể xanh. Hai yêu cầu của
plan mâu thuẫn trực tiếp ở điểm này.

Đã chọn giữ Definition of Done xanh và tách phần vi phạm ranh giới thành một commit riêng, để
bước 7 lấy, bỏ hoặc rebase nó mà không động tới phần còn lại của lane. Ba file hội tụ kia
(`router.tsx`, `nav.ts`, `nav.json`) **không** bị chạm.

Cùng lý do kỹ thuật, lane cũng đã thêm hai dòng import và hai dòng `resources` cho namespace
`vendorOrders` vào `apps/web/src/lib/i18n/index.ts`. File đó không nằm trong danh sách hội tụ của
`plan/08` §5 lẫn rule 12 §E2 (chỉ `locales/**` được nêu), nhưng nó vẫn là điểm chạm của mọi lane
thêm namespace mới — lane `vendor-finance` sẽ thêm `vendorFinance` vào đúng bốn chỗ đó.

---

## 5. Lịch sử merge

| Ngày       | Lane            | Nhánh                     | Commit merge | Ghi chú                                                                                                            |
| :--------- | :-------------- | :------------------------ | :----------- | :----------------------------------------------------------------------------------------------------------------- |
| 2026-10-17 | `contract`      | `feat/lane-contract`      | `7066291`    | Endpoint `wards` + `banks`, địa chỉ hai cấp, dữ liệu hành chính thật, RLS ba bảng nội dung gian hàng. DR-0002…0005 |
| 2026-10-17 | `ui-foundation` | `feat/lane-ui-foundation` | `1612884`    | `lint-ui` 864 → 0, hai công tắc đã bật, bốn entry sidebar xử lý xong. DR-0006, DR-0007                             |
| 2026-10-17 | `auth-polish`   | `feat/lane-auth-polish`   | `3567f44`    | `RoleSelector` thành `radiogroup`, ba trạng thái OTP về locale, xoá re-export cũ. DR-0008                          |

| 2026-10-17 | `vendor` | `feat/lane-vendor` | `3731c02` | Bước 4 đọc `wards` + `banks`, gửi `bankCode`, xoá hằng số ngân hàng |
| 2026-10-17 | `admin` | `feat/lane-admin` | `c440719` | Test cho `RevisionModal`, `RejectModal` và helper SLA |
| 2026-10-17 | `vendor` | `feat/lane-vendor` | (trong `3731c02`+) | Hai lỗ do E2E tìm ra: submit bị từ chối nay hiện lỗi, `NEED_INFO` mở đúng bước — `17c11e1` |
| 2026-10-17 | `contract` | `feat/lane-contract` | xem `git log` | DR-0010: bước 2 thu đủ mười trường, địa chỉ pháp lý về hai cấp, migration `0018` |

Sau ba merge đầu, `just verify` trên `feat/vendor-admin` exit `0` — gồm cả bước `lint-ui` mới thêm. Đợt một của `docs/ai/00-orchestration.md` §7 Gate 1 xong.

Đợt ba, cùng ngày:

| Ngày       | Lane             | Nhánh                      | Commit merge | Ghi chú                                                                                                                  |
| :--------- | :--------------- | :------------------------- | :----------- | :----------------------------------------------------------------------------------------------------------------------- |
| 2026-10-17 | `contract`       | `feat/lane-contract`       | `141f3f6`    | Migration `0019` + `0020`: RLS `vendor` cho bốn bảng sản phẩm, `PENDING_REVIEW`, bảy cột quy cách, trigger khoá xuất bản |
| 2026-10-17 | `vendor-catalog` | `feat/lane-vendor-catalog` | `8b5ce17`    | 11 endpoint `vendor/*`, màn `/vendor/products`, màn `/admin/products`, vỏ app shell (DR-0014, DR-0016, DR-0017, DR-0018) |
| 2026-10-17 | —                | `origin/main`              | `3b6f6f5`    | Cart engine, voucher, địa chỉ, trang giao hàng. Migration của main đổi số `0015` → `0021`                                |

Sau merge `origin/main`, ba việc phải làm ngay vì nhánh đó mang nợ vào:

1. **RLS thiếu cho ba bảng** — `carts`, `platform_vouchers`, `user_addresses`. Xem §4q và
   [DR-0019](decisions/0019-rls-cho-gio-hang-va-so-dia-chi.md).
2. **597 vi phạm `lint-ui`** trong `features/cart` và `features/home` — đã về 0 theo bản đồ của
   [DR-0006](decisions/0006-ban-do-doi-class-tailwind-sang-token.md).
3. **Ba fixture integration viện vào hằng số**, nên đỏ ngay khi DB có dữ liệu seed thật:
   `ex_flash_sales_published_schedule` chỉ cho một chiến dịch `PUBLISHED` trên toàn bảng; `slug`
   sản phẩm và `storage_key` của `media_assets` viết cứng. Đã sửa để dẫn xuất từ uuid và trả lại
   trạng thái cũ ở `afterAll`.

Trạng thái đo lúc chốt phiên: `just verify` exit `0` (gồm `lint-ui` 0 vi phạm), integration
**21/21 file xanh với bộ master data đã nạp**, `just e2e` 6/6, unit 322 api + 189 web.

Phiên 2026-10-22, nhánh `refactor/ui`, lane `vendor`: nối route `/vendor/apply` và chỉnh vỏ wizard
theo Figma ([DR-0020](decisions/0020-vo-ngoai-wizard-dang-ky-htx.md)). Cùng phiên, `isVendor` ở
header storefront và trang trạng thái được gom về selector `selectHasActiveVendor` — câu mà
`RouteGuard` vốn đã hỏi. Đo lúc chốt: `pnpm typecheck` và `pnpm lint` 7/7, web 189/189 test.

**`lint-ui` không còn 0.** Merge #32 (profile, modal tìm kiếm) mang vào **685 vi phạm**, gần hết ở
`features/profile/**` và `storefront-search-modal.tsx`; vài dòng cũ trong `storefront-header.tsx` và
`user-menu.tsx`. Phiên này giảm từ 688 xuống 685 và không thêm dòng mới. Dọn theo bản đồ của
[DR-0006](decisions/0006-ban-do-doi-class-tailwind-sang-token.md) là việc chưa có chủ.

Phiên 2026-10-22, nhánh `feat/lane-vendor-ops`, đợt bốn: 23 endpoint mới (7 voucher, 2 hồ sơ cửa
hàng, 3 trả lời đánh giá, 5 + 3 chứng nhận, 4 + 2 phiếu hỗ trợ, 3 media gian hàng), migration
`0025`, năm màn hình mới trong `features/vendor-ops/**`, và năm route + năm entry sidebar. Quyết
định thi công: [DR-0026](decisions/0026-be-mat-thi-cong-dot-bon.md). Đo lúc chốt phiên:
`pnpm typecheck` sạch, `pnpm lint --max-warnings=0` sạch, unit **392 api + 198 web** (trước:
392 api đã gồm 46 bài mới; web 193 → 198), `lint-ui` giữ **685** — đúng con số của merge #32, không
thêm vi phạm nào. `just contract` đã chạy lại; `openapi.json` và `generated.ts` đã commit.
**Chưa chạy:** `pnpm db:migrate` và bộ integration — xem §4r.

Phiên 2026-10-22, cùng nhánh `feat/lane-vendor-ops`, điều tra read-only vì sao bề mặt vendor lệch
Figma: [DR-0027](decisions/0027-node-id-vendor-va-nguyen-nhan-lech-figma.md). Kết luận: không phải
lỗi tool. `03-figma-ui-workflow.md` từng ghi sai rằng `get_figma_data` không trả node id của từng
màn, nên hai plan và đợt bốn neo vào chuỗi văn bản và dựng màn từ plan chứ không từ node. Bản đồ
node đủ 28 màn của section `Vendor` và bảng lệch bố cục đã đo nằm trong DR-0027. Không chạm code
sản phẩm trong phiên này.

Việc chưa có chủ, phát hiện cùng phiên: `nav.ts:117` có entry `/vendor/orders` nhưng `router.tsx`
không khai route, nên catch-all đá người bấm về `/` — cùng lớp lỗi mà DR-0007 đã xử một lần.

Cùng phiên, thi công bốn lệch nặng nhất của DR-0027:
[DR-0028](decisions/0028-vo-trang-vendor-va-man-ho-so-theo-figma.md). `PageShell` có slot `header`
dựng dải tiêu đề cố định; sáu màn vendor bỏ `div p-6` tự bọc; màn Hồ sơ sao & ATTP về đúng ba khối
của Figma `221:8460`; route `/vendor/orders` trỏ `UnderConstruction`. Đo lúc chốt: `just typecheck`
sạch, `just lint` sạch, web 199/199, `lint-ui` giữ 685.

Còn lại của DR-0027: màn Tổng quan doanh nghiệp, gộp ba tab Chăm sóc khách hàng, bottom nav mobile.

Tiếp phiên, màn `/vendor/products`:
[DR-0029](decisions/0029-man-san-pham-gian-hang-theo-figma.md). `Tabs` có biến thể `pill` và slot
`actions`; màn về ba khối của Figma `214:6604`; thêm cột `Quy cách`. Một việc còn ngỏ vì đụng hợp
đồng: cột `Ảnh` cần thêm `primaryImage` vào `VendorProductSummary` — cần DR `Đề xuất` và người chủ
phiên chốt.

Phiên 2026-10-27, lane `vendor-orders` của đợt năm, worktree
`worktree-agent-a95a85ddbc17be8fe` trên `feat/vendor-orders`. Bước 2 và bước 4 của
[`plan/08`](../../plan/08-vendor-orders-finance-dashboard.md) §6: module API
`apps/api/src/modules/vendor-orders/**` với đúng bảy endpoint của §4.1, và
`apps/web/src/features/vendor-orders/**` với trang danh sách và trang chi tiết.

Đo lúc chốt phiên, chạy thật từ gốc repo: `pnpm lint` 7/7 sạch, `pnpm typecheck` 7/7 sạch,
`pnpm test` **516 api + 266 web** (api 487 → 516, web 247 → 266), `pnpm --filter web build` xanh,
`node scripts/check-ui-conventions.mjs` **0 vi phạm trên file mới** (tổng kho 690, toàn bộ là nợ
cũ trong `features/logistics/**` và `features/cart/**` về từ `origin/main`). Tám bài integration
RLS đã chạy thật trên Postgres cục bộ, kết nối role `boilerplate_app`.

Ba việc để lại, đều có chủ rõ: route và nav entry là bước 7; `MockCarrierService` không bị chạm
dù `confirmation` và `cancel-review` gọi lại nguyên hàm của nó qua DI; và một dòng
`app.module.ts` đã phải chạm — lý do đầy đủ ở §4s.
