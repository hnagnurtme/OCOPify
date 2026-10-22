---
id: DR-0022
title: Tài liệu hồ sơ HTX trả signedUrl sống 10 phút cho chủ hồ sơ; /register có ô xác nhận mật khẩu chỉ kiểm ở trình duyệt
status: Đã chốt
date: 2026-10-22
lane: vendor
author: Trung Anh
scope: apps/api/src/modules/vendor-applications/vendor-application.mapper.ts, apps/api/src/modules/vendor-applications/vendor-applications.repository.ts, apps/web/src/features/vendor-onboarding/components/document-slot.tsx, apps/web/src/features/auth/**
---

## Bối cảnh

Hai câu còn mở ở [plan 05](../../../plan/05-vendor-onboarding-ui-fix.md) §5, chủ sản phẩm duyệt
ngày 2026-10-22:

- **Xem lại ảnh sau khi tải lại trang.** Contract khai báo `documents[].signedUrl`
  (`vendor-applications.openapi.ts:44`), và hai nơi đọc nó: ô tải của wizard và trang admin
  `application-detail-page.tsx:136`. Nhưng mapper (`vendor-application.mapper.ts`) trả trường tên
  `downloadUrl`. Không client nào đọc tên đó, nên ảnh trong wizard và nút mở tài liệu của admin đều
  không hoạt động. Ngoài ra, "Đổi tệp" thêm row mới thay vì thay row cũ, mà repository không sắp
  thứ tự, nên client có thể hiện bản cũ.
- **`Xác nhận mật khẩu` ở `/register`.** Figma `268:10583` có ô này; form chưa có.

## Quyết định

**Tài liệu.** Mapper trả `signedUrl: string | null` đúng tên contract, bỏ `downloadUrl`. Thời hạn
theo người đọc: chủ hồ sơ 600 giây, admin 3.600 giây như cũ. Mapper phân biệt bằng `maskPii`,
cờ đã đúng bằng "chủ hồ sơ đang đọc" ở cả 11 call site. Ký URL lỗi thì trả `null` cho tài liệu đó,
không làm hỏng cả response. `findDocumentsByApplicationId` sắp theo `uploadedAt` tăng dần, và ô tải
lấy bản cuối cùng của mỗi loại.

**Xác nhận mật khẩu.** Trường `confirmPassword` chỉ có trong form và schema zod của trình duyệt.
Schema kiểm hai mật khẩu khớp và gắn lỗi vào ô xác nhận. `RegisterDto` và API đăng ký không đổi:
hook dựng payload theo từng trường nên `confirmPassword` không bao giờ được gửi đi (test
`register-flow.test.tsx` khẳng định payload chính xác).

## Vì sao

- Đổi tên ở server, không đổi ở client: contract là nguồn type của web (rule 12 §B1), và contract
  đã ghi `signedUrl`. Sửa client theo `downloadUrl` là làm lệch client khỏi contract.
- 600 giây: ô tải dùng URL để hiện ảnh ngay khi trang tải, và react-query lấy lại hồ sơ khi cửa sổ
  được focus lại, nên URL mới được cấp trước khi cần. Đây là ảnh CCCD; URL bị chép ra ngoài nên
  hết hạn sớm.
- Admin giữ 3.600 giây vì một lượt thẩm định có thể kéo dài, và trang chi tiết không tự lấy lại dữ
  liệu.
- Xác nhận mật khẩu là kiểm lỗi gõ của người dùng, không phải quy tắc nghiệp vụ. Server không cần
  biết hai lần gõ có khớp không.

## Phương án đã loại và vì sao

| Phương án                                                     | Vì sao loại                                                                                                        |
| :------------------------------------------------------------ | :----------------------------------------------------------------------------------------------------------------- |
| Client đọc `downloadUrl`                                      | Lệch khỏi contract; trang admin vẫn hỏng trừ khi sửa cả hai nơi đọc                                                |
| Thêm tham số `audience` vào `toResponse`                      | `maskPii` đã mang đúng thông tin đó ở mọi call site; thêm tham số là 11 chỗ sửa để nói lại cùng một điều           |
| Endpoint riêng `GET .../documents/:id/url` để lấy URL khi cần | Thêm một round-trip cho mỗi ảnh; URL đã được ký sẵn trong response hồ sơ                                           |
| Xoá row cũ khi "Đổi tệp"                                      | Đổi hành vi xoá dữ liệu (và object trong bucket); ngoài phạm vi việc hiển thị. Đọc bản mới nhất là đủ để hiện đúng |
| Gửi `confirmPassword` lên API và kiểm ở server                | Đổi `RegisterDto` (rule 12 §D2) cho một lỗi gõ mà trình duyệt bắt được                                             |

## Phạm vi ảnh hưởng

- File chạm: `vendor-application.mapper.ts`, `vendor-applications.repository.ts`, test mới
  `__tests__/vendor-application.mapper.spec.ts`; web `document-slot.tsx`,
  `features/auth/{types.ts,schemas/register.schema.ts,hooks/use-register-form.ts,components/register-form.tsx}`,
  locale `auth`, `test/register-flow.test.tsx`.
- Blast radius (từ `codegraph_explore`): `MappedDocument` chỉ dùng trong mapper; `MappedApplication`
  có 23 caller nhưng không caller nào đọc `downloadUrl` (grep `apps/api/src`, `apps/web/src`).
  `RegisterForm` có test `register-flow.test.tsx`.
- Có đổi hợp đồng API / schema không: **không**. Response nay đúng với contract đã có; `RegisterDto`
  giữ nguyên.

## Ngoài phạm vi, cần quyết riêng

> **Đã xử lý ở [DR-0023](0023-ban-chup-quyet-dinh-ocop-va-bucket-private.md) (2026-10-22).**

Ảnh hồ sơ HTX (CCCD, giấy phép) được upload vào bucket theo `R2_BUCKET_NAME`. Ở môi trường local
đó là `ocopify-media-public`, và URL **không ký** vẫn đọc được object (HTTP 200, kiểm 2026-10-22).
`signedUrl` không bảo vệ được gì nếu bucket cho đọc công khai. Cần chuyển tài liệu hồ sơ sang bucket
private (`R2_MEDIA_PRIVATE_BUCKET_NAME`, đã có trong cấu hình) và di chuyển object cũ. Việc này chưa
làm trong DR này.

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md`
- [x] `plan/HANDOFF.md`
- [ ] `docs/ai/LANES.md`
- [x] Khác: `plan/05-vendor-onboarding-ui-fix.md`, DR-0021 (bảng lệch Figma), `docs/ai/decisions/README.md`
