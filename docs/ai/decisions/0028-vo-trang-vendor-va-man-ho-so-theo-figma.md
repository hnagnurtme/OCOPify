---
id: DR-0028
title: 'Vỏ trang vendor dùng dải tiêu đề cố định của `PageShell`; màn Hồ sơ sao & ATTP về đúng ba khối của Figma; breadcrumb ở lại app bar'
status: Đã chốt
date: 2026-10-22
lane: vendor-ops
author: UI Designer / Opus 5
scope: apps/web/src/shared/ui/page-shell.tsx, apps/web/src/features/vendor-{dashboard,ops}/**, apps/web/src/app/router.tsx, locales/{vi,en}/{nav,vendorOps}.json
---

## Bối cảnh

[DR-0027](0027-node-id-vendor-va-nguyen-nhan-lech-figma.md) đo tám lệch bố cục giữa bề mặt vendor
và section Figma `61:4211`. DR này thi công bốn lệch nặng nhất: vỏ trang, màn Hồ sơ sao & ATTP
(`221:8460`), chip trạng thái cửa hàng, và route `/vendor/orders` bị thiếu. Bốn lệch còn lại —
Tổng quan doanh nghiệp, gộp ba tab Chăm sóc khách hàng, bottom nav mobile — vẫn để ngỏ.

## Quyết định

**1. `PageShell` nhận thêm slot `header`.** Khi có, nó dựng dải tiêu đề đúng hình Figma
`Page header` (`EL-318c98b4`): `sticky top-0`, nền `bg-card`, `border-b`, padding `px-6 py-3.5`,
nằm **ngoài** vùng padding của nội dung. Nội dung ở dưới dùng `gap-5` = 20px, đúng `Page content`
(`EL-a3dcb1c7`). Không thêm primitive mới, không thêm token mới.

**2. Breadcrumb ở lại app bar, không nhân đôi vào dải tiêu đề.** Figma vẽ breadcrumb 12px ngay
trên tiêu đề trong cùng dải 76px. Code giữ cách của [DR-0017](0017-vo-ngoai-sidebar-va-app-bar.md):
app bar đọc breadcrumb từ `nav.ts`, nên nó không bao giờ cũ.

**3. Chip `Cửa hàng Hoạt động` đọc từ phiên, không gọi thêm API.** Nguồn là
`selectHasActiveVendor` — câu mà `RouteGuard` vốn đã hỏi. Chuông thông báo của `Header-Right`
**không** dựng: sàn chưa có luồng thông báo, một cái chuông không bấm được là nợ giao diện.

**4. Màn Hồ sơ sao & ATTP về đúng ba khối của `221:8460`:** `Renewal-Alert`, `Certificates-Grid`
(lưới, 1 cột dưới `md`, 2 cột từ `md`, 3 cột từ `xl`), `Upload-and-History` (hai cột từ `lg`: vùng
kéo thả viền đứt bên trái, widget lịch sử bên phải).

**5. Timeline lịch sử dựng từ mốc thời gian có thật của chính các chứng nhận** — `issuedAt`,
`verifiedAt`, `expiresAt` — xếp giảm dần, tối đa sáu mốc. Không có bảng nhật ký thẩm định, nên mọi
mốc khác sẽ là bịa.

**6. `/vendor/orders` được khai route trỏ `UnderConstruction`.** Entry đã nằm trong sidebar
(`nav.ts:117`) mà không có route, nên catch-all đá người bấm về `/` — đúng cách xử của
[DR-0007](0007-bon-entry-sidebar-chua-co-route.md).

## Vì sao

**1.** Dải tiêu đề là thứ phân biệt rõ nhất: Figma neo nó, code để nó cuộn mất. Đặt slot vào
`PageShell` thay vì sửa từng trang giữ đúng một khuôn cho cả sáu màn vendor, và không trang nào còn
tự bọc `div p-6` riêng. Padding `py-3.5` = 14px là bậc chuẩn của thang spacing, không phải giá trị
tùy ý, nên không cần token mới và `lint-ui` không có gì để bắt.

**2.** Hai breadcrumb trên một màn là hai nguồn sự thật. Breadcrumb của Figma và của app bar nói
đúng một câu; giữ cái đọc từ registry.

**3.** Chuông vẽ ra mà bấm không có gì là lời hứa suông với người bán. Chip trạng thái thì có dữ
liệu thật và trả lời đúng câu người bán hỏi mỗi lần mở kênh.

**5.** `plan/07` không có bảng nhật ký, và `vendor_certifications` chỉ mang bốn mốc. Một timeline
"kiểm tra cơ sở định kỳ" như Figma vẽ sẽ phải bịa cả sự kiện lẫn ngày.

## Phương án đã loại và vì sao

| Phương án                                                 | Vì sao loại                                                                              |
| :-------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| Dựng dải tiêu đề trong `AppLayout` cho mọi route          | Màn admin và màn hồ sơ người mua không có dải này trong Figma; vỏ chung sẽ áp lên cả hai |
| Thêm biến thể `band` vào `PageHeader`                     | Dải phải tràn hết bề ngang, mà `PageHeader` nằm trong vùng padding — phải dùng margin âm |
| Thêm token `--spacing-page-header: 4.75rem`               | Chiều cao 76px là hệ quả của nội dung; khóa cứng thì tiêu đề hai dòng bị cắt             |
| Dựng chuông thông báo theo `Header-Right`                 | Chưa có luồng thông báo; nút chết là nợ giao diện                                        |
| Timeline lấy sự kiện từ Figma                             | Bịa dữ liệu thẩm định — rule 12 §B1: Figma không phải nguồn nghiệp vụ                    |
| Gỡ entry `/vendor/orders` khỏi sidebar thay vì khai route | Màn đơn hàng có trong Figma (`200:13594`) và sẽ dựng; gỡ rồi thêm lại là hai lần sửa nav |

## Phạm vi ảnh hưởng

- `apps/web/src/shared/ui/page-shell.tsx` — thêm slot `header`.
- `apps/web/src/features/vendor-dashboard/pages/vendor-dashboard-page.tsx`,
  `apps/web/src/features/vendor-ops/pages/{vendor-certifications,vendor-promotions,vendor-reviews,vendor-settings}-page.tsx`,
  `apps/web/src/features/vendor-catalog/pages/vendor-products-page.tsx`
  — bỏ `div p-6` tự bọc, dùng `PageShell`.
- `apps/web/src/features/vendor-ops/components/{certificate-card,certification-upload-zone,certification-history}.tsx` — mới.
- `apps/web/src/entities/vendor/shop-status-chip.tsx` — mới. Chip nhận `isActive` qua prop, không
  tự đọc store: `entities` không được import `entities` (rule 04 §A1), nên trang truyền vào.
- `apps/web/src/app/router.tsx` — route `/vendor/orders`.
- `locales/{vi,en}/vendorOps.json`, `locales/{vi,en}/nav.json` — chuỗi mới.
- `apps/web/test/vendor-ops-panels.test.tsx` — một bài mới cho timeline và vùng tải lên.
- Có đổi hợp đồng API / schema không: **không**.

## Đo lúc chốt

`just typecheck` sạch, `just lint --max-warnings=0` sạch, web **199/199** test (trước: 198),
`lint-ui` giữ **685** — đúng con số của merge #32, không file nào trong phạm vi DR này có vi phạm.

## Lệch Figma

| Figma                                                     | Dùng thay                                           | Vì sao                                                                |
| :-------------------------------------------------------- | :-------------------------------------------------- | :-------------------------------------------------------------------- |
| Breadcrumb 12px trong dải tiêu đề                         | Breadcrumb của app bar                              | DR-0017; hai breadcrumb là hai nguồn sự thật                          |
| Chuông thông báo trong `Header-Right`                     | Không dựng                                          | Chưa có luồng thông báo                                               |
| Thẻ `Đăng ký kinh doanh & Đại diện` trong lưới chứng nhận | Không dựng ở màn này                                | Dữ liệu pháp nhân thuộc màn Thiết lập cửa hàng, không phải chứng nhận |
| `Upload-Zone` nhận file kéo thả                           | Panel khai hồ sơ mở ra từ nút `Chọn tệp`            | Bản chụp chỉ lưu được khi đã có bản nháp sở hữu nó (DR-0023)          |
| Timeline bốn sự kiện thẩm định                            | Mốc dẫn xuất từ `issuedAt`/`verifiedAt`/`expiresAt` | Không có bảng nhật ký thẩm định                                       |
| Lưới ba cột cố định (`Cert-Card` rộng 337px)              | 1 → 2 → 3 cột theo bề rộng                          | Rule 11: không khóa chiều rộng tuyệt đối ở call site                  |
| Dải tiêu đề cao cố định 76px                              | Cao theo nội dung, padding 14px 24px                | Tiêu đề hai dòng ở 390px sẽ bị cắt                                    |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không chạm: không thêm primitive, không thêm token
- [x] `docs/ai/LANES.md`
- [x] Khác: `docs/ai/decisions/README.md`
