---
id: DR-0033
title: 'Màn đăng/sửa sản phẩm dựng đúng sáu nhóm của Figma `737:29934`; ô bắt buộc mang dấu `*`, mô tả có bộ đếm ký tự, và khoá khi đã phát hành được nói thành câu thay vì chỉ làm xám ô'
status: Đã chốt
date: 2026-10-23
lane: vendor-catalog
author: UI Designer / Opus 5
scope: apps/web/src/features/vendor-catalog/{pages/vendor-product-form-page.tsx,components/{product-form-sections.tsx,certification-card.tsx,product-detail-panel.tsx},hooks/use-product-form.ts}, apps/web/src/shared/ui/{label.tsx,input.tsx,select.tsx,textarea.tsx,number-field.tsx}, locales/{vi,en}/vendorCatalog.json
---

## Bối cảnh

`/vendor/products/new` và `/vendor/products/:id/edit` dùng chung một trang (DR-0032) nhưng mới dựng
theo plan, chưa theo node Figma `737:29934`. Figma chia thân trang thành sáu nhóm — Thông tin cơ
bản, Hình ảnh sản phẩm, Chứng nhận OCOP & ATTP, Giá bán & tồn kho, Thông tin vận chuyển, Mô tả sản
phẩm — mỗi ô bắt buộc mang dấu `*`, ô mô tả có bộ đếm ký tự, và đầu trang có hàng giới thiệu kèm
nhãn trạng thái và nút `Xem trước`.

## Quyết định

**1. Sáu nhóm, đúng thứ tự Figma.** Thêm hai nhóm mới: `Hình ảnh sản phẩm` (album chỉ đọc, ô đầu
tiên gắn nhãn `Ảnh bìa`) và `Chứng nhận OCOP & an toàn thực phẩm` (thẻ chứng nhận chỉ đọc, xem
DR-0034). `Quy cách đóng gói` chuyển từ nhóm vận chuyển sang nhóm cơ bản như Figma đặt.

**2. Dấu `*` khai ở primitive, không viết tay ở call site.** `Label` nhận `isRequired`;
`Input`, `Select`, `Textarea`, `NumberField` chuyển cờ đó xuống nhãn và đặt `aria-required` trên ô
nhập. Dấu sao nằm **ngoài** phần tử `<label>` và `aria-hidden`.

**3. `Input`, `Select`, `Textarea` nhận thêm `hint`** — một dòng mô tả dưới ô, nối bằng
`aria-describedby`, giống `NumberField` đã có. Bộ đếm `{{count}}/5.000 ký tự` của ô mô tả chính là
`hint` của ô đó.

**4. Hàng giới thiệu và nút `Xem trước`.** Dải tiêu đề của `PageShell` giữ breadcrumb và tên màn
(`Sản phẩm & Quản lý kho`); tên của biểu mẫu, nhãn trạng thái và câu dẫn nằm ở hàng giới thiệu
trong thân trang. `Xem trước` chỉ hiện khi sản phẩm đã phát hành, mở `/products/:slug` ở tab mới.

**5. Checklist đọc đúng năm mục Figma liệt kê**, trong đó hai mục đọc từ sản phẩm chứ không từ ô
nhập: đã có ảnh bìa, và chứng nhận còn hiệu lực.

**6. Khoá khi đã phát hành được nói thành câu.** Nhóm `Thông tin vận chuyển` hiện một dòng giải
thích khi sản phẩm đang bán, và `Mã SKU` cùng `Quy cách đóng gói` mang cùng câu đó làm `hint`. Máy
chủ từ chối mười trường này bằng 409 (`PUBLISHED_LOCKED_VARIANT_FIELDS`), nên ô xám mà không nói lý
do là màn hình giấu luật.

## Vì sao

- **Một ô xám không nói được vì sao nó xám.** Người bán mở màn sửa để đổi khối lượng kiện hàng và
  thấy cả nhóm không gõ được; câu "Tạm ẩn sản phẩm trước khi sửa mục này" là đường đi tiếp, ô xám
  im lặng thì không.
