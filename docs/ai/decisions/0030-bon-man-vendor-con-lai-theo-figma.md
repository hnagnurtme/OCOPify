---
id: DR-0030
title: 'Bốn màn vendor còn lại về đúng bố cục Figma: `Thiết lập cửa hàng` hai cột có cột tóm tắt, dải số liệu chứng nhận, hộp cơ chế voucher, và `Đăng sản phẩm mới` thành một trang thật'
status: Đã chốt
date: 2026-10-22
lane: vendor-ops + vendor-catalog
author: UI Designer / Opus 5
scope: apps/web/src/features/vendor-ops/**, apps/web/src/features/vendor-catalog/**, apps/web/src/app/router.tsx, locales/{vi,en}/{vendorOps,vendorCatalog}.json
---

## Bối cảnh

[DR-0028](0028-vo-trang-vendor-va-man-ho-so-theo-figma.md) và
[DR-0029](0029-man-san-pham-gian-hang-theo-figma.md) đã dựng lại vỏ trang vendor, màn
`Hồ sơ pháp lý, OCOP & ATTP` (`200:15169`) và màn `Sản phẩm & Quản lý kho` (`200:13909`) theo
node Figma. Người chủ phiên giao tiếp sáu node, trong đó bốn node còn lại chưa ai dựng theo
bố cục:

| Node        | Màn                            | Trạng thái trước DR này                                        |
| :---------- | :----------------------------- | :------------------------------------------------------------- |
| `200:14539` | Thiết lập Ưu đãi & Mã giảm giá | Bảng tám cột đã đúng; thiếu hộp cơ chế voucher và tiêu đề card |
| `497:42257` | Thiết lập cửa hàng             | Một cột, bốn `Card` không mô tả, không cột tóm tắt             |
| `497:42506` | Quản lý chứng nhận OCOP        | Không có dải số liệu; phần còn lại trùng `200:15169`           |
| `737:29934` | Đăng sản phẩm mới              | Là `SidePanel` trượt từ cạnh phải, không phải một trang        |

## Quyết định

**1. `Thiết lập cửa hàng` về bố cục hai cột của `497:42327`.** Cột trái là các `Card` biểu mẫu,
mỗi card có tiêu đề **và** một dòng mô tả như `Section heading` của Figma vẽ; cột phải rộng
300px từ `xl` mang hai card tóm tắt: `Mức độ hoàn thiện` và `Lưu ý bảo mật`. Dưới `xl` cột tóm
tắt xuống dưới cùng, vì 300px cố định cạnh một biểu mẫu trên màn 1024px còn lại chưa đủ chỗ cho
một nhãn tiếng Việt không xuống dòng ba lần.

**2. Dải tab bốn mục của `497:42313` không dựng.** Figma vẽ `Thông tin cửa hàng`,
`Vận hành & lấy hàng`, `Thanh toán`, `Bảo mật`. Hợp đồng chỉ có trường cho tab thứ nhất
(`UpdateVendorSelfProfileDto`: tên hiển thị, hotline, mô tả, bốn trường địa chỉ, logo, ảnh bìa).
Ba tab còn lại sẽ là ba khung rỗng, và một dải tab chỉ còn một tab là nhiễu chứ không phải
điều hướng.

**3. `Mức độ hoàn thiện` đếm bốn nhóm có thật trong hồ sơ,** không phải bốn nhóm Figma vẽ.
Nhóm: nhận diện (tên hiển thị + logo), mô tả, địa chỉ kho (tỉnh + phường + địa chỉ chi tiết),
hotline. Figma có nhóm thứ tư `Tài khoản ngân hàng` ở trạng thái `clock-3`; không có endpoint
nào đọc hay ghi tài khoản ngân hàng sau khi hồ sơ được duyệt, nên nhóm đó bị bỏ.

**4. Vòng tròn tiến độ 64px của `497:42474` vẽ tại chỗ bằng `conic-gradient`.** Hình thức theo
đúng node, nhưng không thêm primitive vòng tròn vào `shared/ui` cho một chỗ dùng duy nhất; phần
trăm in trong lòng vòng tròn, số nhóm đã xong in bên cạnh.

**4b. Thẻ `Nhận diện cửa hàng` theo đúng `497:42333`:** logo 80px nằm cạnh tên cửa hàng kèm
nhãn `Đã xác minh`, dòng quy cách ảnh rồi nút `Thay logo`; dưới đường kẻ là `Tên hiển thị`,
`Mô tả cửa hàng`, rồi hàng hai cột `Mã số thuế` + `Mã cửa hàng` ở dạng ô chỉ đọc (`497:42354`).
Hai mã đó rời khỏi thẻ `Hồ sơ pháp lý` để không in hai lần. Các hàng hai cột của `497:42386` và
`497:42400` cũng dựng theo node: tỉnh + phường một hàng, hotline rộng nửa hàng.

**5. Màn `Quản lý chứng nhận OCOP` (`497:42506`) **không** nhận route riêng.** Nó và
`Hồ sơ pháp lý, OCOP & ATTP` (`200:15169`) là hai bản vẽ của **một** bề mặt: sidebar chỉ có một
entry `/vendor/certifications`, và hai route cùng liệt kê một danh sách chứng nhận là hai chỗ
để lệch nhau. Phần duy nhất của `497:42506` chưa có ở `200:15169` — dải `Certificate metrics`
(`497:42567`) — được thêm vào trang hiện có, ngay dưới cảnh báo gia hạn.

**6. Dải số liệu chứng nhận có hai ô, không bốn.** `Hồ sơ chứng nhận` đọc `meta.total` và
`Cần gia hạn` đọc `meta.expiringSoonCount`; cả hai là con số máy chủ đếm trên **toàn** gian
hàng. `Đang hiệu lực` và `Đã hết hạn` chỉ đếm được trên hai mươi dòng của trang hiện tại, tức
sai ở mọi trang trừ trang cuối — đúng lỗi [DR-0029](0029-man-san-pham-gian-hang-theo-figma.md)
§3 đã chặn một lần. Ô `Sản phẩm bị ẩn` cần số sản phẩm bị ẩn vì chứng nhận hết hiệu lực; không
trường nào trong hợp đồng trả con số đó, và đếm sai trên màn tuân thủ thì tệ hơn là không đếm.

**7. Màn ưu đãi nhận hộp `Rules-Box` (`221:7688`) và tiêu đề card `221:7696`.** Hộp giải thích
hai nguồn kinh phí voucher là nội dung Figma viết ra, không phải dữ liệu máy chủ, nên nó là
hai dòng trong locale.

**8. `Đăng sản phẩm mới` thành trang thật tại `/vendor/products/new` và
`/vendor/products/:productId/edit`.** Figma `737:29934` vẽ một trang đầy đủ có liên kết quay
lại, dải tiêu đề riêng, bố cục hai cột và dải hành động ở đáy — không phải một tấm trượt.
`ProductFormPanel` vẫn còn và vẫn dùng được, vì cả hai nay gọi chung
`useProductFormController` (trạng thái form, mutation, ý định `save`/`submit`) và
`ProductFormFields` (mười bảy trường, quy tắc khoá khi đã phát hành). Một nguồn cho luật, hai
cái vỏ.

**9. Cột phải của trang đăng sản phẩm mang `Kiểm tra trước khi đăng` chạy trên giá trị form
đang gõ** — `watch()` của `react-hook-form` — nên thanh tiến độ không nói dối khi người dùng
mới điền nửa biểu mẫu.

## Vì sao

Ba quyết định bỏ bớt (2, 3, 6) đều cùng một lý do: Figma là nguồn **hình thức**, không phải
nguồn nghiệp vụ (rule 12 §B1). Một ô số liệu không có nguồn dữ liệu chỉ có hai kết cục — hoặc
in số bịa, hoặc in `—` mãi mãi — và cả hai đều đắt hơn việc không vẽ ô đó.

Quyết định 5 chống nhân đôi bề mặt. Quyết định 8 nhân đôi **vỏ** chứ không nhân đôi **luật**:
luật khoá trường khi sản phẩm đã phát hành là thứ sinh ra lỗi 409 nếu hai bản sao lệch nhau,
nên nó nằm đúng một chỗ.

## Lệch Figma

| Figma                                                                                    | Code                                                                  | Vì sao                                                                                            |
| :--------------------------------------------------------------------------------------- | :-------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------ |
| `497:42313` dải bốn tab thiết lập                                                        | Không dựng                                                            | Ba tab không có trường nào trong hợp đồng                                                         |
| `497:42421` card `Thay đổi tài khoản ngân hàng` + `497:42444` khối OTP                   | Không dựng                                                            | Không endpoint đọc/ghi tài khoản ngân hàng sau duyệt                                              |
| `497:42368` dải địa chỉ đã xác minh có ghim bản đồ                                       | Dải thông tin không có ghim bản đồ, hiện khi đủ ba trường địa chỉ     | Không có toạ độ trong hợp đồng                                                                    |
| `497:42405` trạng thái Zalo + `497:42414` công tắc quyền nhắn tin                        | Không dựng                                                            | Không có trường Zalo, không có bảng quyền nhắn tin                                                |
| `497:42474` vòng tròn tiến độ 64px                                                       | Vòng tròn 64px vẽ tại chỗ bằng `conic-gradient`, không thêm primitive | Hình thức theo đúng node; một chỗ dùng vẫn không đủ để thêm primitive vào `shared/ui`             |
| `497:42568` + `497:42580` ô `Đang hiệu lực` và `Đã hết hạn`                              | Không dựng; thay bằng ô `Hồ sơ chứng nhận` đọc `meta.total`           | Chỉ đếm được trên trang hiện tại, sai ở mọi trang trừ trang cuối                                  |
| `497:42586` ô số liệu `Sản phẩm bị ẩn`                                                   | Không dựng                                                            | Không có số sản phẩm bị ẩn theo chứng nhận                                                        |
| `497:42598` bảng chứng nhận, `497:42643` khối nộp gia hạn, `497:42701` cột lịch cảnh báo | Không dựng; giữ lưới thẻ + vùng tải lên + lịch sử của DR-0028         | Một bề mặt, một cách liệt kê (quyết định 5)                                                       |
| `737:30005` card `Hình ảnh sản phẩm`                                                     | Không dựng                                                            | `PUT /admin/products/{id}/images` là endpoint của admin; gian hàng chưa có đường gắn ảnh sản phẩm |
| `737:30122` trình soạn thảo có thanh định dạng                                           | `Textarea`                                                            | Chưa có primitive rich text; HTML do gian hàng nhập chưa có đường làm sạch                        |
| `737:29963` nút `Xem trước`                                                              | Không dựng                                                            | Chưa có màn xem trước sản phẩm nháp                                                               |
| `737:30190` liên kết `Hướng dẫn đăng sản phẩm ↗`                                         | Không dựng                                                            | Chưa có trang hướng dẫn để trỏ tới                                                                |
| `221:7698` bảng voucher tám cột vẽ `Nguồn kinh phí` là dữ liệu dòng                      | Một chuỗi cố định (giữ nguyên từ DR-0024 Q22)                         | Không có cột nguồn kinh phí trong schema                                                          |

## Hệ quả

- `ProductFormPanel` giữ nguyên API với mọi call site cũ; ruột của nó nay là
  `useProductFormController` + `ProductFormFields`.
- `/vendor/products` mở trang tạo bằng điều hướng, không bằng tham số `?product=new` nữa; tham
  số cũ vẫn mở tấm trượt sửa nhanh cho một sản phẩm đã có.
- Thêm key locale vào `vendorOps` và `vendorCatalog` ở cả `vi` và `en`, giữ parity tuyệt đối.
