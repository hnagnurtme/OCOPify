---
id: DR-0027
title: 'Mọi màn của section Vendor đều có node id thật; bề mặt vendor lệch Figma vì được dựng từ plan thay vì từ node, không phải vì tool Figma thiếu dữ liệu'
status: Đã chốt
date: 2026-10-22
lane: vendor-ops
author: Observer / Opus 5
scope: docs/ai/03-figma-ui-workflow.md, apps/web/src/features/vendor-{dashboard,ops,catalog}/**, apps/web/src/app/{router.tsx,navigation/nav.ts}
---

## Bối cảnh

Người chủ phiên hỏi vì sao trang vendor lệch Figma. `docs/ai/03-figma-ui-workflow.md` §Bước 2 ghi
rằng sáu màn desktop của section `Vendor` (`61:4211`) **chưa xác định được node id**, rằng
`get_figma_data` đặt tên phần tử con bằng id tổng hợp dạng `EL-39018b3f`, và khuyên các lane sau
neo vào Figma bằng chuỗi văn bản nguyên văn. Đợt bốn ([DR-0026](0026-be-mat-thi-cong-dot-bon.md))
thi công năm màn `features/vendor-ops/**` theo `plan/06` và `plan/07`, và bảng "Lệch Figma" của
DR đó chỉ có bốn dòng — cả bốn đều là nội dung, không dòng nào là bố cục.

## Quyết định

**1. Khẳng định "node id chưa xác định" là sai, và bị gỡ khỏi `03-figma-ui-workflow.md`.**
`mcp__figma__get_figma_data` trên `61:4211` trả node id thật cho **từng** màn hình. `EL-xxxxxxxx`
không thay thế node id: đó là khoá khử trùng lặp cho subtree lặp lại — sidebar, footer, header — mà
response gom vào khối `ELEMENTS` để khỏi in lại chín lần. Mọi frame cấp màn hình vẫn mang id dạng
`200:15169`. Gọi lại từng node con với `depth` 2–3 là lấy được text và bố cục.

**2. Bảng node của section `Vendor` trong `03-figma-ui-workflow.md` nay đủ 28 màn**, gồm cả chín
frame cùng tên `Dashboard - Vendor` đã phân biệt được bằng tiêu đề trong `Header-Left`.

**3. Nguyên nhân lệch được ghi là lệch quy trình, không phải lệch công cụ.** Bề mặt vendor được
dựng từ văn bản plan, nên Bước 3 (lọc giữ/bỏ) và Bước 5 (ghi mọi lệch Figma vào DR) của
`03-figma-ui-workflow.md` chạy trên một nguồn không có bố cục. Không có bước nào sai; thiếu đúng
một thứ là node.

**4. DR này không sửa code.** Nó chốt bản đồ node và liệt kê lệch đã đo, để lane sau dựng lại.

## Vì sao

Ghi "tool không trả node id" làm mọi lượt sau bỏ qua Figma một cách hợp lệ: người đọc docs không có
lý do gọi lại tool. Một câu sai trong docs quy trình đắt hơn một màn hình dựng sai, vì nó nhân lên
theo số lane.

Bằng chứng ngược lại khẳng định cũ, đo trong phiên 2026-10-22:

- `get_figma_data(61:4211, depth 4)` trả 123.625 ký tự, trong đó khối `NODES` liệt kê 28 frame cấp
  màn hình, mỗi frame một id thật.
- `get_figma_data(221:8446, depth 3)` trả nguyên văn `text="Hồ sơ pháp lý, OCOP & ATTP"`,
  `text="Cửa hàng Hoạt động"`, cùng padding, fill và stroke của `Header`.
- Chín frame `Dashboard - Vendor` phân biệt được bằng `Header-Left`; ba frame cùng tiêu đề
  `Chăm sóc khách hàng & Phản hồi` phân biệt tiếp bằng tab đang bật trong `Tabs-Row`.

## Bản đồ node của section `Vendor` — `61:4211`

| Màn                                         | Node        | Header      | Ghi chú                  |
| :------------------------------------------ | :---------- | :---------- | :----------------------- |
| Tổng quan doanh nghiệp                      | `13:2058`   | `200:13301` |                          |
| Quản lý đơn hàng                            | `200:13594` | `200:15484` |                          |
| Sản phẩm & Quản lý kho                      | `200:13909` | `214:6590`  |                          |
| Quản lý Doanh số & Đối soát                 | `200:14224` | `221:8545`  |                          |
| Thiết lập Ưu đãi & Mã giảm giá              | `200:14539` | `221:7664`  |                          |
| Chăm sóc khách hàng — tab Đánh giá sản phẩm | `200:14854` | `221:7759`  | `Main-Scroll` `221:7773` |
| Chăm sóc khách hàng — tab Khiếu nại hỗ trợ  | `221:7836`  | `221:7840`  | `Main-Scroll` `221:7854` |
| Chăm sóc khách hàng — tab Vé hoàn & RTO     | `221:8081`  | `221:8085`  | `Main-Scroll` `221:8402` |
| Hồ sơ pháp lý, OCOP & ATTP                  | `200:15169` | `221:8446`  | `Main-Scroll` `221:8460` |
| Tạo sản phẩm                                | `497:41555` |             |                          |
| Quản lý tồn kho nhanh                       | `497:41783` |             |                          |
| Chi tiết đơn hàng                           | `497:42015` |             |                          |
| Thiết lập cửa hàng                          | `497:42257` |             |                          |
| Quản lý chứng nhận OCOP                     | `497:42506` |             |                          |
| Đăng sản phẩm mới                           | `737:29934` |             |                          |

Mobile, 390px, mỗi màn có `Thanh ứng dụng` trên và `Điều hướng ứng dụng` dưới:

| Màn                                 | Node        |
| :---------------------------------- | :---------- |
| Tổng quan doanh nghiệp              | `659:45784` |
| Quản lý đơn hàng                    | `659:45616` |
| Sản phẩm & Quản lý kho              | `659:45398` |
| Doanh số & Đối soát                 | `659:45131` |
| Ưu đãi & Mã giảm giá                | `659:44984` |
| Chăm sóc khách hàng — Đánh giá      | `659:44896` |
| Chăm sóc khách hàng — Khiếu nại     | `659:44829` |
| Chăm sóc khách hàng — Hoàn hàng RTO | `659:44752` |
| Hồ sơ pháp lý, OCOP & ATTP          | `659:44620` |
| Tạo sản phẩm mới                    | `659:44431` |
| Quản lý tồn kho nhanh               | `659:44262` |
| Chi tiết đơn hàng                   | `659:44061` |
| Thiết lập cửa hàng                  | `659:43855` |
| Quản lý chứng nhận OCOP             | `659:43661` |

Khung dùng chung của mọi màn desktop:

| Phần                | Figma                                                                            |
| :------------------ | :------------------------------------------------------------------------------- |
| `Workspace`         | row, fill ngang                                                                  |
| `Vendor navigation` | column cố định 256px, nền `#FFFFFF`, shadow `1px 0 8px rgba(0,0,0,0.03)`         |
| `Page header`       | row, cao 76px, padding 14px 24px, nền trắng, border dưới `#E2E8F0`               |
| `Header-Left`       | column gap 4px: breadcrumb 12px (`Kênh Người Bán / <màn>`) rồi tiêu đề bold 20px |
| `Header-Right`      | row gap 16px: chuông trong nền `#F7F9F8` bo tròn, chip `Cửa hàng Hoạt động`      |
| `Page content`      | column, padding 24px, gap 20px                                                   |
| `Vendor footer`     | padding 24px 32px, border trên `#E2E8F0`                                         |

## Lệch đã đo giữa code hiện tại và Figma

| Figma                                                                                                    | Code hiện tại                                                                                                                                                              |
| :------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Page header` là dải trắng cố định 76px, có border dưới, nằm ngoài vùng cuộn                             | `PageHeader` nằm trong vùng cuộn của `main`, không nền, không border — tiêu đề cuộn khuất                                                                                  |
| Breadcrumb `Kênh Người Bán / <màn>` trong `Header-Left`                                                  | Không có breadcrumb trên màn vendor                                                                                                                                        |
| Chip `Cửa hàng Hoạt động` trong `Header-Right`                                                           | Không có                                                                                                                                                                   |
| `Page content` padding 24px, gap 20px, một khuôn duy nhất                                                | Mỗi trang tự bọc: `div p-6` (`vendor-dashboard-page.tsx:19`), `div p-4 sm:p-6` (`vendor-certifications-page.tsx:98`). `PageShell` có sẵn nhưng không trang vendor nào dùng |
| Hồ sơ pháp lý `221:8460`: `Renewal-Alert`, `Certificates-Grid` row 2 cột, `Upload-and-History` row 2 cột | `vendor-certifications-page.tsx:137` một cột `Card` full width; không vùng upload, không lịch sử                                                                           |
| Tổng quan doanh nghiệp `13:2058` đầy đủ số liệu                                                          | `vendor-dashboard-page.tsx:27` `EmptyState` + `comingSoon`, cả trang 30 dòng                                                                                               |
| Chăm sóc khách hàng là **một** màn ba tab (`Tabs-Row` 221:7774) với `CS-Split-Layout`                    | `/vendor/reviews` chỉ có đánh giá; khiếu nại và RTO không có màn                                                                                                           |
| 13 frame mobile có `Điều hướng ứng dụng` ở đáy                                                           | Mobile dùng drawer sidebar, không có thanh điều hướng đáy                                                                                                                  |

Một lỗi kèm, không thuộc tầng hình thức: `nav.ts:117` có entry `/vendor/orders` nhưng `router.tsx`
không khai route nào cho đường đó, nên catch-all `<Route path="*">` đá người bấm về `/`. Đúng lớp
lỗi mà [DR-0007](0007-bon-entry-sidebar-chua-co-route.md) đã xử một lần.

Lệch font `Be Vietnam Pro` → Inter đã chốt ở `03-figma-ui-workflow.md` §4, không phải nguyên nhân.
685 vi phạm `lint-ui` còn lại đến từ merge #32, là việc riêng.

## Phương án đã loại và vì sao

| Phương án                                                      | Vì sao loại                                                                                                   |
| :------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| Giữ nguyên câu "node id chưa xác định", chỉ thêm bảng node mới | Để lại một câu sai trong docs quy trình; lượt đọc sau vẫn có lý do bỏ qua Figma                               |
| Dùng `get_metadata` để lấy node id như §Bước 2 cũ khuyên       | Không cần: `get_figma_data` đã trả id thật. `get_metadata` rẻ hơn khi chỉ cần cấu trúc, không phải khi cần id |
| Neo Figma bằng chuỗi văn bản (`TRASUOI15`, `Vé hoàn & RTO`)    | Chuỗi đổi theo bản nháp design; node id thì không                                                             |
| Sửa luôn code trong DR này                                     | Người chủ phiên chọn phạm vi "chỉ sửa docs + node id map"                                                     |

## Phạm vi ảnh hưởng

- File chạm: `docs/ai/03-figma-ui-workflow.md`, `docs/ai/decisions/README.md`, `docs/ai/LANES.md`.
- Blast radius: không chạm code sản phẩm, không đổi hành vi.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma

Không thêm lệch mới. DR này liệt kê lệch đã có ở bảng trên để lane sau xử.

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không chạm: không thêm primitive, không thêm token
- [ ] `plan/HANDOFF.md` — không chạm trong phiên này
- [x] `docs/ai/LANES.md`
- [x] Khác: `docs/ai/03-figma-ui-workflow.md` §Bước 2
