---
id: DR-0021
title: Wizard HTX đặt nút trong Card trên desktop, thanh nút cố định trên mobile; bước 1 luôn đã xong; logo có biến thể xếp dọc
status: Đã chốt
date: 2026-10-22
lane: vendor
author: Trung Anh
scope: apps/web/src/features/vendor-onboarding/**, apps/web/src/app/layouts/wizard-layout.tsx, apps/web/src/shared/ui/step-rail.tsx, apps/web/src/shared/ui/logo.tsx, apps/web/src/features/auth/components/register-form.tsx
---

## Bối cảnh

Sau DR-0020, giao diện luồng đăng ký HTX vẫn lệch Figma nhiều. Đối chiếu ngày 2026-10-22 đặt ảnh
Figma (`222:8979`, `264:9634`) cạnh ảnh chụp app ở 1280px và 390px. Danh sách đầy đủ 21 lỗi ở
[`plan/05-vendor-onboarding-ui-fix.md`](../../../plan/05-vendor-onboarding-ui-fix.md) §1. Bốn lỗi
buộc phải chọn hướng, vì cách sửa đảo một phần DR-0020 hoặc chạm primitive dùng chung:

- `/vendor/apply?step=1` render một Card trống. `parseStep` (`hooks/use-wizard-step.ts:9`) chấp
  nhận bước 1 vì `VENDOR_APPLICATION_STEPS` có nó, nhưng trang không có nội dung cho bước 1.
- `StickyFormBar` (`pages/vendor-apply-page.tsx:259`) đè lên giữa form ở bước 2 và 4. Ở bước 1 và 3
  nó nằm dưới Card như một khối rời có bóng riêng.
- `StepRail` (`shared/ui/step-rail.tsx:162,188,198`) ghim nút đầu và cuối vào mép. Bốn nút vì thế
  cách nhau không đều, nhãn đầu/cuối không canh giữa nút. Ở 390px rail tràn ngang và nhãn bước 4 bị
  cắt.
- Figma `222:8983` vẽ logo xếp dọc (biểu tượng trên, chữ dưới). `OcopifyLogo` (`shared/ui/logo.tsx:33`)
  chỉ có bố cục ngang.

## Quyết định

**Thanh nút.** Trên desktop (`sm` trở lên), `Quay lại`, `Lưu nháp` và `Tiếp tục`/`Nộp hồ sơ` nằm
trong đáy Card của bước, như Figma `222:9345`. `Tiếp tục` chiếm phần rộng còn lại. Dưới `sm`, wizard
dùng một thanh cố định đáy màn (`fixed bottom-0`) như Figma mobile `661:46540`, gồm `Quay lại` và
`Tiếp tục`; `Lưu nháp` chuyển vào app bar mobile. App bar thuộc `WizardLayout`, còn `Lưu nháp` thuộc
trang; trang render nút vào một ô của app bar qua portal (`features/vendor-onboarding/wizard-outlet.ts`).

**Bước 1.** `/register` vẫn là nơi duy nhất tạo tài khoản. Trên rail, bước 1 luôn ở trạng thái
`done` và không chọn được. `?step=1`, hoặc bất kỳ số nhỏ hơn `FIRST_STEP`, quy về bước 2.

**StepRail.** Mọi nút canh giữa cột của nó, nên nút cách đều và nhãn canh giữa dưới nút. Số hiện
`1 2 3 4`, không đệm `0`. Bước đã xong là vòng đặc `bg-primary` kèm số, không phải dấu ✓. Bước
chưa tới là vòng đặc màu tối. Dưới `sm`, rail ẩn và wizard hiện thanh tiến trình 4 đoạn kèm
"Tên bước · Bước n/4" (component cục bộ `WizardProgress` trong `features/vendor-onboarding`).

**Logo.** `OcopifyLogo` thêm prop `layout: 'inline' | 'stacked'`, mặc định `inline`. Chỉ
`WizardLayout` truyền `stacked` trên desktop. Trên mobile, `WizardLayout` hiện app bar "Đăng ký HTX"
với logo ngang bên phải, ẩn tagline và `StorefrontFooter`, như Figma mobile.

## Vì sao

- Trên desktop, bước dài nhất (bước 4) cao khoảng 1.150px trong Figma. Nút ở đáy Card nằm ngay
  dưới trường cuối cùng, nên người dùng đã cuộn tới đó khi điền xong. Sticky bar trên desktop che
  hai trường ở giữa form (ảnh chụp bước 2 ở 1280×900: ô `Số điện thoại liên hệ` nằm dưới thanh).
- Lý do DR-0020 giữ sticky ("nút dưới nếp gấp") đúng nhất trên điện thoại, nơi bước 4 cao 1.632px
  (Figma `661:46358`). Figma mobile cũng vẽ thanh nút cố định đáy màn, nên giữ sticky ở đó vừa
  khớp Figma vừa giữ lý do cũ.
- Bước 1 "Đăng ký" có trong Figma để người nộp thấy tạo tài khoản là bước đầu của hành trình. Khi
  người dùng mở `/vendor/apply`, `RouteGuard` đã đòi đăng nhập, nên bước 1 chắc chắn đã xong.
  Dựng lại form tài khoản + OTP trong wizard tạo hai đường đăng ký cho cùng một tài khoản.
- `StepRail` chỉ có một call site (`vendor-apply-page.tsx`, kiểm bằng `codegraph_explore` và
  `grep "<StepRail"`). Đổi hình thức trong primitive không lan ra màn nào khác. Lý do cũ cho việc
  ghim nút đầu/cuối vào mép ("nhãn tràn ra ngoài card") không còn đúng: rail nằm ngoài Card và có
  `px-2`.
- `OcopifyLogo` có 4 call site: `sidebar.tsx`, `storefront-header.tsx`, `footer.tsx`,
  `wizard-layout.tsx`. Prop mới có giá trị mặc định giữ nguyên bố cục ngang, nên ba call site kia
  không đổi.

## Phương án đã loại và vì sao

| Phương án                                                                   | Vì sao loại                                                                                                                                                                   |
| :-------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Giữ `StickyFormBar` trên mọi bề rộng (DR-0020)                              | Trên desktop nó che trường ở giữa form, và ở bước ngắn nó tách rời khỏi Card. Figma desktop và mobile vẽ hai cách khác nhau                                                   |
| Dùng `StickyFormBar` cho thanh mobile                                       | Primitive chia hai cụm trái/phải và không cho nút giãn; Figma mobile vẽ `Tiếp tục` chiếm phần rộng còn lại. `sticky` cũng không giữ thanh ở đáy màn khi bước ngắn hơn một màn |
| Đẩy `Lưu nháp` lên layout bằng state chứa ReactNode                         | Node đóng trên form nên mới ở mỗi lần render; lưu nó vào state layout gây render lại vô hạn                                                                                   |
| Đặt nút trong Card trên mọi bề rộng                                         | Trên điện thoại, nút `Nộp hồ sơ` của bước 4 nằm dưới 1.632px nội dung. Figma mobile cũng không làm vậy                                                                        |
| Dựng form tài khoản + OTP làm bước 1 của wizard                             | Trùng `/register`, hai đường tạo cùng một tài khoản. `RouteGuard` đã chặn người chưa đăng nhập trước khi tới wizard                                                           |
| Bỏ bước 1 khỏi rail                                                         | `VENDOR_APPLICATION_STEPS` trong `packages/shared-types` có bước 1; bỏ nó là đổi hợp đồng dùng chung (rule 12 §D2). Figma cũng vẽ 4 bước                                      |
| Sửa bố cục mặc định của `OcopifyLogo` thành xếp dọc                         | Đổi sidebar (cột 16rem, thanh cao cố định) và header storefront, ngoài phạm vi lane                                                                                           |
| Dựng logo dọc tại chỗ trong `WizardLayout`                                  | Lặp lại ảnh và chữ thương hiệu ở hai nơi; lần sau đổi logo phải nhớ sửa cả hai                                                                                                |
| Thêm biến thể `segments` vào `ProgressBar` của `shared/ui` cho thanh 4 đoạn | Chỉ wizard dùng. Primitive mới hoặc biến thể mới cho một call site là chi phí DR và review không đáng (quy trình Figma §4: port cái thật dùng)                                |
| Cho rail cuộn ngang trên mobile                                             | Bước hiện tại có thể nằm ngoài khung nhìn; Figma mobile không dùng rail                                                                                                       |

## Phạm vi ảnh hưởng

- File chạm: `features/vendor-onboarding/pages/vendor-apply-page.tsx`,
  `features/vendor-onboarding/hooks/use-wizard-step.ts`,
  `features/vendor-onboarding/components/{legal-step,storefront-step,document-slot}.tsx`,
  `features/vendor-onboarding/components/wizard-progress.tsx` (mới),
  `features/vendor-onboarding/pages/application-status-page.tsx`, `app/layouts/wizard-layout.tsx`,
  `shared/ui/step-rail.tsx`, `shared/ui/logo.tsx`, `features/auth/components/register-form.tsx`,
  locale `vi`/`en` của `vendorOnboarding`.
- Blast radius (từ `codegraph_explore`):
  - `StepRail`: 1 call site.
  - `OcopifyLogo`: 4 call site; 3 giữ mặc định.
  - `StickyFormBar`: còn dùng ở `VendorProductsPage` và `ProductFormPanel`; primitive không đổi,
    wizard thôi dùng nó.
  - `DocumentSlot`: 2 caller (`LegalStep`, `StorefrontStep`); test `vendor-onboarding-wizard.test.tsx`,
    `vendor-reference-data.test.tsx`.
  - `RegisterForm`: test `register-flow.test.tsx`.
- Có đổi hợp đồng API / schema không: **không**. `VENDOR_APPLICATION_STEPS`, DTO đăng ký và giới
  hạn upload giữ nguyên.

## Lệch Figma

Lệch còn giữ sau khi sửa. Các lệch đã chốt ở DR khác không lặp lại ở đây (địa chỉ hai cấp DR-0002,
đủ trường bước 2 DR-0010, font Inter, nút Lưu nháp DR-0020).

| Figma                                                               | Dùng thay                                                        | Vì sao                                                                                                      |
| :------------------------------------------------------------------ | :--------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------- |
| Bước 1 là form tài khoản + OTP trong wizard                         | Bước 1 luôn `done`, tài khoản tạo ở `/register`                  | Một đường đăng ký duy nhất; `RouteGuard` đảm bảo người vào wizard đã có tài khoản                           |
| Ô upload ghi "PNG, JPG tối đa 5MB"                                  | "PNG, JPG, WEBP hoặc PDF, tối đa 10 MB"                          | Giới hạn chốt ở DR-0001; chữ trên màn phải khớp giới hạn server                                             |
| Mobile không có nút `Lưu nháp`                                      | `Lưu nháp` trong app bar mobile                                  | Lưu nháp là hành vi đã chốt (DR-0020); thanh đáy chỉ đủ chỗ cho hai nút 44px                                |
| Màn chờ duyệt chỉ ghi "cam kết phản hồi trong vòng 24 giờ làm việc" | Thêm dòng "Dự kiến có kết quả trước {ngày giờ}" từ `reviewDueAt` | Giờ làm việc bỏ qua cuối tuần; người nộp chiều thứ Sáu đọc "24 giờ" sẽ gọi hotline sáng thứ Bảy             |
| `/register` có trường `Xác nhận mật khẩu`                           | Chưa thêm                                                        | Thêm trường vào schema đăng ký là quyết định riêng; mở câu hỏi ở plan 05 §2, không gộp vào DR hình thức này |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md`
- [x] `plan/HANDOFF.md`
- [ ] `docs/ai/LANES.md`
- [x] Khác: `plan/05-vendor-onboarding-ui-fix.md`, DR-0020 (trạng thái), `docs/ai/decisions/README.md`
