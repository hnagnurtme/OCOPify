---
id: DR-0013
title: '`/admin/vendors` ship danh sách cộng ba hành động; `OFFLINE` là công tắc hiển thị, `isActive` là công tắc riêng'
status: Đã chốt
date: 2026-10-17
lane: admin-vendors
author: Solution Architecture / Opus 5
scope: apps/web/src/features/admin-vendors/**, apps/web/src/lib/http/client.ts, apps/api/src/modules/vendors/**, plan/03-admin-vendors.md §14
---

## Bối cảnh

Pha A của lane `admin-vendors` ([`plan/03-admin-vendors.md`](../../../plan/03-admin-vendors.md))
kết thúc với bảy câu hỏi rule 12 §D2 và cùng một phát hiện nền như DR-0011: `/admin/vendors`
**không nằm trong bảy màn CỤM 3** của
`docs/business-docs/handover_docs/06_Information_Architecture_Screens.md`. Màn gần nhất là màn 7
`Chế tài Người bán`, và nó đòi tỷ lệ huỷ đơn, tức module `orders` chưa tồn tại.

Nhưng năm endpoint admin gian hàng **đã được viết** và không bề mặt nào gọi chúng: hôm nay không ai
bật hay tắt một gian hàng ngoài Postman. Đó là mandate vận hành, và nó đủ để ship nửa đọc cộng ba
hành động đã có endpoint.

Người chủ phiên đã giao toàn quyền quyết định và yêu cầu không hỏi lại. DR này vì vậy `Đã chốt`.

## Quyết định

| Mã   | Câu hỏi                           | Chốt                                                                                                                                                   |
| :--- | :-------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q-V1 | Mandate và phạm vi v1             | Ship đúng §5 của plan: một trang danh sách, một `SidePanel` chi tiết, ba hộp thoại hành động. Màn 7 của IA là màn **khác**, mở khi có `orders`         |
| Q-V2 | `OFFLINE` nghĩa gì                | **Công tắc hiển thị, không phải công tắc vận hành.** Hàng rụng khỏi storefront, `products.status` không đổi, đơn đang chạy **không** bị huỷ hay chặn   |
| Q-V3 | `isActive` và `operationalStatus` | **Hai công tắc, hai nghĩa.** `Select` trạng thái và `CheckboxField` riêng, **không** gộp thành một nút "Khoá gian hàng"                                |
| Q-V4 | Tạm khoá 07 ngày của Spec 8.3     | Giữ DR-0012 Q8: v1 **không** thêm `SUSPENDED`, không thêm cột hạn khoá. Màn này không nói chữ "tạm khoá 7 ngày" ở đâu cả                               |
| Q-V5 | Xoá cứng                          | **Không**, và không v1 nào trước khi có chính sách lưu trữ                                                                                             |
| Q-V6 | Admin đổi logo/bìa                | **Không ở v1.** Panel hiển thị chỉ đọc, không phải `ImageField` bị disable                                                                             |
| Q-V7 | Ai được feature, tiêu chí gì      | `PLATFORM_ADMIN`, guard giữ `manage` không nới. Tiêu chí nghiệp vụ chưa ai viết, nên modal in điều kiện **kỹ thuật** đã biết và **không** có ô "lý do" |

**Bốn quyết định quyền sở hữu file**, vì `docs/ai/00-orchestration.md` §2 bỏ sót chúng:

1. `apps/web/src/lib/http/client.ts` — thiếu `patch`, mà cả ba hành động của lane này và bốn của
   `admin-users` đều là PATCH. Điều phối thêm `patch` **một lần**, chép hình `put`, và ghi vào
   `LANES.md` §4e. Không lane nào tự gọi `rawRequest` để đi vòng.
2. `apps/web/src/lib/i18n/index.ts` — mỗi lane tự khai namespace của mình, đúng bốn dòng, theo tiền
   lệ DR-0012 Q15.
3. `apps/web/test/<tên-lane>*.test.tsx` — lane tự viết test của mình; không chạm file test đã có.
4. `apps/api/src/modules/vendors/**` — giao cho lane `contract`. Ba món nợ ở đó: mapper bỏ
   `publishedProductCount`/`fiveStarProductCount` dù repository đã tính hai subquery mỗi dòng;
   `runAsAdmin(userId, …)` ở năm chỗ nơi tham số đầu là `reason` (§4k);
   `AdminVendorDetailSchema.operationalStatus` khai `z.string()` thay vì enum
   (`vendors.response.ts:50`), nên frontend phải hẹp kiểu bằng
   `VENDOR_OPERATIONAL_STATUSES.find(...)` và **cấm** `as`.

## Vì sao

Q-V2 và Q-V3 là hai câu mà dữ liệu đã trả lời một nửa và không ai đọc nửa đó. Khác biệt giữa hai
công tắc nằm trong nhánh `public` của `vendors_access_policy`
(`apps/api/drizzle/0000_spicy_phalanx.sql:96-98`): nó chỉ xét `is_active`, nên `is_active = false`
làm **cả trang** `/vendors/:slug` trả 404, trong khi `OFFLINE` một mình thì trang còn đó và chỉ hàng
rụng, vì `catalog_product_is_public` (`0006_storefront_access.sql:46`) đòi
`is_active AND operational_status = 'READY_FOR_SALE'`. Gộp hai thứ đó vào một nút là cho một cán bộ
xoá một gian hàng khỏi internet khi họ chỉ muốn tạm ẩn hàng. Thêm: `READY_FOR_SALE` đòi
`isActive = true` (`vendors.service.ts:190`), nên chỉ ba trong bốn tổ hợp đạt được, và UI phải nói
được điều đó.

Q-V2 phần đơn hàng: Functional Spec 8.3 chỉ nói "Ẩn toàn bộ sản phẩm trên sàn". Không nguồn nào nói
huỷ đơn, và huỷ đơn khách đã trả tiền vì gian hàng bị ẩn là một quyết định không ai ký. Nên `OFFLINE`
dừng ở hiển thị. Chỗ này mang `TODO(vendor-offline-orders)` cho tới khi có module `orders`.

Q-V7 không có tiêu chí vì không nguồn nào có: Spec, RACI, IA và backlog đều không nói ai được đưa một
gian hàng lên trang chủ. Thay vì bịa một tiêu chí, modal in thứ kiểm được: `findPublicVendors`
(`vendors.repository.ts:89`) đòi gian hàng có ít nhất một sản phẩm công khai mới hiện trên trang chủ,
nên một gian hàng được feature mà không có hàng công khai sẽ không xuất hiện. Không thêm ô "lý do" vì
DTO `.strict()` chỉ có hai khoá và `repo.audit` không lưu `reason` — một ô nhập mà dữ liệu bị bỏ đi là
tệ hơn không có ô.

`patch` vào `apiClient` thay vì `rawRequest`: tầng type đã sẵn (`lib/http/types.ts:20-28` có
`'patch'`), và một feature tự gọi `rawRequest` là một feature tự bỏ qua refresh token, problem
details và retry mà `client.ts` đang lo.

## Phương án đã loại và vì sao

| Phương án                                                  | Vì sao loại                                                                                                         |
| :--------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| Tắt `/admin/vendors` khỏi sidebar                          | Năm endpoint đã tồn tại và không bề mặt nào gọi: hôm nay bật/tắt một gian hàng chỉ làm được bằng Postman            |
| Gộp `isActive` và `OFFLINE` thành một nút "Khoá gian hàng" | Hai thứ có hệ quả khác nhau: một cái 404 cả trang gian hàng, một cái chỉ ẩn hàng                                    |
| `OFFLINE` huỷ hoặc chặn đơn đang chạy                      | Spec 8.3 chỉ nói "Ẩn"; huỷ đơn đã trả tiền là quyết định không ai ký                                                |
| Thêm `SUSPENDED` + `suspended_until` ngay                  | Thứ tính ra ngưỡng vi phạm là `orders`, chưa có; và không job nền nào gỡ khoá, Spec còn đòi cán bộ xác nhận         |
| Cho admin đổi logo/bìa                                     | `requirePublicImages` đòi asset `PUBLIC`+`PUBLISHED`, module `media` không thuộc lane nào; Spec 1.3 để logo cho HTX |
| Thêm ô "lý do" vào modal feature                           | DTO `.strict()` hai khoá, audit không lưu `reason`: dữ liệu nhập vào sẽ bị bỏ                                       |
| Lane tự gọi `rawRequest` thay vì thêm `patch`              | Bỏ qua refresh token, problem details và retry của `client.ts`                                                      |
| Cột bảng `sortable`                                        | `QueryAdminVendorsSchema` không có `sortBy` và là `.strict()`: gửi lên là 400. Server cố định `created_at DESC`     |

## Phạm vi ảnh hưởng

- File chạm: `apps/web/src/features/admin-vendors/**` (mới), locale `adminVendors.json` ×2 (mới),
  `apps/web/src/lib/i18n/index.ts` (bốn dòng), `apps/web/src/app/router.tsx` (một dòng `element`),
  `apps/web/src/lib/http/client.ts` (thêm `patch`), `apps/web/test/admin-vendors-*.test.tsx` (mới).
- Backend: **không sửa gì**. Năm endpoint và năm schema đã có trong `openapi.json`.
- Blast radius: thêm `patch` vào `apiClient` là thêm một method, không đổi method nào đang có.
- Có đổi hợp đồng API / schema không: **không**. Ba món nợ ở `apps/api/src/modules/vendors/**` giao
  lane `contract`, trong đó việc đổi `operationalStatus` sang enum **là** đổi hợp đồng và phải có DR
  riêng của lane đó.

## Lệch Figma (nếu có)

| Figma                             | Dùng thay                               | Vì sao                                                                                       |
| :-------------------------------- | :-------------------------------------- | :------------------------------------------------------------------------------------------- |
| Không có màn quản gian hàng admin | Dựng từ primitive sẵn trong `shared/ui` | Bảng node `docs/ai/03-figma-ui-workflow.md` §1 không có node nào thuộc màn này; không bịa ra |

Pha A không gọi được MCP Figma trong phiên của nó, nên kết luận "không có màn này" dựa trên tài liệu
chứ không phải đo. Mọi quyết định hình thức vì thế thuộc rule 12 §D1: pha B viết **một** DR gộp cho
tầng hình thức trước khi code.

## Bổ sung 2026-11-06

Người dùng chốt: bỏ chọn `isActive` trong `OperationModal` cũng cần **hai nhịp** như chuyển `OFFLINE`, vì nó làm cả trang gian hàng 404 công khai. Chỉ chiều tắt; bật lại vẫn một nhịp. Một lần lưu vừa tắt `isActive` vừa chuyển `OFFLINE` dùng chung một nhịp xác nhận. Không đổi hợp đồng API.

## Docs đã cập nhật kèm

- [ ] `docs/rules/11-ui-design-system.md` — không thêm primitive nào
- [x] `plan/03-admin-vendors.md` — §14 trỏ về DR này
- [x] `docs/ai/LANES.md` — §3 Q-V1…Q-V7, §4e `patch` của `apiClient`, §4n nợ của module `vendors`