- **Dấu `*` nằm ngoài `<label>`** vì nếu nằm trong, tên khả truy cập của ô thành `Tên sản phẩm *` —
  cả trình đọc màn hình lẫn mọi `getByLabelText` đều phải đọc kèm dấu sao.
- **Album và chứng nhận chỉ đọc** vì `PUT .../images` và `POST .../product-certifications` không
  mở trên bề mặt gian hàng (DR-0012 Q18). Vẽ ô tải ảnh không tải được là hứa một tính năng không có.
- **`Xem trước` chỉ cho sản phẩm đã phát hành** vì bản nháp chưa có trang công khai; nút dẫn tới 404
  tệ hơn là không có nút.

## Phương án đã loại và vì sao

| Phương án                                               | Vì sao loại                                                                      |
| :------------------------------------------------------ | :------------------------------------------------------------------------------- |
| Dựng ô tải ảnh và biểu mẫu khai chứng nhận như Figma vẽ | Hai endpoint đó chưa mở cho gian hàng (DR-0012 Q18)                              |
| Thêm ô `Giá niêm yết` như Figma                         | `product_variants` không có cột giá gạch ngang; thêm là đổi schema, cần DR riêng |
| Thêm radio "Sau khi được duyệt: mở bán ngay / tạm ẩn"   | API không nhận lựa chọn này; một radio không đi đâu là một lời hứa suông         |
| Thêm ô `Thương hiệu / Hợp tác xã`                       | Gian hàng là chủ sở hữu sản phẩm, không phải một ô người bán tự gõ               |
| Viết `*` thẳng vào chuỗi nhãn ở từng call site          | Dấu sao lọt vào tên khả truy cập và vào mọi truy vấn test                        |
| Giữ `Đường dẫn` ẩn đi cho giống Figma                   | `slug` là trường bắt buộc của `CreateProductSchema`                              |

## Phạm vi ảnh hưởng

- `shared/ui`: `Label` (`isRequired`), `Input`/`Select`/`Textarea` (`hint`, `isRequired`),
  `NumberField` (`isRequired`). Đều là thuộc tính thêm, mặc định không đổi hành vi call site cũ.
- `vendor-catalog`: trang biểu mẫu, bộ nhóm trường, thẻ chứng nhận mới, panel chi tiết dùng lại thẻ
  đó, `useProductForm` trả thêm `product`.
- Test: `vendor-product-form-page.test.tsx` đổi mục checklist được tick (mục đầu nay đòi đủ tên,
  ngành hàng, tỉnh, SKU và tên quy cách).
- Có đổi hợp đồng API / schema không: **không** (trường `documentUrl` thuộc DR-0034).

## Lệch Figma

| Figma                                                   | Dùng thay                        | Vì sao                                                |
| :------------------------------------------------------ | :------------------------------- | :---------------------------------------------------- |
| Ô tải ảnh, kéo thả thứ tự, `3/9 ảnh`                    | Album chỉ đọc kèm câu giải thích | `PUT .../images` chưa mở cho gian hàng                |
| Biểu mẫu khai chứng nhận                                | Thẻ chứng nhận chỉ đọc (DR-0034) | Khai chứng nhận đi qua sàn, không qua gian hàng       |
| `Giá niêm yết`, `Kho lấy hàng`, ngưỡng cảnh báo tồn kho | Không dựng                       | Không có cột tương ứng trong hợp đồng                 |
| Trình soạn thảo có thanh định dạng                      | `Textarea` kèm bộ đếm ký tự      | Rich text là một primitive mới và một trường HTML mới |
| Cột trái 648px, cột phải 300px                          | Lưới 2:1 từ `xl`                 | Rule 11 §B3: không đặt bề rộng cố định ở call site    |

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không thêm token; thuộc tính mới ghi ở DR này
- [x] `docs/ai/decisions/README.md`
