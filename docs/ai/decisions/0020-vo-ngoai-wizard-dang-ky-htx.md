---
id: DR-0020
title: Wizard đăng ký HTX dùng khung thương hiệu đặt giữa, StepRail và một Card cho mỗi bước
status: Đã chốt
date: 2026-10-20
lane: vendor
author: Trung Anh
scope: apps/web/src/app/layouts/wizard-layout.tsx, apps/web/src/app/router.tsx, apps/web/src/features/vendor-onboarding/pages/vendor-apply-page.tsx, apps/web/src/features/vendor-onboarding/pages/application-status-page.tsx, apps/web/src/features/home/components/layout/storefront-header.tsx, apps/web/src/app/navigation/user-menu.tsx, apps/web/src/features/vendor-catalog/pages/vendor-products-page.tsx, apps/web/src/entities/session/store.ts
---

> **Thay một phần bởi [DR-0021](0021-sua-lech-giao-dien-luong-dang-ky-htx.md) (2026-10-22).** Thanh nút
> trên desktop, hình thức `StepRail` và bố cục logo theo DR-0021. Phần còn lại của DR này giữ nguyên.

## Bối cảnh

Route `/vendor/apply` vừa được nối vào `router.tsx`. Đối chiếu section Figma `222:8979` (frame `222:8980`, `222:9345`, `222:11134`) với giao diện đang chạy cho thấy ba chỗ lệch về bố cục:

- `wizard-layout.tsx:16` dựng app bar logo canh trái cao `h-appbar`; Figma `222:8983` đặt logo giữa trang kèm strap line. Khoá locale `wizard.tagline` đã có trong `vi/vendorOnboarding.json:12` nhưng không nơi nào dùng.
- `vendor-apply-page.tsx` vẽ tiến trình bằng `StepChain` (dãy badge ngăn bởi chevron); Figma vẽ vòng tròn đánh số nối bằng đường track, nhãn nằm dưới. Primitive `shared/ui/step-rail.tsx` đã port đúng hình thức đó và chưa chỗ nào dùng.
- Nội dung từng bước nằm trực tiếp trên nền trang; Figma `222:8986` bọc trong một surface trắng, bo góc, padding 32.

## Quyết định

Khung wizard đặt logo và strap line ở giữa đầu trang, không dùng app bar. Trang wizard dùng `StepRail` thay `StepChain`, và bọc nội dung mỗi bước trong một `Card` duy nhất mang `role="tabpanel"` cùng `id={stepPanelId(String(step))}` để khớp `aria-controls` của rail. Trang trạng thái hồ sơ đặt icon kết quả trong đĩa tròn tô màu theo trạng thái, và luôn có lối ra "Về trang chủ" trừ khi hồ sơ đã được duyệt. Khi chưa có hồ sơ nào, trang trạng thái chuyển thẳng về wizard, hoặc về `/vendor` nếu phiên đã gắn một gian hàng.

Lối vào và lối ra của luồng đi cùng thay đổi này:

- Header storefront: mục "Trở thành người bán" là link tới `/vendor/apply`, thay cho button rỗng. Nút "Kênh người bán" hiện cho người đã có gian hàng.
- `UserMenu` của app shell có thêm link "Về cửa hàng", và tự đóng khi bấm Esc, click ra ngoài hoặc đổi route.
- Empty state của `/vendor/products` có nút "Tạo sản phẩm", vì gian hàng vừa được duyệt đi thẳng vào màn rỗng này.

"Đã có gian hàng" trả lời bằng một selector duy nhất, `selectHasActiveVendor` trong `entities/session/store.ts`: phiên có `activeVendorId` hay không. Đây cũng là câu `RouteGuard` hỏi trước khi cho vào `/vendor`, nên header, sidebar, guard và trang trạng thái không thể lệch nhau.

## Vì sao

