---
id: DR-0043
title: Nhân sự sàn giữ role `PLATFORM_ADMIN` và một cột `users.platform_desk` chọn bàn; `NULL` là quản trị tổng giữ `manage all`
status: Đã chốt
date: 2026-11-06
lane: contract
author: Solution Architect / Opus 5.5
scope: apps/api/drizzle/**, apps/api/src/core/database/schema/users.ts, packages/shared-types/src/auth/ability.ts, apps/api/src/core/auth/**, apps/api/src/core/guards/jwt-auth.guard.ts, apps/web/src/app/navigation/**, apps/web/src/features/auth/hooks/use-login-form.ts, plan/10-platform-staff-roles.md
---

## Bối cảnh

Figma có ba section dành cho ba vai trò nhân sự sàn. Mỗi section có sidebar riêng, và khối user ghi một nhãn vai trò:

| Section     | Sidebar    | Nhãn vai trò     |
| :---------- | :--------- | :--------------- |
| `222:11156` | `181:1395` | "Ban Kiểm duyệt" |
| `282:9561`  | `181:1396` | "Kế toán Sàn"    |
| `314:19043` | `181:1397` | "Cán bộ Phân xử" |

Code chỉ có một vai trò sàn. Ba chỗ cho thấy điều đó:

- `users.role` có CHECK `IN ('PLATFORM_ADMIN','VENDOR_ADMIN','VENDOR_STAFF','CUSTOMER')` (`apps/api/src/core/database/schema/users.ts:35`).
- `defineAbilityFor` cho `PLATFORM_ADMIN` quyền `manage all` rồi trả về ngay (`packages/shared-types/src/auth/ability.ts:56`).
- 19 controller admin và 8 entry nav hỏi đúng câu `manage all`.

Vì vậy phải chọn cách tách quyền theo bàn. Người dùng chốt phương án C ngày 2026-11-06. Các câu Q44, Q46–Q56 chốt theo đề xuất ở `plan/10-platform-staff-roles.md` §6.

## Quyết định

**1. Dữ liệu**

- `users.role` vẫn là `PLATFORM_ADMIN` cho mọi nhân sự sàn.
- Thêm cột `users.platform_desk text NULL` với hai CHECK:
  - `platform_desk IN ('COMPLIANCE','FINANCE','DISPUTE')`
  - `platform_desk IS NULL OR role = 'PLATFORM_ADMIN'`
- `NULL` nghĩa là quản trị tổng.

**2. Phiên đăng nhập**

- `UserContext` và `SessionContext` thêm `platformDesk`. Access token **không** mang desk.
- `AuthorizationContextService.resolveUserContext` đọc `users.platform_desk` mỗi request, và chỉ đọc khi role là `PLATFORM_ADMIN` (một truy vấn qua `runAsAdmin`). Nhờ vậy đổi desk có hiệu lực ngay từ request kế tiếp, không cần thu hồi token (Q55). SPA nhận desk mới ở lần gọi `/auth/me` kế tiếp.

**3. Quyền (`defineAbilityFor`)**

- Không có `platformDesk`: `manage all`, giống hiện nay.
- Có `platformDesk`: một subject bàn mới (`ComplianceDesk`, `FinanceDesk` hoặc `DisputeDesk`) cộng một số quyền `read` nêu ở plan §1 mục 3.
- Nhân sự một bàn không giữ `manage all` và không có quyền customer mặc định.

**4. RLS**

- `accessContextFor` không đổi chế độ: mọi `PLATFORM_ADMIN` vẫn ở chế độ `admin`.
- Chỉ thêm desk vào `reason` để audit phân biệt được người của bàn nào.

**5. Controller và nav**

- Controller của một bàn chuyển từ `manage all` sang subject bàn đó. Quản trị tổng vẫn qua được nhờ `manage all`.
- Nav có thêm ba nhóm: `compliance`, `finance`, `dispute`.
- Tiền tố route là `/compliance`, `/finance`, `/disputes` (Q46).

## Vì sao

1. **Câu "có phải nhân sự sàn không" chỉ hỏi được bằng subject mà vendor không giữ.**
   - OWNER giữ `manage Payout {vendorId}` (`ability.ts:89`). Mọi thành viên ACTIVE giữ `manage Order {vendorId}` (`ability.ts:80`).
   - CASL kiểm mức type bỏ qua điều kiện (rule 07 §B2, DR-0018). Một nav entry hỏi `manage Payout` vì thế sẽ hiện cho mọi OWNER.
   - Ba subject bàn không ai ngoài nhân sự sàn giữ, nên hỏi ở mức type vẫn đúng.

2. **Giữ `role = 'PLATFORM_ADMIN'` để các chỗ đang chọn chế độ RLS không phải đổi.** Có năm chỗ so sánh `role === 'PLATFORM_ADMIN'` ngoài test:
   - `apps/api/src/core/guards/jwt-auth.guard.ts:30`: chọn RLS `admin`.
   - `apps/api/src/core/auth/authorization-context.service.ts:26`: bỏ qua membership.
   - `packages/shared-types/src/auth/ability.ts:56`: cấp quyền. Thêm nhánh desk ở đây.
   - `apps/web/src/features/auth/hooks/use-login-form.ts:67`: chuyển hướng sau đăng nhập. Thêm nhánh theo desk.
   - `apps/web/src/app/navigation/workspace-badge.tsx:29`: nhãn. Thêm nhãn theo desk.

   Với phương án C, hai chỗ đầu đứng yên. Ba chỗ sau chỉ thêm nhánh.

3. **Service đang dựa vào `manage all` tự động chặn nhân sự một bàn.** Đây là hành vi đúng. Ví dụ là các ghi chú "PLATFORM_ADMIN passes through manage all" ở `vendor-orders.controller.ts:38`, `vendor-products.controller.ts:59` và `vendor-media.controller.ts:124`.

4. **Một người một bàn khớp Figma.** Khối user chỉ có một nhãn. Muốn một người làm mọi bàn thì để `NULL`.

## Phương án đã loại và vì sao

| Phương án                                                                          | Vì sao loại                                                                                                                                                                                                                    |
| :--------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A. Một `PLATFORM_ADMIN` thấy mọi màn, không tách bàn                               | Không tách nhiệm vụ: cùng một người vừa duyệt chi trả (`287:10966`), vừa phân xử hoàn tiền (`395:16902`), vừa duyệt gian hàng. Sidebar gộp 15 mục. Ba sidebar và ba nhãn vai trò của Figma không còn chỗ dùng                  |
| Mang desk trong access token                                                       | Đổi desk chỉ có hiệu lực khi token hết hạn, hoặc phải thu hồi mọi token của người đó. Đọc từ DB mỗi request chỉ tốn một truy vấn cho riêng `PLATFORM_ADMIN`                                                                    |
| B. Bốn giá trị trong `users.role` (`PLATFORM_COMPLIANCE`...)                       | Phải sửa CHECK, `USER_ROLES`, `accessContextFor` và `resolveUserContext`. Mọi test đang dựng `role: 'PLATFORM_ADMIN'` phải xét lại. Nhánh RLS `admin` phải liệt kê thêm ba role. Kết quả quyền không khác C mà chi phí lớn hơn |
| Bảng `platform_staff_roles` (một người nhiều bàn)                                  | Figma không có ca một người nhiều bàn. Bảng này thêm một join vào mỗi lần resolve phiên. Cần thì đổi ở đợt sau mà không phá dữ liệu: cột chuyển thành dòng đầu của bảng                                                        |
| Dùng lại subject miền (`Payout`, `Order`, `VendorApplication`) làm câu hỏi của bàn | Bẫy CASL mức type ở mục "Vì sao" 1: OWNER và thành viên ACTIVE trả lời "có"                                                                                                                                                    |
| Chế độ RLS riêng cho từng bàn                                                      | Q44 chốt: chưa làm ở đợt này. CASL đã chặn endpoint và chặn ghi. Thêm khi có yêu cầu kiểm toán                                                                                                                                 |

## Phạm vi ảnh hưởng

- File chạm ở bước 0c–0e của `plan/10`:
  - Migration mới và `schema/users.ts`.
  - `packages/shared-types/src/auth/ability.ts`.
  - `apps/api/src/core/auth/authorization-context.service.ts`, `apps/api/src/modules/auth/{auth.service,auth.openapi}.ts`, `packages/shared-types/src/auth/session-context.ts`, `packages/api-contract/**` (sinh lại).
  - `apps/api/src/core/guards/jwt-auth.guard.ts` (chỉ phần `reason`).
  - Seed.
  - `apps/web/src/app/navigation/{nav.ts,workspace-badge.tsx}`, `use-login-form.ts`, `router.tsx`.
- Blast radius (từ `codegraph explore`):
  - `defineAbilityFor`: 11 caller, gồm `policies.guard.ts`, `vendor-products.service.ts`, `vendor-finance.service.ts`, `ability-provider.tsx`. Test ở `packages/shared-types/test/ability.test.ts`.
  - `resolveUserContext`: 2 caller (`jwt-auth.guard.ts`, `auth.service.ts`).
  - `accessContextFor`: 2 caller.
  - `AccessTokenPayload`: 8 tham chiếu trong `jwt-auth.guard.ts` và `access-token.service.ts`.
  - Test qua caller: `vendor-finance.policies.spec.ts`, `vendor-orders.controller.guard.spec.ts` và 3 file khác.
- Controller đổi policy (bước 0d):
  - `admin-vendor-applications.controller.ts`, `admin-certification-expiries.controller.ts`, `admin-vendor-certifications.controller.ts`: sang `ComplianceDesk`.
  - Các handler `product-certifications` trong `admin-products.controller.ts`: sang `ComplianceDesk` ở mức handler. Phần còn lại của controller này giữ `manage all`.
  - `logistics.controller.ts`: `reconciliations*` và `escrow/run-payout-cycle` sang `FinanceDesk`; `refunds/:id/resolve` sang `DisputeDesk`. Các handler còn lại giữ `manage all`.
- Có đổi hợp đồng API / schema không: **có**. Thêm một cột `users`, thêm trường `platformDesk` trong `UserContext` và `SessionContext` (response `/auth/*`), thêm ba subject CASL. Quyết định này do người dùng chốt ngày 2026-11-06 trong phiên làm việc (phương án C, "theo đề xuất"), theo rule 12 §D2.

## Lệch Figma (nếu có)

| Figma                                                                                     | Dùng thay                                                                              | Vì sao                                                                              |
| :---------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------- |
| `504:50363`, `504:50694` tô "Tổng quan" là mục đang chọn                                  | SLA → "Xét duyệt gian hàng"; gia hạn → "Quản lý chứng nhận"                            | Nội dung hai màn thuộc hai mục đó                                                   |
| `504:51006`, `504:51341`, `504:51690` tô "Tổng quan" là mục đang chọn                     | Chênh lệch vận chuyển và Payout → "Đối soát & Chi trả"; kiểm tra thuế → "Kê khai thuế" | Như trên                                                                            |
| Phí dịch vụ ghi 5% (`287:10966`) và 6% (`504:51690`)                                      | Tỷ lệ thật lấy từ `sub_orders.commission_*`                                            | DB mặc định `commission_rate_bps = 800`. Hai frame Figma ghi hai số khác nhau (Q56) |
| Màu nền mục đang chọn `#E6F0E8` (`312:*`, `287:11690`) khác `#EAF7F0` ở các frame còn lại | Một token nền mục đang chọn của sidebar hiện có                                        | Hai giá trị gần nhau cho cùng một trạng thái; designer chốt token ở DR-0044         |

## Docs đã cập nhật kèm

- [x] `plan/10-platform-staff-roles.md` (§1, §6, commit `56715c5`)
- [ ] `docs/ai/LANES.md`: thêm lane `compliance`, `finance`, `dispute` khi bắt đầu Pha 1
- [ ] `docs/rules/07-security.md`: thêm mục subject bàn, khi code bước 0c xong
