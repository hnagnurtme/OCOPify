---
id: DR-0008
title: `RoleSelector` là `role="radiogroup"` với `aria-checked`, không phải hai nút `aria-pressed`
status: Đã bị thay thế - RoleSelector đã xoá, đăng ký chỉ còn một nhánh
date: 2026-10-17
lane: auth-polish
author: Solution Architecture / Opus 5
scope: apps/web/src/features/auth/components/role-selector.tsx, apps/web/src/features/auth/components/otp-modal.tsx
---

## Bối cảnh

Lane `auth-polish` nhận bốn việc của plan §2.5, §2.6 và §5.1. Khảo sát bằng
`codegraph_explore` cho thấy ba việc đã xong ở phiên trước và plan chưa ghi lại:

- `href="#support"` đã thành `SupportModal` mở bằng `<button type="button">`
  (`auth-header.tsx:25`), kèm comment giải thích đúng lý do a11y.
- `/register?intent=vendor` đã phân nhánh: ý định đọc từ URL, một
  `POST /auth/register` duy nhất, `OtpModal` nhận `nextPath` khi là vendor
  (`register-page.tsx:23`, `:74`).
- Năm trong sáu component "mồ côi" (`customer-banner`, `vendor-banner`, `customer-nav`,
  `vendor-nav`, `trust-badge`) **không còn tồn tại** trong `features/auth/components/`;
  `role-selector` còn và đang được dùng ở `/register`. Không còn gì để xoá.

Hai thứ còn thật:

1. `RoleSelector` dựng trên `SegmentedControl`, và primitive đó phát `aria-pressed`
   (`segmented-control.tsx:33`) — ngữ nghĩa của một nhóm nút bật/tắt. `plan/01-plan.md` §9
   đòi `role="radiogroup"` với `aria-checked`, vì đây là **một câu hỏi có một đáp án**.
2. `otp-modal.tsx` in chuỗi tiếng Việt trực tiếp trong JSX ở đúng ba trạng thái gửi lại
   OTP (`:270`, `:305`, `:320`) trong khi `auth.json` đã có sẵn `otpModal.resend`,
   `otpModal.resending`, `otpModal.resendCountdown`, `otpModal.resendSuccess`,
   `otpModal.notReceivedPrompt` ở **cả** `vi` và `en`.

## Quyết định

`RoleSelector` tự dựng `role="radiogroup"` trong `features/auth`, không sửa
`SegmentedControl`. Mỗi lựa chọn là một `<button role="radio" aria-checked>`; nhóm nhận
`aria-labelledby` trỏ vào chính dòng câu hỏi `roles.question` đã có trên trang. Điều hướng
bàn phím theo khuôn radio: mũi tên trái/phải và lên/xuống đổi lựa chọn, `Home`/`End` nhảy đầu
cuối, và chỉ lựa chọn đang chọn nằm trong tab order (`tabIndex` 0 với -1).

`otp-modal.tsx` dùng năm key locale đã có cho ba trạng thái gửi lại, thay cho chuỗi cứng.
Không dựng modal thứ hai: cả ba trạng thái đã có trong component này.

Hai việc còn lại của lane được ghi là đã xong, kèm `file:line` ở mục Bối cảnh, thay vì làm
lại.

## Vì sao

`aria-pressed` và `aria-checked` nói hai điều khác nhau cho người dùng trình đọc màn hình.
`aria-pressed` là "nút này đang bật" — đúng cho một thanh công cụ, nơi nhiều nút bật được
cùng lúc. `aria-checked` trong một `radiogroup` là "đây là đáp án đang chọn trong N đáp án",
và trình đọc màn hình đọc kèm vị trí ("2 trong 2"). Màn hình này hỏi người đăng ký họ là ai;
có đúng một đáp án, và đáp án đó quyết định họ đi tới `/vendor/apply` hay về trang chủ.

Không sửa `SegmentedControl`: nó thuộc `shared/ui`, tức lane `ui-foundation` (rule 12 §E2), và
nó đang đúng cho vai của nó — bộ lọc trạng thái trong bảng admin là nhóm nút bật/tắt thật.
Thêm một prop `semantics="radio"` vào primitive là cách khác, nhưng nó bắt mọi call site đọc
một prop để biết component phát ARIA gì, và lane này không được chạm file đó.

Chuỗi cứng trong `otp-modal` không phải chuyện thẩm mỹ: `plan/01-plan.md` §10 nói mọi chuỗi
UI phải có ở cả `vi` và `en`. Key đã có mà JSX không dùng nghĩa là bản tiếng Anh của màn hình
OTP im lặng rơi về tiếng Việt — thứ không ai thấy khi test chạy bằng locale mặc định.

## Phương án đã loại và vì sao

| Phương án                                            | Vì sao loại                                                                                            |
| :--------------------------------------------------- | :----------------------------------------------------------------------------------------------------- |
| Thêm prop `semantics="radio"` vào `SegmentedControl` | File thuộc lane `ui-foundation`; và một primitive phát hai bộ ARIA tuỳ prop là một cái bẫy ở call site |
| Dùng `<input type="radio">` thật với label dạng card | Hình thức phải dựng lại từ đầu; `radiogroup` quản lý bằng button cho đúng khuôn APG và giữ nguyên dáng |
| Giữ `aria-pressed`, coi như đủ tốt                   | Plan §9 nêu đích danh; và trình đọc màn hình mất thông tin "một trong hai"                             |
| Dựng `TypeCard` cho hai lựa chọn                     | `TypeCard` cố ý là `aria-pressed` ("browsed rather than answered", comment trong chính file) — sai vai |
| Để chuỗi cứng trong `otp-modal`, thêm key sau        | Key đã tồn tại ở cả hai locale; không dùng chúng là bỏ bản tiếng Anh của một màn hình đang chạy        |

## Phạm vi ảnh hưởng

- File chạm: `apps/web/src/features/auth/components/role-selector.tsx`,
  `apps/web/src/features/auth/components/otp-modal.tsx`. Cả hai trong cột `Sở hữu` của lane.
- Blast radius (`codegraph_explore`): `RoleSelector` có 1 call site, `register-page.tsx:37`,
  và prop không đổi (`role`, `onRoleChange`) nên trang không phải sửa. `OtpModal` có 2 call
  site (`register-page.tsx`, `login-page.tsx` qua `index.ts`), không đổi API.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma (nếu có)

| Figma                                     | Dùng thay                         | Vì sao                                                               |
| :---------------------------------------- | :-------------------------------- | :------------------------------------------------------------------- |
| Hai thẻ chọn vai vẽ như hai khối bấm được | `radiogroup` + hai `role="radio"` | Figma nói hình, không nói ngữ nghĩa; plan §9 chốt ngữ nghĩa là radio |

## Docs đã cập nhật kèm

- [x] `docs/ai/LANES.md` — dòng lane `auth-polish`, kèm ba việc đã xong từ trước
- [x] `plan/HANDOFF.md` — §6 mục 4
- [ ] `docs/rules/11-ui-design-system.md` — không thêm primitive nào
