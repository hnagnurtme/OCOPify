---
id: DR-0017
title: Sidebar có dải workspace và chân cố định; app bar mang breadcrumb, công tắc giao diện và ngôn ngữ
status: Đã chốt
date: 2026-10-17
lane: ui-foundation
author: UI Designer / Opus 5
scope: apps/web/src/app/navigation/**, apps/web/src/app/layouts/app-layout.tsx, apps/web/src/shared/ui/{avatar.tsx,nav-row.ts,logo.tsx}
---

## Bối cảnh

Khung đăng nhập của admin và vendor dùng chung một sidebar và một app bar (`apps/web/src/app/layouts/app-layout.tsx:41`). Hai vùng này chưa được thiết kế tới nơi:

- Sidebar đặt `OcopifyLogo` mặc định (`variant="full"`) nhưng ép `className="h-7"`, nên khối chữ hai dòng bị bóp trong hộp cao 28px (`apps/web/src/app/navigation/sidebar.tsx:45` ở phiên bản cũ). Khi thu về rail thì logo biến mất hoàn toàn, chỉ còn nút gập.
- Sidebar không nói nó đang thuộc không gian làm việc nào. Cùng một menu phục vụ cán bộ sàn và chủ gian hàng; người giữ cả hai vai không có chỗ nào để đọc ra mình đang đứng ở đâu.
- App bar chỉ có nút mở drawer, một `<div className="hidden lg:block" />` để đẩy chỗ, và menu tài khoản. Trên màn rộng nó là một dải trống cao 3.5rem.
- Bảng màu tối trong `globals.css` (`:root.dark`, hơn 30 token) chưa có một chỗ nào bật được: toàn repo không có dòng nào thêm class `dark` vào `<html>`. Tương tự, `resources.en` của i18n đã đủ 9 namespace nhưng `lng` bị ghim cứng `'vi'`.

## Quyết định

Sidebar chia ba dải cố định: khối thương hiệu cao `h-appbar` (emblem khi ở rail, logo đầy đủ khi mở), dải `WorkspaceBadge` nói không gian làm việc và vai, rồi vùng menu cuộn. Nút gập chuyển xuống chân sidebar, nằm cạnh link `Về trang bán hàng`, nên rail giữ được emblem và nút gập đứng yên ở một chỗ trong cả hai trạng thái. Hàng menu đang mở thêm một thanh dọc `before:w-0.5` màu `primary` ở cạnh trái, bên cạnh nền `bg-selected` sẵn có.

App bar mang bốn thứ: nút drawer (dưới `lg`), breadcrumb đọc từ `navEntryFor(pathname)`, cặp công tắc ngôn ngữ VI/EN và sáng/tối, rồi menu tài khoản có avatar chữ cái. Lựa chọn giao diện lưu ở `localStorage['ocopify_theme']`, lựa chọn ngôn ngữ ở `localStorage['ocopify_lang']` và được `lib/i18n/index.ts` đọc lại khi khởi động.

Thêm một primitive `Avatar` ở `shared/ui`, lấy chữ cái đầu của từ đầu và từ cuối trong tên.

## Vì sao

- **Dải workspace.** Phân quyền ở đây là ability chứ không phải role, nên hai người khác vai nhìn thấy hai menu khác nhau mà không có nhãn nào giải thích. Dải này in ra ngữ cảnh một lần, ở trên cùng, và đọc được cả trong ảnh chụp màn hình đính vào báo cáo lỗi. Nó cố tình **không** gọi API: `SessionContext` chỉ có `activeVendorId` và `activeVendorRole`, không có tên gian hàng, mà đặt một request vào khung vỏ thì mọi trang đều phải chờ sau nó.
- **Thanh dọc ở hàng đang mở.** `--color-selected` là bậc 50 của ramp xanh; đặt cạnh một hàng đang hover `bg-muted` thì hai nền gần bằng nhau. Ở chế độ rail lại không có nhãn nào để chữ đậm bấu vào. Thanh dọc là tín hiệu thứ hai, đọc được ở cả hai chế độ.
- **Breadcrumb thay vì tiêu đề trang.** Tiêu đề trang vẫn thuộc `PageHeader` trong thân trang — một tiêu đề nằm trên app bar thì mọi route phải tự nuôi, và sẽ lệch ngay lần đầu có người quên. Breadcrumb thì đọc từ registry `nav.ts`, không nuôi tay được nên không lệch; trên trang chi tiết nó nói hồ sơ nằm ở mục nào trong khi `h1` nói hồ sơ tên gì.
- **Công tắc sáng/tối.** Bảng màu tối đã viết xong và đã có test tương phản (`apps/web/test/theme-contrast.test.ts`) canh giữ, chỉ thiếu đúng một chỗ bật. Hook `useTheme` giữ trạng thái ngoài React bằng `useSyncExternalStore` vì class nằm trên `<html>`, không provider nào sở hữu, và giá trị phải được áp ngay lúc import để lần vẽ đầu tiên không nháy sang theme kia.
- **`Avatar` là primitive, không phải markup lặp.** App bar và thân menu tài khoản cùng vẽ một đĩa chữ cái; nếu hai nơi tự vẽ thì khác sắc hoặc khác số chữ, và người đọc hiểu thành hai tài khoản.
- **Chữ cái đầu lấy từ đầu + cuối.** Tên người Việt để họ trước, tên gọi sau, và tên gọi mới là thứ người ta đáp lại. Lấy hai từ đầu thì "Nguyễn Trung Anh" ra "NT", trong khi người đọc chờ "NA".

## Phương án đã loại và vì sao

| Phương án                                   | Vì sao loại                                                                                                 |
| :------------------------------------------ | :---------------------------------------------------------------------------------------------------------- |
| In tên gian hàng trong dải workspace        | Session không mang tên gian hàng; phải gọi thêm API trong khung vỏ, mọi trang chờ theo                      |
| Đưa tiêu đề trang lên app bar               | Mỗi route phải tự truyền, quên một route là bar in sai; `PageHeader` đã giữ việc này                        |
| Giữ nút gập cạnh logo như cũ                | Ở rail, nút chiếm đúng chỗ của emblem nên thương hiệu biến mất; nút cũng nhảy vị trí giữa hai trạng thái    |
| Dùng `Select` cho công tắc ngôn ngữ         | Hai giá trị thì một nút đã đủ; dropdown tốn một cú nhấp để mở cho một dải lựa chọn nhỏ hơn cả nút kích hoạt |
| Để công tắc sáng/tối trong trang cài đặt    | Chưa có trang cài đặt; để đó nghĩa là bảng màu tối tiếp tục không ai bật được                               |
| Dùng `Divider` cho vạch ngăn trong app bar  | `Divider` là `<hr>`, tức một ngắt nội dung; vạch giữa hai nút chỉ là trang trí                              |
| Lưu theme bằng `prefers-color-scheme` thuần | Không override được; `globals.css` đã chọn class trên `<html>` đúng vì lý do này                            |

## Phạm vi ảnh hưởng

- File chạm:
  - Mới: `apps/web/src/shared/ui/avatar.tsx`, `apps/web/src/app/theme/use-theme.ts`, `apps/web/src/app/navigation/{workspace-badge,theme-toggle,language-toggle}.tsx`
  - Sửa: `apps/web/src/app/navigation/{sidebar,header,user-menu}.tsx`, `apps/web/src/app/layouts/app-layout.tsx`, `apps/web/src/shared/ui/{index.ts,nav-row.ts,logo.tsx}`, `apps/web/src/lib/i18n/index.ts`, `apps/web/src/lib/i18n/locales/{vi,en}/nav.json`
- Blast radius: `navRowClass` dùng bởi `NavItem` và `NavGroup` (sidebar app, `StepRail` không dùng); `OcopifyLogo` dùng bởi sidebar, `StorefrontHeader`, `AuthHeader`, `HeaderBrand`, `StorefrontFooter` — thay đổi ở logo chỉ là `truncate` cộng `min-w-0`, không đổi kích thước.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma (nếu có)

| Figma | Dùng thay | Vì sao                                                                                                            |
| :---- | :-------- | :---------------------------------------------------------------------------------------------------------------- |
| —     | —         | Không có frame Figma cho khung đăng nhập của admin/vendor; toàn bộ quyết định ở đây là tầng thẩm mỹ, rule 12 §D1. |

## Docs đã cập nhật kèm

- [x] `docs/rules/11-ui-design-system.md` — thêm `Avatar` vào bảng primitive §E2
- [ ] `plan/HANDOFF.md`
- [ ] `docs/ai/LANES.md`
- [ ] Khác: —
