---
id: DR-0049
title: '`/admin/users` thi công: chốt các chi tiết DR-0011 chưa nói, và để bàn nghiệp vụ ở dạng chỉ đọc'
status: Đề xuất
date: 2026-11-06
lane: admin-users
author: Admin Users / Sonnet 5.5
scope: apps/api/src/modules/users/**, apps/web/src/features/admin-users/**, packages/api-contract
---

## Bối cảnh

Pha B của lane `admin-users` ([`plan/04-admin-users.md`](../../../plan/04-admin-users.md)) thi công sáu endpoint đã chốt ở
[DR-0011](0011-pham-vi-man-quan-ly-nguoi-dung.md). Từ đó có hai thay đổi nền: cột `users.platform_desk`
([DR-0043](0043-vai-tro-nhan-su-san-theo-ban.md), [DR-0047](0047-schema-nghiep-vu-ban-nhan-su-san.md)) và bốn phần của plan 04 mà DR-0011
không nói rõ. DR này ghi những chỗ thi công phải chọn.

## Quyết định

1. **Bàn nghiệp vụ (`platform_desk`) chỉ đọc trên màn này.** Danh sách và panel hiện bàn (hoặc "Quản trị tổng" khi `NULL` trên
   `PLATFORM_ADMIN`); không có endpoint hay control nào ghi nó. `plan/10` §1 mục 10 nói màn quản lý nhân sự nằm ở `/admin/users`, nhưng không
   DR nào chốt ai được gán bàn. Để lại `TODO(admin-users-desk)`. `TODO(Q48)` của DR-0044 (đánh dấu Trưởng phòng) cũng chưa làm.
2. **Đổi vai trò luôn đặt `vendor_id = NULL` và `platform_desk = NULL` trong cùng một `UPDATE`.** `ck_users_platform_desk_role` buộc
   người không phải `PLATFORM_ADMIN` không giữ bàn; lên `PLATFORM_ADMIN` từ `CUSTOMER` cho ra **quản trị tổng** (có `manage all`). Dialog nói rõ điều đó.
3. **"Quản trị cuối cùng" đếm quản trị tổng, không đếm cả nhân sự bàn.** Plan 04 §8.4 nói "đếm `PLATFORM_ADMIN` đang hoạt động"; nhân sự bàn không có `manage all`
   nên không phải đường quay lại. Chặn vô hiệu hoặc hạ vai trò khi người đó là quản trị tổng đang hoạt động cuối cùng (409). Dòng đích bị khoá `FOR UPDATE`
   để hai admin hạ nhau cùng lúc không cùng thấy "còn một người".
4. **Thu hồi phiên bằng câu `UPDATE sessions` ngay trong `UsersRepository`.** Plan 04 §2.1 muốn gọi `AuthRepository.revokeAllForUser`; nó không được export (rule 02 §F2) và
   `SessionService.revokeEverySession` mở transaction riêng nên không cùng transaction với `UPDATE users` (Q-U6 đòi cùng transaction). Mở file `auth` thuộc lane khác.
   Câu lệnh giống hệt; nếu `auth` về sau export một hàm nhận `tx`, đổi sang gọi nó.
5. **Lý do (`reason`) nằm trong `afterState` của `audit_logs`**, cạnh cột đã đổi. `audit_logs` không có cột lý do, và một hành động khoá tài khoản không kèm lý do thì
   sáu tháng sau không trả lời được "vì sao". `reason` do admin gõ tay, nên UI nhắc không nhập thông tin cá nhân. Email, số điện thoại không bao giờ vào audit.
6. **DTO viết cục bộ trong module `users`** (phương án lùi của plan 04 §2.3), không thêm `packages/shared-types/src/domain/admin-user.schema.ts`: lane được giao không sở hữu
   `shared-types`. Luật `reason` tối thiểu 5 ký tự vì thế có ở hai nơi (`user-rules.ts` và `REASON_MIN_LENGTH` ở web). Tập chuyển role chỉ có một nơi trên server
   (`ASSIGNABLE_ROLES`); web lấy kiểu từ body của contract. Nếu lane `contract` thêm schema dùng chung, thay cả hai.
7. **Mã lỗi dùng lại mã chung** (`FORBIDDEN` cho tự thao tác, `RESOURCE_CONFLICT` cho quản trị cuối cùng, `VALIDATION_FAILED` 422 cho chuyển role sai, `RESOURCE_NOT_FOUND` cho
   dòng không có hoặc đã `deletedAt`), không thêm mã vào `common/constants/error-codes.ts`: mã đã ship là vĩnh viễn và web không rẽ nhánh theo chúng.
8. **Trường rỗng trả `null`, không `undefined`.** Plan 04 T1 viết "`vendorId` null ra `undefined`"; response JSON không có `undefined`, và `.nullable()` sinh kiểu
   `string | null` trong contract (`z.union([..., z.null()])` sinh `unknown`).
9. **Xác nhận hai bước của vô hiệu hoá là chính dialog nhập lý do**, có khung cảnh báo "mọi phiên bị thu hồi ngay", không thêm một `ConfirmDialog` thứ hai chồng lên.
10. **Đặt lại mật khẩu ghi audit rồi mới gọi `AuthService.forgotPassword` sau khi commit.** Luồng đó im lặng khi tài khoản chưa xác thực email hoặc đã vô hiệu, nên endpoint
    luôn trả 204 và toast không nói mail có đi hay không.
11. **Mọi thao tác ghi trả `404` cho dòng không tồn tại hoặc đã `deletedAt`**; danh sách và chi tiết vẫn đọc được dòng đã xoá kèm chip "Đã xoá".

## Vì sao

Mỗi mục là chỗ DR-0011 hoặc plan 04 im lặng hoặc lệch code hiện tại: mục 1 vì quyết định gán bàn thuộc rule 12 §D2; mục 2 vì CHECK của DB; mục 3 vì `manage all` chỉ thuộc quản trị tổng
(`ability.ts`); mục 4 vì ranh giới lane; mục 5 vì tính truy vết; mục 6 vì ranh giới lane `contract`.

## Phương án đã loại và vì sao

| Phương án                                              | Vì sao loại                                                                                   |
| :----------------------------------------------------- | :-------------------------------------------------------------------------------------------- |
| Cho gán `platform_desk` ngay trên panel                | Chưa ai chốt ai được gán, và Q55 (thu hồi phiên khi đổi bàn) thành việc phải làm kèm          |
| Gọi `SessionService.revokeEverySession` sau commit     | Không cùng transaction: lỗi giữa chừng để lại tài khoản đổi vai trò mà refresh token còn sống |
| Export `AuthRepository` từ `AuthModule`                | Sửa file lane `auth`; rule 02 §F2 cấm export repository                                       |
| Đếm mọi `PLATFORM_ADMIN` khi chặn "quản trị cuối cùng" | Nhân sự bàn không có `manage all`; sàn vẫn mất đường vào khi chỉ còn họ                       |
| Không lưu `reason`                                     | Audit không trả lời được "vì sao khoá"                                                        |

## Phạm vi ảnh hưởng

- File chạm: `apps/api/src/modules/users/**`, `apps/api/src/app.module.ts` (một dòng import + một dòng module), `apps/web/src/features/admin-users/**`,
  `apps/web/src/lib/i18n/locales/{vi,en}/adminUsers.json`, `apps/web/test/admin-users-*.test.tsx`, `apps/web/test/fixtures/admin-users.ts`, `packages/api-contract/**` (sinh lại).
- Blast radius: module mới, chỉ import `AuthModule` (`AuthService.forgotPassword`). Không sửa `auth`, `vendors`, `core/`.
- Migration: **không**. `users_access_policy` và `audit_logs_access_policy` đã có nhánh `admin` ở `USING` và `WITH CHECK`; kiểm bằng integration spec chạy thật.
- Có đổi hợp đồng API / schema không: **có** — sáu endpoint của DR-0011 vào `openapi.json` và `generated.ts`. Phần đã chốt do DR-0011; mục 1, 2, 3, 5 ở trên là chi tiết
  mới nên DR này ở `Đề xuất`.

## Lệch Figma (nếu có)

| Figma                           | Dùng thay                               | Vì sao                      |
| :------------------------------ | :-------------------------------------- | :-------------------------- |
| Không có màn quản lý người dùng | Dựng từ primitive sẵn trong `shared/ui` | Giống DR-0011, không bịa ra |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không thêm primitive nào
- [x] `docs/ai/LANES.md` — dòng `admin-users`, `TODO(admin-users-desk)`
