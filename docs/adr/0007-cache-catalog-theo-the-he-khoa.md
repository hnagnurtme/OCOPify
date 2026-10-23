# ADR-0007: Cache catalog công khai theo thế hệ khoá, TTL là sàn an toàn

- **Trạng thái:** accepted
- **Ngày:** 2026-10-23

## Bối cảnh

Mọi lượt đọc Storefront đi thẳng Postgres. Mỗi lượt đọc đó tốn bốn lượt đi mạng tới Neon, vì
`TransactionManager.run` bọc mọi truy vấn trong một transaction có khai báo access mode: `BEGIN`,
`set_config`, truy vấn, `COMMIT`. Một transaction giữ một connection và `node-postgres` chạy các
truy vấn trên đó tuần tự, nên không lượt nào chồng lên lượt nào.

Trên đó còn chi phí của `catalog_product_is_public`, chạy trên từng dòng ở cả tầng RLS policy lẫn
điều kiện tường minh trong repository ([DR-0035](../ai/decisions/0035-chi-phi-kiem-dieu-kien-cong-khai-san-pham.md)).

Redis đã chạy sẵn trong hệ thống nhưng chỉ phục vụ throttler, OTP, trạng thái token và vài bộ đếm.
Không có tầng cache nào cho dữ liệu đọc.

## Các phương án đã cân nhắc

| Phương án                                             | Ưu                                                                       | Nhược                                                                                                                                                         |
| :---------------------------------------------------- | :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Không cache, chỉ tối ưu truy vấn                      | Không có dữ liệu cũ, không có tầng nào để sai                            | Vẫn trả bốn lượt đi mạng cho mỗi lượt đọc; trần thông lượng không đổi                                                                                         |
| `CacheInterceptor` ở tầng HTTP                        | Một chỗ duy nhất, không chạm service                                     | Cache cả response đã nhúng link ký hạn ngắn, phục vụ link chết sau khi chữ ký hết hạn; và khoá theo URL thì mọi thứ tự query param sinh ra một khoá khác nhau |
| Cache ở service, xoá khoá bằng `SCAN` + `DEL`         | Vô hiệu hoá đúng phần bị ảnh hưởng                                       | `SCAN` duyệt keyspace trên một Redis dùng chung — thao tác dễ làm nghẽn mọi caller khác nhất                                                                  |
| Cache ở service, chỉ dựa TTL                          | Đơn giản nhất                                                            | Gian hàng đăng hoặc gỡ sản phẩm xong vẫn phải chờ hết TTL mới thấy — người dùng đọc đó là lỗi                                                                 |
| **Cache ở service, khoá mang số thế hệ, TTL làm sàn** | Vô hiệu hoá toàn bộ bằng một `INCR`; quên gắn một chỗ thì cũ có giới hạn | Vô hiệu hoá thô: một lần bump bỏ sạch cache, kể cả phần không liên quan                                                                                       |

## Quyết định

`CacheService` trong `apps/api/src/core/cache/`, đọc xuyên cache cho bốn đường đọc công khai của
`ProductsService`. Ba tính chất ràng buộc:

**Khoá mang số thế hệ.** Một khoá Redis `cache:catalog:version` giữ số thế hệ. Mọi khoá cache mang
số đó: `cache:catalog:v<thế hệ>:<namespace>:<digest>`. Vô hiệu hoá là một lệnh `INCR` — toàn bộ khoá
thế hệ cũ thành không ai với tới được và tự hết hạn. Không `SCAN`, không `DEL` hàng loạt.

**TTL là sàn an toàn, không phải nút tinh chỉnh.** `CATALOG_TTL_SECONDS = 60`. Một đường ghi quên
gọi `invalidateCatalog` thì hậu quả là dữ liệu cũ **tối đa 60 giây**, không phải cũ vĩnh viễn. Đây
là tính chất quan trọng nhất của thiết kế: thiếu sót bị chặn trên.

**Bump sau khi commit, không bao giờ trong transaction.** Bump lúc transaction còn mở cho phép một
reader song song nạp lại thế hệ mới từ những dòng chưa ai thấy được, ghim đúng giá trị cũ ấy lại
trọn một TTL — kết quả ngược hẳn mục đích của lệnh bump.

Mọi method ghi của `ProductsService` đi qua `runAsAdminThenInvalidate` thay vì gọi thẳng
`runAsAdmin`. Lý do là kinh nghiệm thực tế trong chính lần thi công này: bản đầu chỉ gắn bump bằng
tay ở `publishProduct` và `unpublishProduct`, và test `homepage-products.integration.spec.ts` bắt
được ngay — thu hồi chứng nhận gỡ xuất bản sản phẩm từ sâu trong `ProductCertificationService`, nên
Storefront vẫn trả 200 cho sản phẩm vừa mất chứng chỉ, trong khi test đòi 404.

## Hệ quả

**Dễ hơn:** đường đọc công khai trả lời mà không chạm Postgres; thêm một đường đọc vào cache là một
lần gọi `getOrSet`; một `INCR` thay cho mọi chiến lược xoá khoá.

**Khó hơn:** mỗi lượt đọc tốn hai lượt đi Redis (đọc thế hệ, rồi đọc khoá) — vẫn rẻ hơn nhiều so
với bốn lượt đi Postgres kèm truy vấn nặng, nhưng không miễn phí. Giá trị đưa vào cache phải an toàn
qua JSON: một `Date` cache dưới dạng JSON quay về là chuỗi, nên caller thứ hai nhận kiểu runtime khác
caller thứ nhất. Các schema response đang phục vụ (`ProductCardSchema`, `ProductDetailSchema`) chỉ
gồm chuỗi, số, boolean và null — ràng buộc này phải giữ.

**Đánh đổi chấp nhận:** vô hiệu hoá thô. Sửa tồn kho một biến thể cũng bỏ sạch cache catalog. Một
lần bump thừa chỉ tốn vài lần cache miss; một lần bump thiếu trả dữ liệu sai. Chọn hướng thừa.

**Giới hạn đã biết:** đường ghi của `VendorProductsService` và `VendorsService` chưa gắn bump, nên
hiện dựa vào sàn TTL 60 giây. Gắn nốt là việc riêng, và sàn TTL là thứ khiến việc đó không khẩn cấp.

**Không bao giờ làm hỏng request:** Redis chạy với `enableOfflineQueue: false`, lệnh reject ngay khi
socket chết. Mọi thao tác cache bọc `try/catch` và rơi về loader, nên Redis sập chỉ tốn độ trễ, không
mất tính sẵn sàng.
