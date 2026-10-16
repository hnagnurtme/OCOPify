---
id: DR-0011
title: '`/admin/users` ship nửa đọc cộng ba hành động đảo được; không tạo người dùng, không xoá cứng'
status: Đã chốt
date: 2026-10-17
lane: admin-users
author: Solution Architecture / Opus 5
scope: apps/api/src/modules/users/**, apps/web/src/features/admin-users/**, plan/04-admin-users.md §14
---

## Bối cảnh

Pha A của lane `admin-users` ([`plan/04-admin-users.md`](../../../plan/04-admin-users.md)) kết thúc với bảy câu hỏi
thuộc rule 12 §D2 và một phát hiện nền: `/admin/users` **không có mandate nghiệp vụ**.
`docs/business-docs/handover_docs/06_Information_Architecture_Screens.md` CỤM 3 liệt kê bảy màn
quản trị sàn và không màn nào là quản lý người dùng; `03_Product_Backlog.md` không có user story
nào thuộc loại đó. Nguồn duy nhất đòi route này là `apps/web/src/app/navigation/nav.ts:125` — tức
là code, mà rule 12 §A2 nói code lệch docs là bug hoặc là một quyết định chưa ai ghi.

Người chủ phiên đã giao toàn quyền quyết định và yêu cầu không hỏi lại ("bạn tự quyết định code,
merge"). DR này vì vậy ở trạng thái `Đã chốt` chứ không `Đề xuất`, và ghi rõ thẩm quyền đó.

## Quyết định

`/admin/users` tồn tại, và phạm vi v1 của nó là **nửa đọc cộng ba hành động đảo được, mỗi hành
động ghi một dòng `audit_logs`**. Bảy câu hỏi của plan §14 chốt như sau.

| Mã   | Câu hỏi          | Chốt                                                                                                                                                    |
| :--- | :--------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q-U7 | Mandate          | **Có**, nhưng là mandate vận hành chứ không phải IA: cán bộ thẩm định phải trả lời được "tài khoản này là ai" khi xem một hồ sơ HTX. Ship nửa đọc trước |
| Q-U1 | Tạo người dùng   | **Không.** Không có endpoint tạo ở v1. Mời người dùng là lane riêng                                                                                     |
| Q-U2 | Đổi role         | **Chỉ `CUSTOMER ↔ PLATFORM_ADMIN`.** Mọi chuyển đổi vào/ra `VENDOR_ADMIN`/`VENDOR_STAFF` bị từ chối ở tầng validate, kèm thông điệp nói lý do           |
| Q-U3 | Đặt lại mật khẩu | **Chỉ kích hoạt mail.** Endpoint gọi lại luồng forgot-password, trả `204`, thông điệp không tiết lộ email có tồn tại                                    |
| Q-U4 | Vô hiệu          | **`isActive = false`.** Không có endpoint xoá; `deletedAt` chờ một chính sách lưu trữ                                                                   |
| Q-U5 | PII              | Số điện thoại **che ở danh sách**, mở ở panel chi tiết qua một hành động riêng có audit. Email **để nguyên** trên bề mặt quản trị                       |
| Q-U6 | Thu hồi phiên    | **Có**, cùng transaction với lần `UPDATE`, khi đổi role và khi vô hiệu. Cửa sổ 15 phút của access token được **chấp nhận** ở v1 và ghi lại là nợ        |

Tức là sáu endpoint: `GET /admin/users`, `GET /admin/users/:id`,
`PATCH /admin/users/:id/status`, `PATCH /admin/users/:id/role`,
`POST /admin/users/:id/password-reset`, `POST /admin/users/:id/reveal-phone`. Hai endpoint mà plan
đánh dấu "khuyên bỏ" — tạo (`POST /admin/users`) và xoá mềm (`DELETE /admin/users/:id`) — **không
được viết**.

Guard của route và của mọi endpoint giữ `manage`, không bao giờ đổi sang `read`. Thành viên gian
hàng có đúng một rule về `User` là `can('read', 'User', { vendorId })`
(`packages/shared-types/src/auth/ability.ts:82`), và CASL bỏ điều kiện khi câu hỏi chỉ mang tên
kiểu — đổi sang `read` mở cả sidebar và route cho mọi `VENDOR_STAFF` của mọi HTX.

`beforeState`/`afterState` của `audit_logs` chỉ chứa **các cột đã đổi**, không chứa cả dòng
`users`. Một bảng audit chứa email và số điện thoại của mọi người từng bị đổi trạng thái là bản
sao PII thứ hai, không TTL.

## Vì sao

Nửa đọc không thay đổi dữ liệu nào, nên nó không thể đoán sai nghiệp vụ theo cách gây hại. Ba
hành động được giữ lại đều **đảo được** hoặc **không mang dữ liệu mới**: bật lại `isActive`, đổi
role về chiều cũ, và một mail đặt lại mật khẩu mà chính chủ phải tự bấm. Hai hành động bị cắt là
hai hành động không đảo được: một tài khoản được tạo sai không xoá đi được (`users.vendorId` khai
`onDelete: 'restrict'`), và `deletedAt` kéo theo nghĩa vụ kết xuất định danh chủ thể HTX lên cổng
thuế theo NĐ 91 (`OCOPify_Functional_Specification.md` §2.13).

Giới hạn `CUSTOMER ↔ PLATFORM_ADMIN` không phải sự thận trọng mà là ràng buộc của schema:
`ck_users_vendor_role` (`apps/api/src/core/database/schema/users.ts:36-39`) buộc
`(role IN ('VENDOR_ADMIN','VENDOR_STAFF')) = (vendor_id IS NOT NULL)`, và quyền thật của một thành
viên gian hàng đến từ `vendor_memberships` chứ không từ cột `role` —
`resolveUserContext` chỉ đọc membership `ACTIVE`, `defineAbilityFor` không mở gì khi thiếu
`activeVendorId`. Đặt `role = 'VENDOR_ADMIN'` mà quên dòng membership sinh ra một tài khoản hỏng
mà không gate nào bắt được. Thêm/bớt nhân sự của một gian hàng thuộc về một màn "thành viên gian
hàng", nơi `vendor_memberships` là đối tượng chính.

Chấp nhận cửa sổ 15 phút thay vì thêm danh sách `jti` bị thu hồi trong Redis: danh sách đó là một
thay đổi ở `core/auth` ảnh hưởng mọi request có token, tức là blast radius lớn hơn chính màn hình
đang làm. Thu hồi refresh token đã cắt đường gia hạn; 15 phút là trần, không phải trung bình.

## Phương án đã loại và vì sao

| Phương án                                                            | Vì sao loại                                                                                                               |
| :------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| Tắt `/admin/users` khỏi sidebar như DR-0007 làm với `/vendor/orders` | Câu hỏi "tài khoản này là ai" là câu hỏi vận hành thật của cán bộ thẩm định, và nửa đọc trả lời được nó an toàn           |
| Cho admin đặt mật khẩu hộ                                            | Mật khẩu dạng rõ đi qua tay người thứ ba, lên màn hình và có thể vào log — rule 07 §D7, §E1                               |
| Cho đổi role tự do giữa bốn giá trị                                  | Vi phạm `ck_users_vendor_role` ở nửa trường hợp, và tạo tài khoản `VENDOR_*` không có membership                          |
| Xoá mềm bằng `deletedAt` ở v1                                        | Không đảo được, và vướng nghĩa vụ báo cáo NĐ 91 (spec §2.13)                                                              |
| Che cả email trên danh sách                                          | Email là định danh đăng nhập và là thứ đối chiếu giữa hồ sơ HTX và tài khoản; che nó là làm danh sách vô dụng             |
| Mở full số điện thoại ngay trên bảng                                 | Một màn hình liệt kê PII của hàng nghìn người, không ai bấm gì mà đã rò — rule 07 §E4 xếp tiết lộ PII vào hạng phải audit |
| Thêm danh sách `jti` thu hồi trong Redis ngay                        | Thay đổi ở `core/auth`, blast radius lớn hơn lane; ghi lại là nợ ở `LANES.md` §4l                                         |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/modules/users/**` (mới), `apps/web/src/features/admin-users/**` (mới),
  `apps/web/src/lib/i18n/locales/{vi,en}/adminUsers.json` (mới),
  `apps/web/src/app/router.tsx` (đổi đúng một dòng `element`),
  `apps/web/src/lib/i18n/index.ts` (đăng ký namespace — file hội tụ, ghi vào `LANES.md` §4e),
  `packages/shared-types/src/domain/admin-user.schema.ts` (mới, lane `contract`).
- Blast radius: `defineAbilityFor` có 5 caller (2 web, 1 guard, test) — **không sửa**;
  `users` schema có `audit_logs`, `sessions`, `vendor_memberships` tham chiếu — **không sửa**.
- Migration: **không cần**. `users_access_policy`
  (`apps/api/drizzle/0000_spicy_phalanx.sql:112-134`) là `FOR ALL` với nhánh `admin` có mặt ở cả
  `USING` và `WITH CHECK`; `audit_logs_access_policy` (`:143-161`) cũng vậy.
- Có đổi hợp đồng API / schema không: **có** — sáu endpoint mới. `just contract` chạy lại,
  `openapi.json` và `generated.ts` commit kèm. Thẩm quyền chốt: người chủ phiên đã giao, xem
  mục Bối cảnh.

## Lệch Figma (nếu có)

| Figma                           | Dùng thay                                  | Vì sao                                                                                           |
| :------------------------------ | :----------------------------------------- | :----------------------------------------------------------------------------------------------- |
| Không có màn quản lý người dùng | Dựng từ 61 primitive sẵn trong `shared/ui` | Bảng node của `docs/ai/03-figma-ui-workflow.md` §1 không có node nào thuộc màn này. Không bịa ra |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không thêm primitive nào
- [x] `plan/04-admin-users.md` — §14 trỏ về DR này
- [x] `docs/ai/LANES.md` — §3 bảy câu hỏi, §4l nợ cửa sổ access token
