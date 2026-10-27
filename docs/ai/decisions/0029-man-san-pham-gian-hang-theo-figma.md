---
id: DR-0029
title: '`/vendor/products` về đúng ba khối của Figma: tab dạng pill có số đếm cùng hàng với nút đăng sản phẩm, hộp bộ lọc tách khỏi bảng, thêm cột Quy cách; cột Ảnh chờ một trường mới của hợp đồng'
status: Đã chốt
date: 2026-10-22
lane: vendor-catalog
author: UI Designer / Opus 5
scope: apps/web/src/shared/ui/tabs.tsx, apps/web/src/features/vendor-catalog/**, locales/{vi,en}/vendorCatalog.json
---

## Bối cảnh

Màn `/vendor/products` lệch nặng so với Figma `214:6604` (màn "Sản phẩm & Quản lý kho", node màn
`200:13909`). Figma chia `Main-Scroll` thành đúng ba khối: `Top-Action-Row` (tab dạng pill có số
đếm, nút "Đăng sản phẩm mới" ở cuối cùng hàng), `Filters-Box` (một card riêng mang ô tìm kiếm và
bộ lọc chứng nhận), `Products-Table-Wrapper` (card bảng chín cột). Code dựng tab gạch chân không
số đếm, nút nằm trên dải tiêu đề, bộ lọc nằm bên trong card bảng, và bảng thiếu cột `Quy cách`.

## Quyết định

**1. `Tabs` nhận thêm `variant` và `actions`.** `underline` giữ nguyên là mặc định cho mọi call
site cũ; `pill` là dải `rounded-pill` có viền, dùng khi dải tab **là** một hàng của bố cục chứ
không phải đường chia trong một card. `actions` là slot ở cuối hàng dải tab — chỗ của nút "Đăng
sản phẩm mới" trong `Top-Action-Row`.

**2. Nút "Đăng sản phẩm mới" chuyển từ dải tiêu đề xuống hàng tab.** Figma đặt `Header-Right` của
màn này chỉ gồm chuông và chip trạng thái; nút tạo thuộc `Top-Action-Row`. Một nút, một chỗ.

**3. Số đếm chỉ hiện ở hai tab mà máy chủ đã đếm trên toàn gian hàng** — `Đang bán`
(`stats.sellingSkuCount`) và `Hết hàng` (`stats.outOfStockCount`). `Chờ duyệt` và `Tạm ẩn` không có
số: `meta.stats` không mang hai con số đó, và đếm trên hai mươi dòng của trang hiện tại thì sai ở
mọi trang trừ trang cuối (`plan/02-vendor-catalog.md` §5.1).

**4. Bộ lọc ra khỏi bảng, thành card riêng.** `TableToolbar` và `FilterChips` nằm trong một `Card`
phía trên `DataTable`, đúng `Filters-Box`. Bảng giữ phần đầu của nó cho tiêu đề cột.

**5. Thêm cột `Quy cách`,** đọc `defaultVariant.packagingSpec`, và ô tên sản phẩm trả lại dòng phụ
cho `summary`. Trước đây dòng phụ in `packagingSpec ?? summary`, nên quy cách vừa nấp trong ô tên
vừa không có cột của mình.

**6. Cột `Ảnh` chưa dựng.** `VendorProductSummaryPageResponseDto` không mang ảnh, và
`findAllForVendor` không join `product_images`. Thêm ảnh là **đổi hợp đồng**, nên nó không nằm
trong DR này; xem "Câu còn ngỏ".

## Vì sao

**1.** Một dải tab gạch chân kéo đường kẻ ngang hết bề ngang, nên nút đặt cùng hàng sẽ ngồi trên
đường kẻ đó. Pill không có đường kẻ, nên hàng chứa được cả hai. Biến thể khai trong primitive, call
site không truyền class — rule 11 §B3.

**3.** Số đếm là lời hứa về toàn bộ gian hàng. Lấy số từ trang hiện tại là nói dối có thẩm mỹ.

**4.** `Filters-Box` của Figma có nền trắng và viền riêng, tách khỏi card bảng. Giữ bộ lọc bên
trong bảng làm hai nhóm điều khiển dính nhau, và người đọc không biết bộ lọc thuộc về bảng nào khi
màn có nhiều bảng về sau.

**5.** Một giá trị không nên vừa là dòng phụ vừa là cột. Cột `Quy cách` ẩn được (`priority: 2`), nên
màn hẹp vẫn gọn.

## Phương án đã loại và vì sao

| Phương án                                               | Vì sao loại                                                                      |
| :------------------------------------------------------ | :------------------------------------------------------------------------------- |
| Giữ tab gạch chân, chỉ thêm số đếm                      | Vẫn lệch `Top-Action-Row`: nút không đặt được cùng hàng                          |
| Truyền `className` pill từ call site                    | Rule 11 §B3: biến thể khai bằng `cva`/map trong primitive, không qua `className` |
| Đếm `Chờ duyệt` và `Tạm ẩn` từ `meta.total` của mỗi tab | Bốn request chỉ để in bốn con số, và ba trong bốn luôn lạc hậu một nhịp          |
| Đếm trên các dòng đang hiển thị                         | Sai ở mọi trang trừ trang cuối (`plan/02` §5.1)                                  |
| Giữ hai nút tạo (một ở dải tiêu đề, một ở hàng tab)     | Hai nút cùng một hành động trên một màn                                          |
| Bỏ `CatalogStatsBar` vì Figma không vẽ                  | Ba con số là yêu cầu của `plan/02` §5.1, không phải trang trí                    |
| Gọi chi tiết từng sản phẩm để lấy ảnh                   | N+1 request cho một cột hình                                                     |

## Câu còn ngỏ — cột `Ảnh`

Figma có cột `Ảnh` với thumbnail 48px bo 6px ở mỗi dòng. Dựng được thì cần đúng một trường mới trên
`VendorProductSummary`, ví dụ `primaryImage: { url, altText } | null`, kèm:

- một join `product_images` trong `ProductsRepository.findAllForVendor` (hoặc một truy vấn gom theo
  `productIds` như `findVariantsByProductIds` đang làm, để không N+1),
- `toVendorProductSummary` trong `product.mapper.ts`,
- `just contract` chạy lại (`openapi.json`, `generated.ts`).

Đây là thay đổi hợp đồng, nên theo rule 12 §D2 nó cần một DR riêng ở trạng thái `Đề xuất` và người
chủ phiên chốt. Chưa làm trong phiên này.

## Phạm vi ảnh hưởng

- `apps/web/src/shared/ui/tabs.tsx` — `variant`, `actions`; mặc định không đổi hành vi call site cũ.
- `apps/web/src/features/vendor-catalog/pages/vendor-products-page.tsx` — ba khối theo Figma.
- `apps/web/src/features/vendor-catalog/components/product-table-columns.tsx` — cột `packaging`.
- `locales/{vi,en}/vendorCatalog.json` — `columns.packaging`.
- `apps/web/test/vendor-catalog-list.test.tsx` — truy vấn tab đổi sang regex vì tên tab nay mang số
  đếm. Số đếm **nằm trong** tên khả truy cập, không `aria-hidden`: nó là thông tin, không phải trang trí.
- Có đổi hợp đồng API / schema không: **không**.

## Lệch Figma

| Figma                             | Dùng thay                     | Vì sao                                            |
| :-------------------------------- | :---------------------------- | :------------------------------------------------ |
| Số đếm ở cả bốn tab               | Chỉ `Đang bán` và `Hết hàng`  | `meta.stats` chỉ có hai con số đó                 |
| Cột `Ảnh`                         | Chưa dựng                     | Cần thêm trường vào hợp đồng — xem "Câu còn ngỏ"  |
| Bốn tab                           | Năm tab, `Tất cả` đứng đầu    | DR-0014: trạng thái rỗng thật phải phân biệt được |
| Không có dải ba thẻ số            | Giữ `CatalogStatsBar`         | `plan/02` §5.1                                    |
| Bề rộng cột cố định (100px, 60px) | Thang `width` của `DataTable` | Rule 11 §B3                                       |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không chạm: không thêm token; `Tabs` thêm biến thể, ghi ở DR này
- [x] `docs/ai/LANES.md`
- [x] Khác: `docs/ai/decisions/README.md`