- App bar là vỏ của sản phẩm mà người dùng đã ở bên trong; wizard là cửa trước của một đơn đăng ký, người nộp chưa có gian hàng nào.
- `StepRail` mang đúng ba thứ Figma có mà `StepChain` không có: số thứ tự, đường nối chạy xuyên các nút, và nhãn dưới nút. Dùng lại primitive sẵn có, không viết mới (quy trình Figma §4).
- `Card` cho mỗi bước tạo cạnh cho biểu mẫu dài; thiếu nó, bước đang làm đọc như cả trang.
- Trạng thái `SUBMITTED` trước đây không render nút nào: lối thoát duy nhất là nút back của trình duyệt, và nó ném người dùng về chính wizard vừa rời.
- Cột `role` và `user.vendorId` không trả lời được "đã có gian hàng chưa": người vừa được duyệt vẫn mang `CUSTOMER` tới lần đăng nhập sau, còn một `VENDOR_ADMIN` không có membership ACTIVE thì bị `RouteGuard` đẩy khỏi `/vendor`. `ability.can('manage', 'Product')` là cái bẫy ở tầng type mà rule 07 §B2 đã nêu.

## Phương án đã loại và vì sao

| Phương án                                           | Vì sao loại                                                                                |
| :-------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| Thêm biến thể "numbered" cho `StepChain`            | `StepRail` đã tồn tại và đã đạt lint-ui; thêm biến thể tạo hai primitive cùng nhiệm vụ     |
| Bỏ `StickyFormBar`, đưa nút vào đáy Card như Figma  | Biểu mẫu bước 2 và bước 4 dài hơn một màn; nút Nộp nằm dưới nếp gấp là nút không ai bấm    |
| Sửa `OcopifyLogo` thành bố cục dọc cho khớp Figma   | Primitive dùng chung cho sidebar và header storefront; đổi bố cục của nó lan ra ngoài lane |
| Xét `isVendor` bằng `role` + `vendorId` + `ability` | Ba nguồn cho ba câu trả lời khác nhau; header hiện link tới trang mà guard sẽ từ chối      |

## Phạm vi ảnh hưởng

- File chạm: `apps/web/src/app/layouts/wizard-layout.tsx`, `apps/web/src/app/router.tsx`, `apps/web/src/features/vendor-onboarding/pages/vendor-apply-page.tsx`, `apps/web/src/features/vendor-onboarding/pages/application-status-page.tsx`, `apps/web/src/features/home/components/layout/storefront-header.tsx`, `apps/web/src/app/navigation/user-menu.tsx`, `apps/web/src/features/vendor-catalog/pages/vendor-products-page.tsx`, `apps/web/src/entities/session/store.ts` + `index.ts`, `apps/web/src/app/navigation/sidebar.tsx`, `apps/web/src/app/components/route-guard.tsx`
- Blast radius: `WizardLayout` chỉ phục vụ hai route `/vendor/apply` và `/vendor/apply/status`. `StepRail` trước đó chưa có nơi dùng, nên việc dùng nó không chạm màn nào khác. `StepChain` vẫn giữ nguyên cho trang trạng thái và các màn admin. `sidebar.tsx` và `route-guard.tsx` chỉ đổi biểu thức inline sang `selectHasActiveVendor`, hành vi giữ nguyên.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma

| Figma                                      | Dùng thay                                           | Vì sao                                                                         |
| :----------------------------------------- | :-------------------------------------------------- | :----------------------------------------------------------------------------- |
| Nút Quay lại / Tiếp tục nằm trong đáy Card | `StickyFormBar` dính đáy màn                        | Biểu mẫu dài hơn một màn, nút trong luồng cuộn rơi xuống dưới nếp gấp          |
| Logo: biểu tượng trên, chữ OCOPIFY dưới    | `OcopifyLogo size="lg"` (biểu tượng trái, chữ phải) | Primitive dùng chung; đổi bố cục của nó ảnh hưởng sidebar và storefront header |
| Không có nút "Lưu nháp"                    | Giữ nút Lưu nháp                                    | Hồ sơ lưu nháp là hành vi đã chốt của luồng, Figma chỉ vẽ trạng thái mặc định  |
| Thanh tiến trình 768×4 ở đầu frame         | Không dựng                                          | Trùng chức năng với `StepRail` ngay dưới nó                                    |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md`
- [x] `plan/HANDOFF.md`
- [x] `docs/ai/LANES.md`
- [x] Khác: DR này
