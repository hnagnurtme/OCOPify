---
id: DR-0014
title: Một route `/vendor/products` với bảng sửa tồn kho tại chỗ, hai panel chồng lên nhau, và tab thứ năm `Tất cả` làm mặc định
status: Đã chốt
date: 2026-10-17
lane: vendor-catalog
author: UI Designer / Opus 5
scope: apps/web/src/features/vendor-catalog/**, apps/web/src/lib/i18n/locales/{vi,en}/vendorCatalog.json, apps/web/src/lib/i18n/index.ts (bốn dòng), apps/web/src/app/router.tsx (một dòng)
---

## Bối cảnh

Pha B frontend của lane `vendor-catalog`. Backend đã bật 11 endpoint
(`apps/api/src/modules/products/vendor-products.controller.ts`), hợp đồng đã sinh trong
`packages/api-contract/src/generated.ts:894-1050`. Nghiệp vụ đã chốt ở
[DR-0012](0012-quyen-tren-san-pham-cua-gian-hang.md); lane này chỉ còn tầng hình thức.

Bốn node Figma đọc được qua MCP: `497:41783` (quản lý tồn kho nhanh, desktop), `497:41555`
(tạo sản phẩm), `497:42506` (quản lý chứng nhận OCOP), `659:45398` (mobile · Sản phẩm & Quản lý
kho). Cả bốn đều vẽ cho một kiến trúc nhiều route (`/vendor/products`, `/vendor/products/new`,
`/vendor/certifications`), trong khi `plan/02-vendor-catalog.md` §3 khoá lane này vào **đúng một**
route — `router.tsx` thuộc `ui-foundation` và `apps/web/test/nav-registry.test.tsx` khẳng định mọi
entry sidebar có route đăng ký, nên thêm route con là chạm file hội tụ. Phần lớn quyết định dưới
đây sinh ra từ chỗ lệch kiến trúc đó.

## Quyết định

**Một route, hai lớp nổi, năm tab, và một bộ nháp tồn kho sống trong RAM của trang.**

| #   | Quyết định                                                                                                                                                                                                    |
| :-- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | Mọi trạng thái màn hình nằm trên URL search params: `tab`, `page`, `q`, `sort`, `cert`, `product`, `form`. Không có state điều hướng nào trong `useState`                                                     |
| 2   | **Năm** tab, không phải bốn: `Tất cả` đứng đầu và là mặc định, rồi `Đang bán`, `Chờ duyệt`, `Tạm ẩn`, `Hết hàng` theo đúng thứ tự và nhãn của Figma `659:45398`                                               |
| 3   | Bốn tab sau ánh xạ thẳng sang query của backend: `selling → status=PUBLISHED`, `pending → status=PENDING_REVIEW`, `hidden → status=DRAFT`, `out-of-stock → stockState=OUT`. Tab `Tất cả` không gửi filter nào |
| 4   | `empty` chỉ dựng khi tab là `Tất cả`, không có `q` và không có `cert`. Mọi trường hợp còn lại không có dòng là `no-results`                                                                                   |
| 5   | Công tắc `Tạm hết hàng` là `CheckboxField`, không phải `role="switch"` tự dựng. Tích ô = biến thể mặc định `isActive: false`                                                                                  |
| 6   | Ô tồn kho là `NumberField` `min=0` có `<label>` ẩn mang tên sản phẩm; dòng đã sửa mang thêm chữ `Chưa lưu` chứ không chỉ đổi nền                                                                              |
| 7   | Bộ nháp tồn kho là `Map<variantId, draft>` trong `useState` của trang. Chân bảng hiện `StickyFormBar` với `Lưu {{count}} thay đổi` và `Hoàn tác`, chỉ khi có ít nhất một thay đổi                             |
| 8   | Lưu lô = `Promise.allSettled` n request `PATCH .../stock`. Dòng lỗi **giữ nguyên giá trị đã sửa** cộng lỗi tại chỗ; dòng thành công rời bộ nháp                                                               |
| 9   | Chi tiết sản phẩm là `SidePanel` mở bằng `?product=<uuid>`; form tạo/sửa là `SidePanel` thứ hai mở bằng `?form=new` hoặc `?form=<uuid>`. Đóng panel ghi URL bằng `replace`                                    |
| 10  | Form một cột, ba nhóm có tiêu đề (`1 Thông tin cơ bản`, `2 Chứng nhận OCOP`, `3 Quy cách & khối lượng`), không phải wizard bốn bước có `StepChain`                                                            |
| 11  | Khu vực ảnh và khu vực chứng nhận trong panel chi tiết **chỉ đọc**, kèm đúng một câu giải thích vì sao chưa mở. Không vùng kéo-thả, không nút chết                                                            |
| 12  | Trường bị khoá khi `PUBLISHED` được `disabled` kèm `hint` "Tạm ẩn sản phẩm trước khi sửa mục này", **và** bị loại khỏi payload gửi lên                                                                        |
| 13  | Cột `sortable` đúng năm field backend allow-list: `name`, `stockQuantity`, `priceMinor`, `updatedAt`, `createdAt`                                                                                             |
| 14  | `isFeatured` và `featuredSortOrder` chỉ in ra dưới dạng một dòng `DataList` khi đang bật; không bao giờ thành control                                                                                         |

## Vì sao

**Tab `Tất cả` (số 2 và số 4).** Figma vẽ bốn tab và tab đầu là `Đang bán`. Với bốn tab, một HTX
vừa tạo bản nháp đầu tiên mở trang ra và thấy một màn hình rỗng: sản phẩm của họ ở tab `Tạm ẩn`,
mà tab đó đang không được chọn. Tệ hơn, `DataTable` lúc đó không thể phân biệt `empty` với
`no-results` — mọi lần vào trang đều mang sẵn một filter, nên `empty` không bao giờ dựng được, và
`plan/02-vendor-catalog.md` §5.2 nói rõ hai trạng thái đó không được gộp. Tab `Tất cả` là cách rẻ
nhất để câu "Bạn chưa có sản phẩm nào" chỉ xuất hiện khi nó đúng.

**`CheckboxField` thay switch (số 5).** `plan/02-vendor-catalog.md` §9 nói thẳng; `shared/ui` không
có switch và primitive mới thuộc `ui-foundation`. Một `div` bấm được mang `role="switch"` dựng tại
chỗ là đúng thứ rule 11 §G3 chặn.

**Ô tồn kho có nhãn ẩn (số 6).** Hai mươi ô `<input type="number">` không nhãn trong một bảng là
hai mươi ô giống hệt nhau với trình đọc màn hình. `NumberField` sinh `id` và nối `aria-describedby`
sẵn, nên nhãn ẩn là một prop chứ không phải một lớp bọc mới.

**Bộ nháp trong RAM (số 7).** `plan/02-vendor-catalog.md` §7 cấm `localStorage` cho đúng bộ nháp
này: một con số tồn kho cũ nằm trong máy tính dùng chung ở trụ sở HTX, được restore ba ngày sau, là
một lần bán quá hàng.

**`allSettled` chứ không `all` (số 8).** DR-0012 Q14 đã chốt n request. `Promise.all` dừng ở lỗi
đầu tiên, tức một HTX sửa năm dòng mà dòng thứ ba sai thì mất cả năm. `allSettled` cho đúng hành vi
`plan` §5.3 mô tả: dòng lỗi giữ giá trị đã sửa, dòng khác vẫn lưu.

**Hai panel thay vì hai route (số 9).** Một route là ràng buộc, không phải lựa chọn — xem Bối cảnh.
Nhưng F5 giữa lúc sửa không được quay về đầu danh sách, và một chủ nhiệm HTX phải gửi được link
"sản phẩm này" cho cán bộ sàn, nên trạng thái panel nằm trên URL chứ không trong state. `replace`
khi đóng vì nếu `push` thì nút back của trình duyệt thành nút mở lại panel.

**Ba nhóm chứ không bốn bước (số 10).** Figma `497:41555` dựng wizard bốn bước, trong đó bước 4 là
`Xem lại` và bước 3 chứa khối `Vận chuyển lạnh`. Bỏ khối vận chuyển lạnh (Functional Spec mục 3
nguyên tắc 1) thì bước 3 còn đúng bảy ô quy cách; bỏ `Xem lại` thì còn ba nhóm. Một wizard ba bước
cho mười ba trường, đặt trong một panel rộng 28rem, bắt người dùng bấm `Tiếp` hai lần để thấy thứ
họ đã nhìn thấy nếu cuộn xuống. Ba nhóm có tiêu đề giữ nguyên thứ tự và nhóm trường của Figma mà
không giữ chi phí điều hướng.

**Khoá ở client chứ không chờ 409 (số 12).** Service đã chặn
(`vendor-products.service.ts:66,74-85,202-206,260-262`) và trả 409 kèm danh sách field. Để người
dùng gõ xong rồi mới biết là một vòng công vô ích; mà chỉ `disabled` thôi thì payload vẫn có thể
mang field cũ nếu form gửi nguyên state, nên hai việc phải đi cùng nhau.

## Phương án đã loại và vì sao

| Phương án                                     | Vì sao loại                                                                                                                     |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| Bốn tab đúng như Figma, mặc định `Đang bán`   | `empty` không bao giờ dựng được, và bản nháp đầu tiên của một HTX vô hình ngay lần mở trang đầu tiên                            |
| Auto-save từng ô tồn kho                      | Chủ nhiệm HTX sửa bằng điện thoại ngoài vườn, mạng chập chờn: mỗi ký tự một request là hai mươi request nửa chừng (`plan` §5.3) |
| Một endpoint batch cho cả lô                  | DR-0012 Q14 đã loại: phải thiết kế hình dạng lỗi theo từng phần tử cho tình huống mà Figma nói điển hình là hai dòng            |
| `Dialog` thay `SidePanel` cho chi tiết        | Dialog ở giữa đẩy bảng xuống dưới; panel dán mép phải giữ nguyên vị trí dòng vừa bấm, mà vị trí dòng chính là ngữ cảnh          |
| `StepChain` bốn bước cho form                 | Xem mục 10 ở trên: ba nhóm sau khi bỏ `Vận chuyển lạnh` và `Xem lại`                                                            |
| Tự dựng `role="switch"` cho `Tạm hết hàng`    | `plan` §9 cấm; primitive mới thuộc `ui-foundation`                                                                              |
| Đếm ba thẻ số trên 20 dòng của trang hiện tại | Trang 1 của 48 sản phẩm rồi in "48" là một con số sai; `meta.stats` đếm trên toàn gian hàng                                     |
| Vùng kéo-thả ảnh để "dựng sẵn cho sau này"    | `media` là bề mặt admin-only, không thuộc lane nào (DR-0012). Một vùng kéo-thả không ghi được là một lời hứa sai                |
| `Promise.all` cho lô tồn kho                  | Dừng ở lỗi đầu tiên, tức rollback cả lô — đúng thứ `plan` §5.3 cấm                                                              |

## Phạm vi ảnh hưởng

- File chạm: `apps/web/src/features/vendor-catalog/**` (mới, 16 file),
  `apps/web/src/lib/i18n/locales/{vi,en}/vendorCatalog.json` (mới),
  `apps/web/src/lib/i18n/index.ts` (đúng bốn dòng, DR-0012 Q15 cho phép),
  `apps/web/src/app/router.tsx` (đúng một dòng `element`),
  `apps/web/test/vendor-catalog-*.test.tsx` (mới).
- Blast radius: không. Lane chỉ **đọc** `shared/ui` và `lib/http/client`; không sửa primitive nào,
  không thêm token nào vào `@theme`, không thêm biến thể `cva` nào. `features/products`
  (storefront) không bị chạm — cache của nó dùng key riêng.
- Có đổi hợp đồng API / schema không: **không**. Mọi kiểu response lấy từ `@repo/api-contract`.
  Một thiếu sót của hợp đồng từng chặn trường `Tỉnh xuất xứ` của form tạo; việc đó tách ra
  [DR-0015](0015-provincesummary-thieu-id.md), đã chốt và đã thi công ở lane `contract` cùng ngày,
  nên trường đó nay là một `Select` bình thường.

## Lệch Figma (nếu có)

| Figma                                                                                                                             | Dùng thay                                                                      | Vì sao                                                                                                      |
| :-------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------- |
| Bốn tab, mặc định `Đang bán (15)`                                                                                                 | Năm tab, mặc định `Tất cả`                                                     | `empty` và `no-results` phải phân biệt được; bản nháp đầu tiên không được vô hình                           |
| Công tắc tròn `Đang bật / Đang tắt` cột `TẠM HẾT HÀNG`                                                                            | `CheckboxField`                                                                | `plan` §9; `shared/ui` không có switch, primitive mới thuộc `ui-foundation`                                 |
| Nút `Nhập file` trong toolbar tồn kho                                                                                             | Bỏ hẳn                                                                         | Nhập Excel tồn kho không có trong backlog MVP (`plan` §11)                                                  |
| Chip `Đã đồng bộ lúc 10:24`                                                                                                       | `Cập nhật lần cuối <thời gian>` từ `updatedAt` thật                            | Hàm ý một cơ chế đồng bộ nền chưa tồn tại (`plan` §11)                                                      |
| Khối `Vận chuyển lạnh`, checkbox chuỗi lạnh 2–8°C, upload nhật ký nhiệt độ                                                        | Bỏ hẳn                                                                         | Functional Spec mục 3 nguyên tắc 1 chặn hàng tươi sống khỏi MVP                                             |
| Wizard bốn bước `1 Thông tin cơ bản / 2 OCOP & pháp lý / 3 Quy cách & vận chuyển / 4 Xem lại`                                     | Ba nhóm có tiêu đề trong một panel cuộn                                        | Sau khi bỏ `Vận chuyển lạnh` và `Xem lại` còn ba nhóm; wizard ba bước cho mười ba trường là hai cú bấm thừa |
| Thẻ `Tiến độ hoàn thiện` đếm `3/4 mục hợp lệ · Còn 1 lỗi chặn`                                                                    | Lỗi hiện tại chỗ từng trường + một `Alert` tổng khi submit hỏng                | Bộ đếm đó đếm bốn bước, mà bước thứ tư đã bỏ                                                                |
| Trường `Thương hiệu *` trong bước 1                                                                                               | Bỏ                                                                             | Không có field tương ứng trong `CreateProductDto`; thêm là đổi hợp đồng (rule 12 §D2)                       |
| Trường `Ngành hàng: Thực phẩm tươi sống`, ví dụ `Sữa chua nếp cẩm Ba Vì`, `Hạn sử dụng 07 ngày`                                   | Danh mục thật từ `/api/v1/categories`                                          | Ví dụ trong Figma là một mặt hàng MVP không cho đăng                                                        |
| Ký tự `☆` và `★` viết thẳng vào text (`☆ OCOP 5 ★`)                                                                               | Icon `Star` của `lucide-react` + `text-ocop-star`                              | `lint-ui` C4 chặn glyph dùng làm icon                                                                       |
| Số đệm 0 (`48`, `05`, `03`, `08`, `02`, `01`, `06 sản phẩm`)                                                                      | `Intl.NumberFormat`                                                            | Đệm 0 là quyết định định dạng của người vẽ, không phải dữ liệu                                              |
| Giá viết lẫn `350.000đ` và `168.000₫`                                                                                             | `Intl.NumberFormat(lang, { style: 'currency', currency: 'VND' })`              | Một cách viết, và để `Intl` quyết (`plan` §10)                                                              |
| Thanh trạng thái iOS `9:41` trong frame mobile                                                                                    | Bỏ hẳn                                                                         | Khung chụp của Figma                                                                                        |
| Footer `© 2026 OCOPify …` lặp trong từng frame                                                                                    | Layout dùng chung đã có                                                        | `StorefrontFooter` của `shared/ui`                                                                          |
| Sidebar bảy mục `Thiết lập ưu đãi`, `Chăm sóc khách hàng`, `Hồ sơ sao & ATTP`                                                     | Không chạm                                                                     | `nav.ts` đã chốt registry (DR-0007)                                                                         |
| Màn `Quản lý chứng nhận OCOP` (`497:42506`) đứng riêng: bốn thẻ số, bảng chứng nhận, form gia hạn ba bước, lịch cảnh báo 90/60/30 | Một dải `Alert` ở đầu `/vendor/products` + khối chứng nhận chỉ đọc trong panel | Lane có đúng một route; nộp hồ sơ gia hạn cần `media`, không thuộc lane nào                                 |
| Bảng màu slate, radius `12px`, cỡ chữ `11/12/20px`, `drop-shadow`, khoảng cách tuyệt đối                                          | Token của `@theme` theo bảng quy đổi `docs/ai/03-figma-ui-workflow.md` §2      | `lint-ui` chặn; `@theme` là nguồn duy nhất                                                                  |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — **không sửa**: lane không thêm primitive, không thêm
      biến thể `cva`, không thêm token. Bảng §E2 và thang token §A/§B giữ nguyên
- [x] `plan/02-vendor-catalog.md` — §5.5 nói "bước 3 không dựng" đã lỗi thời sau DR-0012 Q13; DR
      này dựng bảy cột quy cách
- [x] `docs/ai/LANES.md` — dòng lane `vendor-catalog`, và câu hỏi Q20 (đã chốt)
- [x] `docs/ai/decisions/README.md` — hai dòng cho DR-0014 và DR-0015
- [x] Khác: [DR-0015](0015-provincesummary-thieu-id.md), đã chốt — trường `Tỉnh xuất xứ` chạy thật
